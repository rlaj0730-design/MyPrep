'use client';
import {useEffect,useState} from 'react';
export default function MyPrepSocialConnections(){
 const [available,setAvailable]=useState({google:false,kakao:false}),[linked,setLinked]=useState<string[]>([]),[busy,setBusy]=useState(''),[error,setError]=useState('');
 useEffect(()=>{let active=true;Promise.all([fetch('/api/auth/providers').then(r=>r.ok?r.json():null),fetch('/api/auth/session').then(r=>r.ok?r.json():null)])
 .then(([p,s])=>{if(!active)return;if(p)setAvailable(p);if(Array.isArray(s?.providers))setLinked(s.providers);}).catch(()=>{});return()=>{active=false};},[]);
 async function connect(provider:'google'|'kakao'){
  if(busy)return;setBusy(provider);setError('');
  try{const response=await fetch(`/api/auth/${provider}/start`,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({mode:'link'})});
   const value=await response.json();if(!response.ok)throw Error(value.error||'연결을 시작하지 못했어요.');
   const url=new URL(value.url);if(!['https://accounts.google.com','https://kauth.kakao.com'].includes(url.origin))throw Error('로그인 주소를 확인하지 못했어요.');
   window.location.assign(url.href);
  }catch(e){setError(e instanceof Error?e.message:'다시 시도해 주세요.');setBusy('');}
 }
 return <div className="myprep-social-connections"><h3>간편 로그인 연결</h3><p>연결하면 같은 계정의 찜과 기록을 사용할 수 있어요.</p><div>
 {(['google','kakao'] as const).map(provider=><button key={provider} type="button" disabled={!!busy||!available[provider]||linked.includes(provider)} className={`myprep-social ${provider}`} onClick={()=>void connect(provider)}>
  {provider==='google'?'Google':'카카오'} {linked.includes(provider)?'연결됨':!available[provider]?'설정 준비 중':busy===provider?'연결 중…':'연결하기'}</button>)}
 </div>{error&&<p role="alert">{error}</p>}</div>;
}
