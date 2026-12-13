import { authServerKey } from "./myprep-auth-server";
const allowed=new Set(["providers","session","register","login","logout","google/start","google/callback","kakao/start","kakao/callback"]);
export async function forwardAuth(request:Request){
  const url=new URL(request.url),path=url.pathname.replace(/^\/api\/auth\//,"");
  const validMethod=request.method==="GET"?["providers","session","google/start","google/callback","kakao/start","kakao/callback"].includes(path):["register","login","logout","google/start","kakao/start"].includes(path);
  if(!allowed.has(path)||!validMethod)return Response.json({error:"지원하지 않는 인증 요청이에요."},{status:404});
  if(request.method!=="GET"&&request.headers.get("origin")!==url.origin)return Response.json({error:"허용되지 않은 요청이에요."},{status:403});
  try{
    const headers=new Headers({"x-myprep-server-key":authServerKey()});
    headers.set("accept",request.headers.get("accept")||"text/html");
    const authCookies=(request.headers.get("cookie")||"").split(";").map(value=>value.trim()).filter(value=>/^myprep_(?:session|oauth)=[a-f0-9]{64}$/.test(value));
    if(authCookies.length)headers.set("cookie",authCookies.join("; "));
    if(request.headers.has("origin"))headers.set("origin",request.headers.get("origin")!);
    if(request.headers.has("content-type"))headers.set("content-type",request.headers.get("content-type")!);
    let body:string|undefined;
    if(request.method!=="GET"){
      if(Number(request.headers.get("content-length")||0)>8192)return Response.json({error:"입력 내용이 너무 길어요."},{status:413});
      body=await request.text();if(new TextEncoder().encode(body).length>8192)return Response.json({error:"입력 내용이 너무 길어요."},{status:413});
    }
    const response=await fetch("http://127.0.0.1:3001/api/auth/"+path+url.search,{method:request.method,headers,body,redirect:"manual",signal:AbortSignal.timeout(30000),cache:"no-store"});
    const outgoing=new Headers({"Cache-Control":"private, no-store"});
    if(response.headers.has("content-type"))outgoing.set("content-type",response.headers.get("content-type")!);
    const cookieSource=response.headers as Headers & {getAll?:(name:string)=>string[]};
    const cookieHeaders=typeof cookieSource.getSetCookie === "function" ? cookieSource.getSetCookie()
      : typeof cookieSource.getAll === "function" ? cookieSource.getAll("set-cookie")
      : (cookieSource.get("set-cookie")||"").split(/,(?=\s*myprep_(?:session|oauth)=)/).filter(Boolean);
    for(const cookie of cookieHeaders)outgoing.append("set-cookie",cookie);
    if(response.headers.has("location"))outgoing.set("location",response.headers.get("location")!);
    if(response.status>=300&&response.status<400&&response.headers.has("location"))
      return new Response(null,{status:response.status,headers:outgoing});
    const text=await response.text();
    if(!text.trim())return Response.json({error:`로그인 서버 응답이 비어 있어요. (HTTP ${response.status})`},{status:502});
    try{JSON.parse(text);}catch{return Response.json({error:`로그인 서버 응답 형식을 확인하지 못했어요. (HTTP ${response.status})`},{status:502});}
    return new Response(text,{status:response.status,headers:outgoing});
  }catch{return Response.json({error:"로그인 서버에 연결하지 못했어요. 서버 실행과 인증 설정을 확인해 주세요."},{status:502});}
}
