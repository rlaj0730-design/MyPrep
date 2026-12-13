import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createGateway } from './gateway.mjs';
const relayPath=new URL('../../frontend/app/__myprep_backend/[...path]/route.ts',import.meta.url);
// This verifier is run in the patch folder. The app module itself has no runtime dependencies.
const {GET:relay}=await import(relayPath);
const listen=server=>new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(server.address().port)));
const close=server=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);});
test('backend relay restricts routes and preserves recipes/images/uploads',async()=>{
  let seen=[];const previous=globalThis.fetch;
  globalThis.fetch=async(url,options)=>{seen.push({url,options});return new Response(new Uint8Array([137,80,78,71]),{headers:{'content-type':'image/png'}});};
  try{
    for(const path of ['/api/recipe','/api/recipe/seasonal','/api/recipe_step/195','/images/recipes/195.png']){
      const r=await relay(new Request('http://localhost:5173/__myprep_backend'+path));assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/png');assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[137,80,78,71]);assert.equal(seen.at(-1).url,'http://127.0.0.1:3001'+path);
    }
    for(const path of ['/api/member','/api/auth/login','/api/recipe_raw','//evil.example','/images/recipes/../secret.env'])assert.equal((await relay(new Request('http://localhost:5173/__myprep_backend'+path))).status,404);
    const before=seen.length;assert.equal((await relay(new Request('http://localhost:5173/__myprep_backend/api/member'))).status,404);assert.equal(seen.length,before);
    const form=new FormData();form.set('photo',new Blob(['photo'],{type:'image/jpeg'}),'photo.jpg');
    const upload=new Request('http://localhost:5173/__myprep_backend/api/recognize',{method:'POST',headers:{origin:'http://localhost:5173',cookie:'myprep_session=secret','x-myprep-server-key':'forged'},body:form});
    assert.equal((await relay(upload)).status,200);const call=seen.at(-1);assert.match(call.options.headers.get('content-type'),/^multipart\/form-data; boundary=/);assert.equal(call.options.headers.has('cookie'),false);assert.equal(call.options.headers.has('x-myprep-server-key'),false);assert.ok(call.options.body.length>0);
    assert.equal((await relay(new Request('http://localhost:5173/__myprep_backend/api/foodlens/recommend',{method:'POST',headers:{origin:'https://evil.example'},body:'{}'}))).status,403);
    assert.equal((await relay(new Request('http://localhost:5173/__myprep_backend/api/recognize',{method:'POST',headers:{origin:'http://localhost:5173','content-length':String(14*1024*1024)}}))).status,413);
    globalThis.fetch=async()=>{throw Error('offline');};assert.equal((await relay(new Request('http://localhost:5173/__myprep_backend/api/recipe'))).status,502);
  }finally{globalThis.fetch=previous;}
});
test('preview gate protects app, validates origin, preserves cookies and blocks secret paths',async()=>{
  const origin='https://test-preview.trycloudflare.com';let seen;
  const front=http.createServer(async(req,res)=>{let body='';for await(const c of req)body+=c;seen={headers:req.headers,url:req.url,body};res.writeHead(200,{'content-type':'application/json','set-cookie':['myprep_session=example; Path=/; HttpOnly; SameSite=Lax'],'location':'http://localhost:5173/?ok=1'});res.end('{"ok":true}');});
  const frontPort=await listen(front);const gate=createGateway({code:'abc123',publicOrigin:origin,frontendPort:frontPort});const port=await listen(gate.server);
  const req=(url='/',method='GET',body='',extra={})=>new Promise((resolve,reject)=>{const r=http.request({hostname:'127.0.0.1',port,path:url,method,headers:{host:new URL(origin).host,accept:'text/html',...(body?{'content-length':Buffer.byteLength(body)}:{}),...extra}},res=>{let text='';res.on('data',c=>text+=c);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,text}));});r.on('error',reject);r.end(body);});
  try{
    assert.match((await req()).text,/시연 접속 코드/);
    assert.equal((await req('/api/profile','GET','',{accept:'application/json'})).status,401);
    assert.equal((await req('/__preview/unlock','POST','code=abc123',{origin:'https://evil.example'})).status,403);
    const login=await req('/__preview/unlock','POST','code=abc123',{origin});assert.equal(login.status,303);assert.match(login.headers['set-cookie'][0],/HttpOnly; SameSite=Lax; Secure/);
    const cookie=login.headers['set-cookie'][0].split(';')[0]+'; myprep_session=test';
    const result=await req('/api/auth/login','POST','{"email":"demo@example.test"}',{cookie,origin,'content-type':'application/json','x-myprep-server-key':'forged','oai-authenticated-user-id':'forged','x-forwarded-host':'evil.example'});
    assert.equal(result.status,200);assert.equal(seen.headers.origin,'http://localhost:5173');assert.equal(seen.headers.host,'localhost:5173');assert.equal(seen.headers.cookie,'myprep_session=test');assert.equal(seen.headers['x-myprep-server-key'],undefined);assert.equal(seen.headers['oai-authenticated-user-id'],undefined);assert.equal(seen.headers['x-forwarded-host'],undefined);assert.equal(result.headers.location,origin+'/?ok=1');assert.match(result.headers['set-cookie'][0],/Secure$/);
    assert.equal((await req('/api/auth/login','POST','{}',{cookie,origin:'https://evil.example'})).status,403);
    for(const url of ['/.env','/.dev.vars','/secret.sqlite','/@fs/C:/project/.env'])assert.equal((await req(url,'GET','',{cookie})).status,404);
    assert.equal((await req('/node_modules/.vite/deps/react.js','GET','',{cookie})).status,200);
    assert.equal((await req('/','GET','',{host:'evil.example',cookie})).status,421);
  }finally{await close(gate.server);await close(front);}
});
