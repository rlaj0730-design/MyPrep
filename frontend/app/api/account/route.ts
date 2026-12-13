import { authenticatedRequest } from "../../../src/lib/myprep-auth-server";
export const dynamic="force-dynamic";
export async function DELETE(request:Request){
 request=await authenticatedRequest(request);
 if(!request.headers.get("oai-authenticated-user-id"))return Response.json({error:"로그인 후 이용해 주세요."},{status:401});
 if(request.headers.get("origin")!==new URL(request.url).origin)return Response.json({error:"허용되지 않은 요청이에요."},{status:403});
 // 기존 D1만 삭제하고 MySQL 회원은 남기는 잘못된 성공 처리를 방지한다.
 return Response.json({error:"새 회원 인증으로 전환 중이라 회원 탈퇴 처리는 아직 준비 중이에요. 회원과 연결된 MySQL 기록까지 함께 삭제하도록 추가 연결이 필요해요."},{status:409});
}
