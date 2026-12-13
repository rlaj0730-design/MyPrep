'use strict';
const crypto=require('node:crypto');
const S=require('./auth-security');
function settings(provider) {
 if(provider==='google')return {client:process.env.GOOGLE_CLIENT_ID,secret:process.env.GOOGLE_CLIENT_SECRET,
  authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token'};
 if(provider==='kakao')return {client:process.env.KAKAO_REST_API_KEY,secret:process.env.KAKAO_CLIENT_SECRET,
  authorize:'https://kauth.kakao.com/oauth/authorize',token:'https://kauth.kakao.com/oauth/token'};
 throw Error('unsupported_provider');
}
function configured(provider){const c=settings(provider);return !!(c.client&&(provider!=='google'||c.secret));}
function callback(provider){return S.origin()+`/api/auth/${provider}/callback`;}
async function jsonFetch(url,options={}){
 const r=await fetch(url,{...options,signal:AbortSignal.timeout(12000),redirect:'error'});
 if(!r.ok)throw Error('provider_failed');
 return r.json();
}
async function verifyGoogleToken(token,{client,nonce},getJson=jsonFetch){
 if(typeof token!=='string'||token.length>16000)throw Error('invalid_google_token');
 const parts=token.split('.');if(parts.length!==3)throw Error('invalid_google_token');
 const header=JSON.parse(Buffer.from(parts[0],'base64url').toString());
 const claims=JSON.parse(Buffer.from(parts[1],'base64url').toString());
 if(header.alg!=='RS256'||typeof header.kid!=='string'||header.kid.length>256)throw Error('invalid_google_token');
 const jwks=await getJson('https://www.googleapis.com/oauth2/v3/certs');
 const jwk=Array.isArray(jwks.keys)&&jwks.keys.find(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.use||k.use==='sig')&&(!k.alg||k.alg==='RS256'));
 if(!jwk||!crypto.verify('RSA-SHA256',Buffer.from(parts[0]+'.'+parts[1]),crypto.createPublicKey({key:jwk,format:'jwk'}),Buffer.from(parts[2],'base64url')))throw Error('invalid_google_signature');
 const now=Math.floor(Date.now()/1000),aud=claims.aud;
 if(!['https://accounts.google.com','accounts.google.com'].includes(claims.iss)||
  !(aud===client||(Array.isArray(aud)&&aud.includes(client)&&claims.azp===client))||
  (claims.azp&&claims.azp!==client)||typeof claims.exp!=='number'||claims.exp<=now||
  typeof claims.iat!=='number'||claims.iat>now+60||typeof claims.nonce!=='string'||!S.safeEqual(claims.nonce,nonce)||
  typeof claims.sub!=='string'||!claims.sub||claims.sub.length>255||!/^[\x21-\x7e]+$/.test(claims.sub))throw Error('invalid_google_claims');
 return {subject:claims.sub,name:claims.name,email:claims.email_verified===true||claims.email_verified==='true'?S.email(claims.email):null};
}
async function exchange(provider,code,flow){
 const c=settings(provider);
 const body=new URLSearchParams({grant_type:'authorization_code',code,client_id:c.client,redirect_uri:callback(provider)});
 if(c.secret)body.set('client_secret',c.secret);
 if(provider==='google')body.set('code_verifier',flow.verifier);
 const token=await jsonFetch(c.token,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});
 if(provider==='google')return verifyGoogleToken(token.id_token,{client:c.client,nonce:flow.nonce});
 if(typeof token.access_token!=='string')throw Error('invalid_kakao_token');
 const user=await jsonFetch('https://kapi.kakao.com/v2/user/me',{headers:{Authorization:'Bearer '+token.access_token}});
 if(!(typeof user.id==='string'&&/^\d{1,30}$/.test(user.id))&&!(Number.isSafeInteger(user.id)&&user.id>0))throw Error('invalid_kakao_user');
 const account=user.kakao_account||{};
 return {subject:String(user.id),name:account.profile?.nickname||user.properties?.nickname,
  email:account.is_email_valid===true&&account.is_email_verified===true?S.email(account.email):null};
}
module.exports={settings,configured,callback,jsonFetch,verifyGoogleToken,exchange};
