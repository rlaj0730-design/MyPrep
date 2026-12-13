import { env } from "cloudflare:workers";
export type AuthUser = {id:string;name:string;email:string;nickname?:string};
const backend="http://127.0.0.1:3001/api/auth";
export function authServerKey(): string {
  const key=(env as unknown as {APP_SERVER_SECRET?:string}).APP_SERVER_SECRET;
  if(!key)throw new Error("서버 인증 설정이 필요해요.");
  return key;
}
export function sessionCookie(request:Request):string {
  const values=(request.headers.get("cookie")||"").split(";").map(s=>s.trim()).filter(s=>s.startsWith("myprep_session="));
  return values.length===1&&/^myprep_session=[a-f0-9]{64}$/.test(values[0])?values[0]:"";
}
export async function readAuthUser(request:Request):Promise<AuthUser|null>{
  const cookie=sessionCookie(request);if(!cookie)return null;
  const response=await fetch(backend+"/session",{headers:{cookie,"x-myprep-server-key":authServerKey()},cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new Error("회원 인증 서버에 연결하지 못했어요.");
  const value=await response.json() as {user?:unknown};
  if(value.user===null)return null;
  const user=value.user as Partial<AuthUser>;
  if(!user||typeof user.id!=="string"||!user.id||user.id.length>50||typeof user.name!=="string"||typeof user.email!=="string")throw new Error("회원 인증 응답을 확인하지 못했어요.");
  return user as AuthUser;
}
// 기존 기능들의 회원 ID 전달 형식을 유지하되, 외부 헤더 대신 MySQL 세션으로 검증한다.
// Vinext가 전달한 Request는 전역 Request와 생성자가 다를 수 있다.
// 본문 스트림을 복사하지 않고 원본의 메서드/접근자를 그대로 사용한다.
export function requestWithHeaders(request:Request, headers:Headers):Request {
  return new Proxy(request, {
    get(target, property) {
      if(property === "headers") return headers;
      if(property === "clone") return () => requestWithHeaders(target.clone(),new Headers(headers));
      const value = Reflect.get(target,property,target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
export async function authenticatedRequest(request:Request):Promise<Request>{
  const headers=new Headers(request.headers);
  for(const name of [...headers.keys()])if(name.toLowerCase().startsWith("oai-authenticated-")||name.toLowerCase().startsWith("x-myprep-"))headers.delete(name);
  const user=await readAuthUser(request);
  if(user){
    headers.set("oai-authenticated-user-id",user.id);
    headers.set("oai-authenticated-user-email",user.email);
    headers.set("oai-authenticated-user-full-name",encodeURIComponent(user.name));
    headers.set("oai-authenticated-user-full-name-encoding","percent-encoded-utf-8");
  }
  return requestWithHeaders(request,headers);
}
