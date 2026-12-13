const assert=require('node:assert/strict'),crypto=require('node:crypto'),Module=require('node:module'),path=require('node:path');
const base=path.resolve(__dirname,'..');
process.env.APP_SERVER_SECRET='test-server-key-only';process.env.APP_PUBLIC_ORIGIN='http://localhost:5173';
const S=require(base+'/lib/auth-security'),O=require(base+'/lib/auth-oauth');
const state={members:new Map(),sessions:new Map(),identities:new Map(),flows:new Map()};
let snapshot;
const db={async execute(sql,p=[]){
 if(sql.startsWith('INSERT INTO member')){if([...state.members.values()].some(m=>m.email&&m.email===p[3]||m.nickname===p[2])){const e=Error();e.code='ER_DUP_ENTRY';throw e;}state.members.set(p[0],{id:p[0],name:p[1],nickname:p[2],email:p[3],password_hash:p[4]||null});return [{affectedRows:1}];}
 if(sql.startsWith('SELECT member_id AS id'))return [[...state.members.values()].filter(m=>m.email===p[0])];
 if(sql.startsWith('SELECT member_id FROM member WHERE email'))return [[...state.members.values()].filter(m=>m.email===p[0]).map(m=>({member_id:m.id}))];
 if(sql.includes('FROM myprep_auth_session s JOIN member')){const row=state.sessions.get(p[0]);return [row&&row.expires>Date.now()&&state.members.has(row.member)?[{...state.members.get(row.member),age_seconds:row.age||0}]:[]];}
 if(sql.startsWith('DELETE FROM myprep_auth_session WHERE expires')){for(const [k,v]of state.sessions)if(v.expires<=Date.now())state.sessions.delete(k);return [{affectedRows:0}];}
 if(sql.startsWith('INSERT INTO myprep_auth_session')){state.sessions.set(p[0],{member:p[1],expires:Date.now()+7*86400000});return [{affectedRows:1}];}
 if(sql.startsWith('DELETE FROM myprep_auth_session WHERE token_hash'))return [{affectedRows:state.sessions.delete(p[0])?1:0}];
 if(sql.startsWith('SELECT provider FROM myprep_auth_identity'))return [[...state.identities.values()].filter(i=>i.member_id===p[0]).map(i=>({provider:i.provider}))];
 if(sql.startsWith('SELECT member_id FROM myprep_auth_identity')){const i=state.identities.get(p[0]+':'+p[1]);return [i?[i]:[]];}
 if(sql.startsWith('INSERT INTO myprep_auth_identity')){if(state.identities.has(p[0]+':'+p[1])||[...state.identities.values()].some(i=>i.provider===p[0]&&i.member_id===p[2])){const e=Error();e.code='ER_DUP_ENTRY';throw e;}state.identities.set(p[0]+':'+p[1],{provider:p[0],provider_subject:p[1],member_id:p[2]});return [{affectedRows:1}];}
 if(sql.startsWith('DELETE FROM myprep_auth_flow WHERE expires'))return [{affectedRows:0}];
 if(sql.startsWith('INSERT INTO myprep_auth_flow')){state.flows.set(p[0],{state_hash:p[0],provider:p[1],browser_hash:p[2],nonce:p[3],verifier:p[4],link_member_id:p[5],link_session_hash:p[6]});return [{affectedRows:1}];}
 if(sql.startsWith('SELECT * FROM myprep_auth_flow')){const f=state.flows.get(p[0]);return [f?[f]:[]];}
 if(sql.startsWith('DELETE FROM myprep_auth_flow WHERE state_hash'))return [{affectedRows:state.flows.delete(p[0])?1:0}];
 throw Error('Unhandled SQL in test: '+sql.slice(0,90));
},async getConnection(){return {execute:db.execute,beginTransaction:async()=>{snapshot=structuredClone(state)},commit:async()=>{},rollback:async()=>{for(const k of Object.keys(state))state[k]=snapshot[k];},release(){}};}};
const routes=new Map(),middleware=[];let errorHandler;
const router={use(fn){if(fn.length===4)errorHandler=fn;else middleware.push(fn)},get(p,fn){routes.set('GET '+p,fn)},post(p,fn){routes.set('POST '+p,fn)}};
const loader=Module._load;
Module._load=function(name,parent,...rest){if(parent?.filename===path.join(base,'routes','auth.js')&&name==='express')return {Router:()=>router,urlencoded:()=>((req,res,next)=>next())};if(parent?.filename===path.join(base,'routes','auth.js')&&name==='../config/db')return db;return loader.call(this,name,parent,...rest)};
require(base+'/routes/auth.js');Module._load=loader;
async function request(method,route,{body={},headers={},query={},params={}}={}){
 const req={method,body,query,params,headers:{origin:'http://localhost:5173','x-myprep-server-key':'test-server-key-only',...headers},get(k){return this.headers[k.toLowerCase()]}};
 const res={code:200,headers:{},done:false,status(n){this.code=n;return this},set(k,v){this.headers[k]=v;return this},append(k,v){(this.headers[k]??=[]).push(v);return this},json(v){this.body=v;this.done=true;return this},redirect(n,url){this.code=n;this.location=url;this.done=true;return this}};
 for(const fn of middleware){let next=false;fn(req,res,()=>{next=true});if(!next)return res;}
 const fn=routes.get(method+' '+route);assert(fn,'route exists');let pending;
 fn(req,res,e=>{if(e)errorHandler(e,req,res,()=>{})});
 // Actual wrap returns a promise; route stub must await it.
 await new Promise(resolve=>{const tick=()=>res.done?resolve():setTimeout(tick,5);tick()});
 return res;
}
const getCookie=(r,name='myprep_session')=>r.headers['Set-Cookie']?.find(v=>v.startsWith(name+'='))?.split(';')[0];
(async()=>{
 const password='correct horse 123';
 const hash=await S.hashPassword(password);assert(!hash.includes(password));assert(await S.verifyPassword(password,hash));assert(!await S.verifyPassword('wrong horse 123',hash));
 assert.notEqual(await S.hashPassword(password),hash);assert(!await S.verifyPassword(password,'plain-password'));
 assert(S.passwordValid('abcdefgh'));assert(!S.passwordValid('123'));assert.equal(S.email(' TEST@EXAMPLE.COM '),'test@example.com');assert.equal(S.email('한글@example.com'),null);
 assert(!S.cookie({headers:{cookie:'myprep_session='+'a'.repeat(64)+'; myprep_session='+'b'.repeat(64)}},'myprep_session'));
 let r=await request('POST','/register',{headers:{origin:'https://evil.test'},body:{}});assert.equal(r.code,403);
 r=await request('GET','/session',{headers:{'x-myprep-server-key':'bad'}});assert.equal(r.code,401);
 r=await request('POST','/register',{body:{name:'테스트',nickname:'테스트닉',email:'test@example.com',password}});assert.equal(r.code,201);
 const id=r.body.user.id,cookie=getCookie(r);assert(cookie);assert(r.headers['Set-Cookie'][0].includes('HttpOnly'));assert(r.headers['Set-Cookie'][0].includes('SameSite=Lax'));
 assert(!JSON.stringify(r.body).includes('password_hash'));assert([...state.sessions.keys()].every(k=>!cookie.includes(k)),'only hashed token stored');
 r=await request('GET','/session',{headers:{cookie}});assert.equal(r.body.user.id,id);
 r=await request('GET','/session',{headers:{'x-myprep-member-id':id,'oai-authenticated-user-id':id}});assert.equal(r.body.user,null);
 r=await request('POST','/register',{body:{name:'다른사람',nickname:'다른닉',email:'test@example.com',password:'different pw 456'}});assert.equal(r.code,409);assert.equal(state.members.size,1);
 r=await request('POST','/login',{body:{email:'test@example.com',password:'wrong password'}});assert.equal(r.code,401);
 r=await request('POST','/login',{headers:{cookie},body:{email:'test@example.com',password}});assert.equal(r.code,200);const cookie2=getCookie(r);assert.notEqual(cookie,cookie2);
 assert.equal((await request('GET','/session',{headers:{cookie}})).body.user,null);
 assert.equal((await request('GET','/session',{headers:{cookie:cookie2}})).body.user.id,id);
 r=await request('POST','/logout',{headers:{cookie:cookie2}});assert.equal(r.code,200);assert(r.headers['Set-Cookie'][0].includes('Max-Age=0'));
 assert.equal((await request('GET','/session',{headers:{cookie:cookie2}})).body.user,null);
 // Real JWT signature and claim checks, with local signing keys instead of Google network.
 const {publicKey,privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
 const jwk=publicKey.export({format:'jwk'});Object.assign(jwk,{kid:'test',alg:'RS256',use:'sig'});
 const claims={iss:'https://accounts.google.com',aud:'client-test',sub:'12345',nonce:'nonce-test',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+600,email:'google@example.com',email_verified:true};
 function jwt(c=claims){const a=Buffer.from(JSON.stringify({alg:'RS256',kid:'test'})).toString('base64url'),b=Buffer.from(JSON.stringify(c)).toString('base64url');return a+'.'+b+'.'+crypto.sign('RSA-SHA256',Buffer.from(a+'.'+b),privateKey).toString('base64url')}
 assert.equal((await O.verifyGoogleToken(jwt(),{client:'client-test',nonce:'nonce-test'},async()=>({keys:[jwk]}))).subject,'12345');
 for(const bad of [{...claims,iss:'evil'},{...claims,aud:'other'},{...claims,exp:0},{...claims,nonce:'other'}])await assert.rejects(()=>O.verifyGoogleToken(jwt(bad),{client:'client-test',nonce:'nonce-test'},async()=>({keys:[jwk]})));
 await assert.rejects(()=>O.verifyGoogleToken(jwt().slice(0,-10)+'aaaaaaaaaa',{client:'client-test',nonce:'nonce-test'},async()=>({keys:[jwk]})));
 // Kakao exchanges the server-held code, then verifies provider user information.
 process.env.KAKAO_REST_API_KEY='kakao-test';process.env.KAKAO_CLIENT_SECRET='kakao-secret-test';
 const network=global.fetch;
 try{
  let kakaoCalls=0;
  global.fetch=async(url,options)=>{kakaoCalls++;if(url==='https://kauth.kakao.com/oauth/token'){
   assert.equal(options.body.get('client_id'),'kakao-test');assert.equal(options.body.get('client_secret'),'kakao-secret-test');assert.equal(options.body.get('code'),'test-code');
   return {ok:true,json:async()=>({access_token:'provider-token-fixture'})};
  }
  assert.equal(url,'https://kapi.kakao.com/v2/user/me');assert.equal(options.headers.Authorization,'Bearer provider-token-fixture');
  return {ok:true,json:async()=>({id:123,kakao_account:{is_email_valid:true,is_email_verified:false,email:'unverified@example.com',profile:{nickname:'카카오'}}})};};
  const profile=await O.exchange('kakao','test-code',{});assert.equal(profile.subject,'123');assert.equal(profile.email,null);assert.equal(kakaoCalls,2);
 }finally{global.fetch=network;}
 process.env.GOOGLE_CLIENT_ID='client-test';process.env.GOOGLE_CLIENT_SECRET='secret-test';
 O.exchange=async()=>({subject:'google-sub',name:'구글회원',email:'social@example.com'});
 r=await request('POST','/:provider/start',{params:{provider:'google'}});assert.equal(r.code,303);let u=new URL(r.location);assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert.equal(u.searchParams.get('redirect_uri'),'http://localhost:5173/api/auth/google/callback');
 const stateToken=u.searchParams.get('state'),oauthCookie=getCookie(r,'myprep_oauth');
 let bad=await request('GET','/:provider/callback',{params:{provider:'google'},query:{state:stateToken,code:'one'},headers:{cookie:'myprep_oauth='+'a'.repeat(64)}});assert(new URL(bad.location).searchParams.get('auth_error')==='expired_flow');
 r=await request('GET','/:provider/callback',{params:{provider:'google'},query:{state:stateToken,code:'one'},headers:{cookie:oauthCookie}});assert(new URL(r.location).searchParams.has('auth_success'));const socialCookie=getCookie(r);
 assert.equal(state.members.size,2);
 assert.equal((await request('GET','/session',{headers:{cookie:socialCookie}})).body.user.email,'social@example.com');
 bad=await request('GET','/:provider/callback',{params:{provider:'google'},query:{state:stateToken,code:'one'},headers:{cookie:oauthCookie}});assert.equal(new URL(bad.location).searchParams.get('auth_error'),'expired_flow');
 // Email collision cannot sign into or overwrite an existing account.
 O.exchange=async()=>({subject:'new-sub',name:'다른 구글',email:'test@example.com'});
 r=await request('POST','/:provider/start',{params:{provider:'google'}});u=new URL(r.location);
 r=await request('GET','/:provider/callback',{params:{provider:'google'},query:{state:u.searchParams.get('state'),code:'two'},headers:{cookie:getCookie(r,'myprep_oauth')}});
 assert.equal(new URL(r.location).searchParams.get('auth_error'),'email_conflict');assert.equal(state.members.size,2);
 // Explicit linking requires a valid, recent session.
 r=await request('POST','/:provider/start',{params:{provider:'google'},body:{mode:'link'}});assert.equal(r.code,401);
 let login=await request('POST','/login',{body:{email:'test@example.com',password}});const localCookie=getCookie(login);
 r=await request('POST','/:provider/start',{params:{provider:'google'},body:{mode:'link'},headers:{cookie:localCookie}});assert.equal(r.code,303);u=new URL(r.location);
 r=await request('GET','/:provider/callback',{params:{provider:'google'},query:{state:u.searchParams.get('state'),code:'three'},headers:{cookie:localCookie+'; '+getCookie(r,'myprep_oauth')}});assert(new URL(r.location).searchParams.has('auth_success'));
 assert.equal(state.identities.get('google:new-sub').member_id,id);assert.equal(state.members.size,2);
 const linkedCookie=getCookie(r);const linkedHash=S.digest(linkedCookie.split('=')[1]);state.sessions.get(linkedHash).age=901;
 const stale=await request('POST','/:provider/start',{params:{provider:'google'},body:{mode:'link'},headers:{cookie:linkedCookie}});assert.equal(stale.code,401);
 assert(S.limit('unit-rate',2));assert(S.limit('unit-rate',2));assert(!S.limit('unit-rate',2));
 console.log('PASS: password hashing; register/login/logout/session rotation; gateway and origin checks; identity header spoof rejection; Google RSA signature/issuer/audience/expiry/nonce; PKCE/state binding/replay; email collision protection; explicit account linking; rate limit. (DB/Express/provider fixtures)');
})().catch(e=>{console.error(e);process.exit(1)});
