'use client';
import {useState} from 'react';
import {LogOut} from 'lucide-react';
export default function MyPrepLogoutButton({className='',onCleared}:{className?:string;onCleared?:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 return <><button type="button" className={className} disabled={busy} onClick={async()=>{
  if(busy)return;setBusy(true);setError('');
  try{const response=await fetch('/api/auth/logout',{method:'POST'});const value=await response.json();if(!response.ok)throw Error(value.error||'로그아웃하지 못했어요.');onCleared?.();window.location.assign('/?account=login#favorites');}
  catch(e){setError(e instanceof Error?e.message:'다시 시도해 주세요.');setBusy(false);}
 }}><LogOut size={19}/><span>{busy?'로그아웃 중…':'로그아웃'}</span></button>{error&&<p role="alert">{error}</p>}</>;
}
