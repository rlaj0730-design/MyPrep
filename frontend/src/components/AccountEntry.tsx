'use client';
import {useEffect,useState} from 'react';
import {X,Eye,EyeOff,ArrowRight,MessageCircle} from 'lucide-react';
import {readJsonResponse} from "../lib/api-response";

import './myprep-auth.css';
const oauthErrors:Record<string,string>={
 provider_unavailable:'간편 로그인 설정을 준비 중이에요.',expired_flow:'로그인 시간이 지났어요. 다시 시작해 주세요.',
 login_cancelled:'간편 로그인을 취소했어요.',provider_taken:'다른 MyPrep 계정에 연결된 계정이에요.',
 email_conflict:'같은 이메일의 기존 계정이 있어요. 기존 방식으로 로그인한 뒤 간편 로그인 연결을 이용해 주세요.',
 already_linked:'이미 연결된 계정이에요. 기존 로그인 방식을 확인해 주세요.',login_failed:'간편 로그인을 완료하지 못했어요. 설정을 확인한 뒤 다시 시도해 주세요.'};
export default function AccountEntry({mode,user,onClose,onSaved}:{mode:'login'|'register';user:any;onClose:()=>void;onSaved:()=>Promise<void>}){
 const [screen,setScreen]=useState(mode),[name,setName]=useState(''),[nickname,setNickname]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirmation,setConfirmation]=useState('');
 const [show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [providers,setProviders]=useState({google:false,kakao:false}),[providerLoaded,setProviderLoaded]=useState(false);
 useEffect(()=>{let active=true;fetch('/api/auth/providers').then(async r=>{if(!r.ok)throw Error();return r.json();})
  .then(value=>{if(active){setProviders({google:value.google===true,kakao:value.kakao===true});setProviderLoaded(true);}}).catch(()=>{if(active)setProviderLoaded(true);});
  const code=new URLSearchParams(location.search).get('auth_error');if(code)setError(oauthErrors[code]||oauthErrors.login_failed);
  return()=>{active=false};},[]);
 async function submit(event:React.FormEvent){
  event.preventDefault();if(busy)return;
  if(screen==='register'&&password!==confirmation){setError('비밀번호가 서로 달라요.');return;}
  setBusy(true);setError('');
  try{
   const response=await fetch('/api/auth/'+(screen==='register'?'register':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,...(screen==='register'?{name,nickname}:{})})});
   const result=await readJsonResponse(response,"로그인") as {error?:string};if(!response.ok)throw Error(result.error||'로그인하지 못했어요.');
   setPassword('');setConfirmation('');await onSaved();onClose();
  }catch(e){setError(e instanceof Error?e.message:'다시 시도해 주세요.');}finally{setBusy(false);}
 }
 return <section className="account-entry myprep-auth-entry" aria-labelledby="account-entry-title">
  <button type="button" className="account-entry-close" onClick={onClose} aria-label="회원 화면 닫기"><X size={20}/></button>

  <h1 id="account-entry-title">{user?'나의 식탁으로 돌아왔어요':screen==='register'?'나만의 식탁을 시작해요':'다시 만나 반가워요'}</h1>
  <p>{user?`${user.name}님, 저장한 레시피와 기록을 이어가세요.`:screen==='register'?'자주 만드는 한 끼부터, 차곡차곡 모아보세요.':'저장한 레시피와 나의 이야기를 이어가세요.'}</p>
  {user?<button type="button" className="account-continue" onClick={onClose}>마이프렙 시작하기<ArrowRight size={18}/></button>:<>
   <form onSubmit={submit} className="myprep-auth-form">
    {screen==='register'&&<><label htmlFor="auth-name">이름</label><input id="auth-name" autoComplete="name" maxLength={50} required value={name} onChange={e=>setName(e.target.value)}/>
    <label htmlFor="auth-nickname">닉네임</label><input id="auth-nickname" autoComplete="nickname" maxLength={30} required value={nickname} onChange={e=>setNickname(e.target.value)}/></>}
    <label htmlFor="auth-email">이메일</label><input id="auth-email" type="email" inputMode="email" autoComplete="username" maxLength={254} placeholder="myprep@example.com" required value={email} onChange={e=>setEmail(e.target.value)}/>
    <label htmlFor="auth-password">비밀번호</label><div className="myprep-password"><input id="auth-password" type={show?'text':'password'} autoComplete={screen==='register'?'new-password':'current-password'} minLength={8} maxLength={128} placeholder="8자 이상 입력해 주세요" required value={password} onChange={e=>setPassword(e.target.value)}/>
    <button type="button" onClick={()=>setShow(v=>!v)} aria-label={show?'비밀번호 숨기기':'비밀번호 보기'} aria-pressed={show}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>
    {screen==='register'&&<><label htmlFor="auth-confirm">비밀번호 확인</label><input id="auth-confirm" type={show?'text':'password'} autoComplete="new-password" required minLength={8} maxLength={128} value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></>}
    {error&&<p className="myprep-auth-error" role="alert">{error}</p>}
    <button type="submit" className="account-continue" disabled={busy}>{busy?'확인 중…':screen==='register'?'회원가입':'로그인'}<ArrowRight size={18}/></button>
   </form>
   <div className="myprep-auth-divider"><span>또는 간편하게 시작하기</span></div>
   <div className="myprep-social-buttons">{(['google','kakao'] as const).map(provider=><form key={provider} action={`/api/auth/${provider}/start`} method="post">
    <button type="submit" className={`myprep-social ${provider}`} disabled={!providers[provider]} title={!providers[provider]?'개발자 앱 연결 설정이 필요해요.':undefined}>
     <span aria-hidden="true" className="myprep-provider-icon">{provider==='google'?'G':<MessageCircle size={19} fill="currentColor"/>}</span>{provider==='google'?'Google로 계속하기':'카카오로 계속하기'}
    </button></form>)}</div>
   {providerLoaded&&(!providers.google||!providers.kakao)&&<p className="account-note">흐리게 표시된 간편 로그인은 연결 설정을 준비 중이에요.</p>}
   <p className="myprep-auth-switch">{screen==='register'?'이미 계정이 있나요?':'아직 계정이 없나요?'} <button type="button" onClick={()=>{setScreen(screen==='register'?'login':'register');setError('');setPassword('');setConfirmation('');}}>{screen==='register'?'로그인':'회원가입'}</button></p>
  </>}
 </section>;
}
