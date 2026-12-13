'use strict';
const express=require('express');
const crypto=require('node:crypto');
const db=require('../config/db');
const S=require('../lib/auth-security');
const O=require('../lib/auth-oauth');
const router=express.Router();
router.use(S.requireGateway);
router.use(express.urlencoded({extended:false,limit:'8kb'}));
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
const userReply=u=>u?{id:u.id,name:u.name,nickname:u.nickname,email:u.email||''}:null;
const fail=(message,status=400)=>{const e=Error(message);e.status=status;throw e;};
function name(value,max=50){return typeof value==='string'?Array.from(value.trim()).slice(0,max).join(''):'';}
router.get('/providers',(req,res)=>res.json({google:O.configured('google'),kakao:O.configured('kakao')}));
router.get('/session',wrap(async(req,res)=>{
 const user=await S.getSession(db,req);
 let providers=[];
 if(user){const [rows]=await db.execute('SELECT provider FROM myprep_auth_identity WHERE member_id=?',[user.id]);providers=rows.map(r=>r.provider);}
 res.json({user:userReply(user),providers});
}));
router.post('/register',wrap(async(req,res)=>{
 const mail=S.email(req.body?.email),password=req.body?.password;
 const memberName=name(req.body?.name),nickname=name(req.body?.nickname,30);
 if(!mail||!S.passwordValid(password)||!memberName||!nickname||Array.from(req.body.name.trim()).length>50||Array.from(req.body.nickname.trim()).length>30)
  fail('이메일, 이름, 닉네임과 비밀번호(8~128자)를 확인해 주세요.');
 if(!S.limit('register-global',100)||!S.limit('register:'+S.digest(mail),10))fail('요청이 많아요. 잠시 후 다시 시도해 주세요.',429);
 const passwordHash=await S.hashPassword(password),memberId='mp_'+crypto.randomUUID();
 try{
  await db.execute('INSERT INTO member(member_id,member_name,nickname,email,password_hash,phone) VALUES(?,?,?,?,?,NULL)',[memberId,memberName,nickname,mail,passwordHash]);
 }catch(error){if(error.code==='ER_DUP_ENTRY')fail('이미 사용 중인 이메일 또는 닉네임이에요. 다른 계정의 비밀번호를 새로 설정하지는 않아요.',409);throw error;}
 await S.createSession(db,req,res,memberId);
 res.status(201).json({user:{id:memberId,name:memberName,nickname,email:mail}});
}));
router.post('/login',wrap(async(req,res)=>{
 const mail=S.email(req.body?.email),password=req.body?.password;
 if(!mail||!S.passwordValid(password))fail('이메일 또는 비밀번호를 확인해 주세요.',401);
 if(!S.limit('login-global',500)||!S.limit('login:'+S.digest(mail),30))fail('로그인 시도가 많아요. 잠시 후 다시 시도해 주세요.',429);
 const [rows]=await db.execute('SELECT member_id AS id,member_name AS name,nickname,email,password_hash FROM member WHERE email=?',[mail]);
 const member=rows[0];
 // 존재하지 않는 계정에도 동일한 해시 비용을 적용한다.
 const dummy='scrypt$32768$8$3$'+'0'.repeat(32)+'$'+'0'.repeat(128);
 if(!await S.verifyPassword(password,member?.password_hash||dummy))fail('이메일 또는 비밀번호를 확인해 주세요.',401);
 await S.createSession(db,req,res,member.id);
 res.json({user:userReply(member)});
}));
router.post('/logout',wrap(async(req,res)=>{
 const token=S.cookie(req,'myprep_session');
 if(token)await db.execute('DELETE FROM myprep_auth_session WHERE token_hash=?',[S.digest(token)]);
 S.setCookie(res,'myprep_session','',0);
 res.json({ok:true});
}));
async function start(req,res){
 const provider=req.params.provider;
 if(!['google','kakao'].includes(provider)||!O.configured(provider))return res.redirect(303,S.origin()+'/?account=login&auth_error=provider_unavailable#favorites');
 if(!S.limit('oauth-start-global',500))fail('로그인 요청이 많아요. 잠시 후 다시 시도해 주세요.',429);
 const link=req.body?.mode==='link';
 const user=link?await S.getSession(db,req):null;
 if(link&&!user)fail('계정 연결 전에 먼저 로그인해 주세요.',401);
 if(link&&(!Number.isFinite(Number(user.age_seconds))||Number(user.age_seconds)<0||Number(user.age_seconds)>900))fail('계정 연결을 위해 다시 로그인해 주세요.',401);
 const state=S.random(),browser=S.random(),nonce=S.random(),verifier=S.random();
 await db.execute('DELETE FROM myprep_auth_flow WHERE expires_at<=UTC_TIMESTAMP()');
 await db.execute(`INSERT INTO myprep_auth_flow(state_hash,provider,browser_hash,nonce,verifier,link_member_id,link_session_hash,expires_at)
  VALUES(?,?,?,?,?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 10 MINUTE))`,
  [S.digest(state),provider,S.digest(browser),nonce,provider==='google'?verifier:null,user?.id||null,link?S.digest(S.cookie(req,'myprep_session')):null]);
 S.setCookie(res,'myprep_oauth',browser,600,'/api/auth');
 const c=O.settings(provider),url=new URL(c.authorize);
 for(const [key,value]of Object.entries({client_id:c.client,redirect_uri:O.callback(provider),response_type:'code',state}))url.searchParams.set(key,value);
 if(provider==='google'){
  url.searchParams.set('scope','openid email profile');url.searchParams.set('nonce',nonce);
  url.searchParams.set('code_challenge',crypto.createHash('sha256').update(verifier).digest('base64url'));
  url.searchParams.set('code_challenge_method','S256');url.searchParams.set('prompt','select_account');
 }
 // 카카오 이메일은 동의/권한에 따라 없을 수 있으므로 필수 가입 조건으로 두지 않는다.
 if((req.get('accept')||'').includes('application/json'))return res.json({url:url.href});
 res.redirect(303,url.href);
}
router.post('/:provider/start',wrap(start));
router.get('/:provider/start',wrap(start));
router.get('/:provider/callback',wrap(async(req,res)=>{
 const provider=req.params.provider;
 const finish=error=>res.redirect(303,S.origin()+`/?account=login&${error?'auth_error='+encodeURIComponent(error):'auth_success=1'}#favorites`);
 try{
  if(!['google','kakao'].includes(provider)||!O.configured(provider))throw Error('provider_unavailable');
  const state=req.query.state,browser=S.cookie(req,'myprep_oauth');
  if(typeof state!=='string'||!/^[a-f0-9]{64}$/.test(state)||!browser)throw Error('expired_flow');
  const [flows]=await db.execute('SELECT * FROM myprep_auth_flow WHERE state_hash=? AND expires_at>UTC_TIMESTAMP()',[S.digest(state)]);
  const flow=flows[0];
  if(!flow||flow.provider!==provider||!S.safeEqual(flow.browser_hash,S.digest(browser)))throw Error('expired_flow');
  const [consumed]=await db.execute('DELETE FROM myprep_auth_flow WHERE state_hash=?',[S.digest(state)]);
  if(consumed.affectedRows!==1)throw Error('expired_flow');
  S.setCookie(res,'myprep_oauth','',0,'/api/auth');
  if(req.query.error||typeof req.query.code!=='string'||req.query.code.length>4096)throw Error('login_cancelled');
  if(flow.link_member_id){
   const current=await S.getSession(db,req);
   if(!current||current.id!==flow.link_member_id||!S.safeEqual(flow.link_session_hash,S.digest(S.cookie(req,'myprep_session'))))throw Error('expired_flow');
  }
  const profile=await O.exchange(provider,req.query.code,flow);
  const connection=await db.getConnection();let memberId;
  try{
   await connection.beginTransaction();
   const [existing]=await connection.execute('SELECT member_id FROM myprep_auth_identity WHERE provider=? AND provider_subject=? FOR UPDATE',[provider,profile.subject]);
   if(existing.length){
    memberId=existing[0].member_id;
    if(flow.link_member_id&&memberId!==flow.link_member_id)throw Error('provider_taken');
   }else if(flow.link_member_id){
    memberId=flow.link_member_id;
    await connection.execute('INSERT INTO myprep_auth_identity(provider,provider_subject,member_id) VALUES(?,?,?)',[provider,profile.subject,memberId]);
   }else{
    // 이메일이 같다는 이유로 기존 계정이나 ChatGPT 계정에 자동 연결하지 않는다.
    if(profile.email){const [same]=await connection.execute('SELECT member_id FROM member WHERE email=?',[profile.email]);if(same.length)throw Error('email_conflict');}
    memberId='mp_'+crypto.randomUUID();
    const nickname='프렙_'+crypto.randomBytes(10).toString('hex');
    await connection.execute('INSERT INTO member(member_id,member_name,nickname,email,password_hash,phone) VALUES(?,?,?,?,NULL,NULL)',[memberId,name(profile.name)||'프렙 메이트',nickname,profile.email]);
    await connection.execute('INSERT INTO myprep_auth_identity(provider,provider_subject,member_id) VALUES(?,?,?)',[provider,profile.subject,memberId]);
   }
   await connection.commit();
  }catch(error){await connection.rollback();throw error;}finally{connection.release();}
  await S.createSession(db,req,res,memberId);
  return finish();
 }catch(error){
  const known=['provider_unavailable','expired_flow','login_cancelled','provider_taken','email_conflict'];
  const reason=known.includes(error.message)?error.message:error.code==='ER_DUP_ENTRY'?'already_linked':'login_failed';
  // 토큰/인가 코드/비밀 값은 로그와 리다이렉트에 포함하지 않는다.
  return finish(reason);
 }
}));
router.use((error,req,res,next)=>{
 console.error('auth request failed',error.code||error.status||'AUTH_ERROR');
 res.status(error.status||500).json({error:error.status?error.message:'로그인 처리를 완료하지 못했어요. 서버 설정을 확인해 주세요.'});
});
module.exports=router;
