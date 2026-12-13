import { authenticatedRequest } from "../../../src/lib/myprep-auth-server";
import {env} from 'cloudflare:workers';
export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const clean=(value:unknown,max:number)=>typeof value==='string'?value.trim().slice(0,max):'';
const locations=['냉장','냉동','실온'];
const categories=['채소·과일','육류·생선','유제품·달걀','기타'];
export async function GET(req:Request){
  req = await authenticatedRequest(req);

  const id=req.headers.get('oai-authenticated-user-id');
  if(!id)return reply({items:[]});
  if(!env.DB)return reply({error:'냉장고를 준비 중이에요.'},503);
  try{const result=await env.DB.prepare('SELECT item_id,name,quantity,unit,category,location,purchased_at,source,receipt_code,created_at FROM pantry_item WHERE member_id=? ORDER BY created_at DESC').bind(id).all();return reply({items:result.results});}
  catch{return reply({error:'식재료를 불러오지 못했어요. 다시 시도해 주세요.'},500);}
}
export async function POST(req:Request){
  req = await authenticatedRequest(req);

  const id=req.headers.get('oai-authenticated-user-id');
  if(!id)return reply({error:'로그인 후 이용해 주세요.'},401);
  if(req.headers.get('origin')&&req.headers.get('origin')!==new URL(req.url).origin)return reply({error:'허용되지 않은 요청입니다.'},403);
  if(!env.DB)return reply({error:'저장소를 준비 중이에요.'},503);
  try{
    const raw=await req.text();if(raw.length>30000)return reply({error:'한 번에 50개 이하로 등록해 주세요.'},413);
    const body=JSON.parse(raw),db=env.DB;
    if(body.action==='import'){
      if(!Array.isArray(body.items)||body.items.length<1||body.items.length>50)return reply({error:'등록할 식재료를 확인해 주세요.'},400);
      const batch=clean(body.batch_id,60),date=clean(body.purchased_at,10),today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Seoul'});
      if(!/^[a-zA-Z0-9-]{8,60}$/.test(batch)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>today||date<'2000-01-01')return reply({error:'구입 날짜를 확인해 주세요.'},400);
      const items=body.items.map((x:any)=>({name:clean(x.name,100),quantity:Number(x.quantity),unit:clean(x.unit,10),category:clean(x.category,20),location:clean(x.location,10)}));
      if(items.some((x:any)=>!x.name||!Number.isInteger(x.quantity)||x.quantity<1||x.quantity>999||!x.unit||!locations.includes(x.location)||!categories.includes(x.category)))return reply({error:'품목명·수량(1~999)·단위·보관 위치를 확인해 주세요.'},400);
      const now=new Date().toISOString(),source=body.source==='receipt'?'receipt':'manual',code=clean(body.receipt_code,100)||null;
      const results=await db.batch(items.map((x:any,i:number)=>db.prepare('INSERT OR IGNORE INTO pantry_item (item_id,member_id,name,quantity,unit,category,location,purchased_at,source,receipt_code,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(batch+'-'+i,id,x.name,x.quantity,x.unit,x.category,x.location,date,source,code,now)));
      return reply({ok:true,imported:results.reduce((n:number,r:any)=>n+(r.meta.changes||0),0)});
    }
    if(body.action==='adjust'){
      if(![-1,1].includes(body.delta))return reply({error:'수량 변경을 확인해 주세요.'},400);
      const result=await db.prepare('UPDATE pantry_item SET quantity=quantity+? WHERE member_id=? AND item_id=? AND quantity+? BETWEEN 0 AND 999').bind(body.delta,id,clean(body.id,100),body.delta).run();
      if(!result.meta.changes)return reply({error:'수량을 변경할 수 없어요. 다시 확인해 주세요.'},409);
      return reply({ok:true});
    }
    return reply({error:'지원하지 않는 요청입니다.'},400);
  }catch{return reply({error:'저장하지 못했어요. 입력 내용을 확인하고 다시 시도해 주세요.'},500);}
}
