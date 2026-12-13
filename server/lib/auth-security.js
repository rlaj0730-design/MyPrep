'use strict';
const crypto = require('node:crypto');
const {promisify} = require('node:util');
const scrypt = promisify(crypto.scrypt);
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const random = () => crypto.randomBytes(32).toString('hex');
const SCRYPT = {N:32768,r:8,p:3,maxmem:64*1024*1024};
function safeEqual(a,b) {
  const x=Buffer.from(String(a)),y=Buffer.from(String(b));
  return x.length===y.length && crypto.timingSafeEqual(x,y);
}
function cookie(req,name) {
  const values=String(req.headers.cookie||'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(name+'='));
  if(values.length!==1)return '';
  const value=values[0].slice(name.length+1);
  return /^[a-f0-9]{64}$/.test(value)?value:'';
}
function origin() {
  const url=new URL(process.env.APP_PUBLIC_ORIGIN||'http://localhost:5173');
  if(url.origin!==url.href.replace(/\/$/,'') || !['http:','https:'].includes(url.protocol))throw Error('APP_PUBLIC_ORIGIN must be an origin');
  if(url.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(url.hostname))throw Error('HTTPS required outside localhost');
  return url.origin;
}
function setCookie(res,name,value,maxAge,path='/') {
  res.append('Set-Cookie',`${name}=${value}; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${origin().startsWith('https:')?'; Secure':''}`);
}
function email(value) {
  if(typeof value!=='string')return null;
  const v=value.trim().toLowerCase();
  return v.length<=254&&/^[\x21-\x7e]+$/.test(v)&&/^[^\s@\x00-\x1f]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(v)?v:null;
}
function passwordValid(value) {return typeof value==='string'&&Array.from(value).length>=8&&Array.from(value).length<=128&&Buffer.byteLength(value)<=512;}
async function hashPassword(value) {
  const salt=crypto.randomBytes(16).toString('hex');
  const hash=await scrypt(value,salt,64,SCRYPT);
  return `scrypt$32768$8$3$${salt}$${hash.toString('hex')}`;
}
async function verifyPassword(value,stored) {
  if(!passwordValid(value)||typeof stored!=='string')return false;
  const match=/^scrypt\$32768\$8\$3\$([a-f0-9]{32})\$([a-f0-9]{128})$/.exec(stored);
  if(!match)return false;
  const hash=await scrypt(value,match[1],64,SCRYPT);
  return safeEqual(hash.toString('hex'),match[2]);
}
function requireGateway(req,res,next) {
  res.set('Cache-Control','private, no-store');
  const secret=process.env.APP_SERVER_SECRET;
  if(!secret)return res.status(503).json({error:'서버 인증 설정이 필요해요.'});
  if(!safeEqual(req.get('x-myprep-server-key')||'',secret))return res.status(401).json({error:'인증이 필요해요.'});
  if(['POST','PUT','PATCH','DELETE'].includes(req.method)&&req.get('origin')!==origin())return res.status(403).json({error:'허용되지 않은 요청이에요.'});
  next();
}
const buckets=new Map();
function limit(key,max=20) {
  const now=Date.now();
  for(const [k,b]of buckets)if(b.until<=now)buckets.delete(k);
  let bucket=buckets.get(key);
  if(!bucket){if(buckets.size>=10000)return false;bucket={count:0,until:now+15*60000};buckets.set(key,bucket);}
  return ++bucket.count<=max;
}
async function getSession(db,req) {
  const token=cookie(req,'myprep_session');if(!token)return null;
  const [rows]=await db.execute(`SELECT m.member_id AS id,m.member_name AS name,m.email,m.nickname,
    TIMESTAMPDIFF(SECOND,s.created_at,UTC_TIMESTAMP()) AS age_seconds FROM myprep_auth_session s JOIN member m ON m.member_id=s.member_id
    WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP()`,[digest(token)]);
  return rows[0]||null;
}
async function createSession(db,req,res,memberId) {
  const token=random();
  await db.execute('DELETE FROM myprep_auth_session WHERE expires_at<=UTC_TIMESTAMP()');
  await db.execute('INSERT INTO myprep_auth_session(token_hash,member_id,created_at,expires_at) VALUES (?,?,UTC_TIMESTAMP(),DATE_ADD(UTC_TIMESTAMP(),INTERVAL 7 DAY))',[digest(token),memberId]);
  const old=cookie(req,'myprep_session');
  if(old)await db.execute('DELETE FROM myprep_auth_session WHERE token_hash=?',[digest(old)]);
  setCookie(res,'myprep_session',token,7*86400);
}
module.exports={digest,random,safeEqual,cookie,origin,setCookie,email,passwordValid,hashPassword,verifyPassword,requireGateway,limit,getSession,createSession};
