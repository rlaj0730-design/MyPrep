import http from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
const LOCAL = 'http://localhost:5173';
const COOKIE = 'myprep_preview';
const MAX_BODY = 14 * 1024 * 1024;
const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeEqual = (a,b) => { const x=Buffer.from(a),y=Buffer.from(b); return x.length===y.length && timingSafeEqual(x,y); };
function cookies(value='') { return value.split(';').map(s=>s.trim()).filter(Boolean); }
function token(req) { const c=cookies(req.headers.cookie).filter(s=>s.startsWith(COOKIE+'='));return c.length===1?c[0].slice(COOKIE.length+1):''; }
export function createGateway({code = randomBytes(9).toString('hex'), publicOrigin = '', frontendPort = 5173} = {}) {
  let origin=publicOrigin; const session=randomBytes(32).toString('hex'); let attempts=[];const started=Date.now();
  const send=(res,status,text,type='text/plain; charset=utf-8')=>{
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'});res.end(text);
  };
  function page(res, message='') {
    send(res,200,`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="apple-mobile-web-app-capable" content="yes"><title>MyPrep 시연 접속</title><style>body{margin:0;background:#f8f7f2;color:#315540;font-family:system-ui,sans-serif}main{max-width:360px;margin:18vh auto;padding:28px}h1{font-family:Georgia,serif;font-size:38px}p{line-height:1.7}input,button{box-sizing:border-box;width:100%;padding:16px;border-radius:12px;font:inherit;margin-top:12px}input{border:1px solid #b8c9ae}button{border:0;background:#315540;color:white;font-weight:700}</style><main><h1>MyPrep.</h1><p>팀원에게 받은 시연 접속 코드를 입력해 주세요.</p><form method="post" action="/__preview/unlock"><input name="code" aria-label="시연 접속 코드" placeholder="접속 코드" type="password" autocomplete="off" required maxlength="64"><button>마이프렙 열기</button></form><p role="alert">${escape(message)}</p></main></html>`,'text/html; charset=utf-8');
  }
  const server=http.createServer(async(req,res)=>{
    try {
      if(Date.now()-started>8*3600000)return send(res,410,'시연 공유 시간이 끝났어요. 공유 터미널을 다시 실행해 주세요.');
      if(!origin)return send(res,503,'공유 주소를 준비 중이에요. 잠시 후 다시 열어 주세요.');
      const expected=new URL(origin);
      if(req.headers.host!==expected.host)return send(res,421,'공유 터미널에 표시된 주소로 접속해 주세요.');
      if(!req.url?.startsWith('/')||req.url.startsWith('//'))return send(res,400,'잘못된 주소예요.');
      const parsed=new URL(req.url,origin);
      const unsafe=!['GET','HEAD'].includes(req.method);
      if((unsafe&&req.headers.origin!==origin)||(req.headers.origin&&req.headers.origin!==origin))return send(res,403,'허용되지 않은 요청이에요.');
      if(req.headers['sec-fetch-site']==='cross-site'&&unsafe)return send(res,403,'허용되지 않은 요청이에요.');
      if(req.url==='/__preview/unlock'&&req.method==='POST'){
        attempts=attempts.filter(t=>Date.now()-t<60000);if(attempts.length>=30)return send(res,429,'잠시 후 다시 입력해 주세요.');attempts.push(Date.now());
        let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>1024)return send(res,413,'입력 내용을 확인해 주세요.');}
        if(!safeEqual(new URLSearchParams(body).get('code')||'',code))return page(res,'접속 코드를 다시 확인해 주세요.');
        res.writeHead(303,{'Location':'/','Cache-Control':'no-store','Set-Cookie':`${COOKIE}=${session}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=28800`});return res.end();
      }
      if(!safeEqual(token(req),session)){
        if(req.method==='GET'&&((req.headers.accept||'').includes('text/html')||parsed.pathname==='/'))return page(res);
        return send(res,401,JSON.stringify({error:'시연 접속 코드를 먼저 입력해 주세요.'}),'application/json; charset=utf-8');
      }
      let decoded;try{decoded=decodeURIComponent(parsed.pathname);}catch{return send(res,400,'잘못된 주소예요.');}
      if(decoded.split('/').some(s=>s.startsWith('.') && !(s==='.vite' && decoded.startsWith('/node_modules/.vite/')))||/\.(?:env|sqlite|sql|pem|key)$/i.test(decoded))return send(res,404,'접근할 수 없는 경로예요.');
      if(req.method==='CONNECT'||!['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'].includes(req.method))return send(res,405,'지원하지 않는 요청이에요.');
      if(Number(req.headers['content-length']||0)>MAX_BODY)return send(res,413,'파일이 너무 커요.');
      const headers={...req.headers,host:'localhost:5173','accept-encoding':'identity'};
      for(const name of Object.keys(headers))if(name.startsWith('x-forwarded-')||name.startsWith('oai-authenticated-')||name.startsWith('x-myprep-')||['forwarded','cf-connecting-ip','cf-ray','cf-visitor','connection','upgrade','transfer-encoding','accept-encoding'].includes(name))delete headers[name];
      headers['accept-encoding']='identity';
      if(req.headers.origin)headers.origin=LOCAL;
      if(req.headers.referer)headers.referer=LOCAL+'/';
      const appCookies=cookies(req.headers.cookie).filter(s=>!s.startsWith(COOKIE+'='));
      if(appCookies.length)headers.cookie=appCookies.join('; ');else delete headers.cookie;
      const upstream=http.request({hostname:'127.0.0.1',port:frontendPort,path:req.url,method:req.method,headers},incoming=>{
        const out={...incoming.headers,'cache-control':'no-store','referrer-policy':'same-origin'};
        delete out['connection'];delete out['transfer-encoding'];delete out['alt-svc'];
        if(out.location?.startsWith(LOCAL))out.location=origin+out.location.slice(LOCAL.length);
        if(out['set-cookie'])out['set-cookie']=out['set-cookie'].map(c=>/;\s*secure(?:;|$)/i.test(c)?c:c+'; Secure');
        res.writeHead(incoming.statusCode||502,out);incoming.pipe(res);
        incoming.on('error',()=>res.destroy());
      });
      let bytes=0;
      req.on('data',chunk=>{bytes+=chunk.length;if(bytes>MAX_BODY){upstream.destroy();req.unpipe(upstream);if(!res.headersSent)send(res,413,'파일이 너무 커요.');}});
      req.on('aborted',()=>upstream.destroy());
      res.on('close',()=>{if(!res.writableEnded)upstream.destroy();});
      upstream.setTimeout(90000,()=>upstream.destroy());
      upstream.on('error',()=>{if(!res.headersSent)send(res,502,'프론트엔드 연결을 확인해 주세요. npm run dev를 켜두어야 해요.');else res.destroy();});
      req.pipe(upstream);
    } catch {if(!res.headersSent)send(res,500,'공유 요청을 처리하지 못했어요.');else res.destroy();}
  });
  server.on('upgrade',(req,socket)=>socket.destroy()); // No public dev websocket or inspector.
  server.headersTimeout=15000;server.requestTimeout=90000;
  return {server,code,setOrigin(value){const u=new URL(value);if(u.protocol!=='https:'||u.origin!==value)throw Error('Expected HTTPS origin');origin=value;}};
}
