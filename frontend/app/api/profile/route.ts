import { authenticatedRequest } from "../../../src/lib/myprep-auth-server";
import { env } from "cloudflare:workers";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function forward(request: Request, method: "GET" | "POST", name?: string) {
  const id = request.headers.get("oai-authenticated-user-id");
  if (!id) return method === "GET"
    ? json({ name: null }) : json({ error: "먼저 로그인해 주세요." }, 401);
  if (!id.trim() || id.length > 50) return json({ error: "회원 정보를 확인해 주세요." }, 400);
  const secret = (env as unknown as { APP_SERVER_SECRET?: string }).APP_SERVER_SECRET;
  if (!secret) return json({ error: "서버 인증 설정이 필요해요." }, 503);
  const email = request.headers.get("oai-authenticated-user-email")?.trim() || null;
  if (method === "POST" && email && email.length > 255) {
    return json({ error: "회원 이메일 형식을 확인해 주세요." }, 400);
  }
  const headers: Record<string, string> = {
    "x-myprep-server-key": secret,
    "x-myprep-member-id": id,
  };
  if (method === "POST") {
    headers["Content-Type"] = "application/json";
    // 새 MySQL 회원을 만들 때도 서버가 확인한 계정 ID를 사용한다.
    headers["x-myprep-member-profile"] = encodeURIComponent(JSON.stringify({ name, email }));
  }
  try {
    const response = await fetch("http://127.0.0.1:3001/api/community/profile", {
      method, headers,
      body: method === "POST" ? JSON.stringify({ name }) : undefined,
      cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw Error("Unexpected profile response");
    }
    const result = payload as Record<string, unknown>;
    if (!response.ok) return json({ error: typeof result.error === "string"
      ? result.error : "프로필 요청을 처리하지 못했어요." }, response.status);
    if (!(result.name === null || typeof result.name === "string")) throw Error("Invalid name");
    if (method === "POST" && (result.ok !== true || result.name !== name)) throw Error("Unconfirmed write");
    return json(method === "GET" ? { name: result.name } : { ok: true, name: result.name });
  } catch {
    return json({ error: method === "POST"
      ? "저장 결과를 확인하지 못했어요. 새로고침 후 이름을 확인해 주세요."
      : "프로필 서버에 연결하지 못했어요." }, 502);
  }
}

export async function GET(request: Request) {
  request = await authenticatedRequest(request);
 return forward(request, "GET"); }

export async function POST(request: Request) {
  request = await authenticatedRequest(request);

  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return json({ error: "허용되지 않은 요청이에요." }, 403);
  }
  let payload: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 5000) return json({ error: "요청 내용이 너무 커요." }, 413);
    payload = JSON.parse(raw);
  } catch { return json({ error: "입력 내용을 확인해 주세요." }, 400); }
  if (!payload || typeof payload !== "object" || !("name" in payload) ||
      typeof payload.name !== "string" || !payload.name.trim() || payload.name.trim().length > 20) {
    return json({ error: "이름은 1~20자로 입력해 주세요." }, 400);
  }
  return forward(request, "POST", payload.name.trim());
}
