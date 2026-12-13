import { authenticatedRequest } from "../../../src/lib/myprep-auth-server";
import { env } from "cloudflare:workers";

const responseHeaders = { "Cache-Control": "private, no-store" };
const photoPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const actions = ["post", "post_edit", "post_delete", "comment", "comment_edit", "comment_delete", "like", "view"];

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: responseHeaders });
}

async function forward(request: Request, method: "GET" | "POST", body?: Record<string, unknown>) {
  const secret = (env as unknown as { APP_SERVER_SECRET?: string }).APP_SERVER_SECRET;
  if (!secret) return json({ error: "서버 인증 설정이 필요해요." }, 503);
  const memberId = request.headers.get("oai-authenticated-user-id");
  if (memberId !== null && (!memberId.trim() || memberId.length > 50)) {
    return json({ error: "회원 정보 형식이 올바르지 않아요." }, 400);
  }
  if (method === "POST" && body?.action !== "view" && !memberId) {
    return json({ error: "로그인이 필요해요." }, 401);
  }
  const headers: Record<string, string> = { "x-myprep-server-key": secret };
  if (memberId) headers["x-myprep-member-id"] = memberId;
  if (method === "POST") {
    let name = request.headers.get("oai-authenticated-user-full-name") || "";
    if (/%[0-9a-f]{2}/i.test(name)) {
      try { name = decodeURIComponent(name); } catch {}
    }
    const email = request.headers.get("oai-authenticated-user-email")?.trim() || null;
    if (email && email.length > 255) return json({ error: "회원 이메일 형식을 확인해 주세요." }, 400);
    headers["Content-Type"] = "application/json";
    headers["x-myprep-member-profile"] = encodeURIComponent(JSON.stringify({
      name: name.trim().slice(0, 50) || "프렙 메이트", email,
    }));
    if ((body?.action === "post" || body?.action === "post_edit") && body.photo_id != null) {
      if (typeof body.photo_id !== "string") return json({ error: "사진 정보를 확인해 주세요." }, 400);
      const photoId = body.photo_id;
      // 기존 MySQL 첨부 토큰은 Express에서 해당 게시글 소속인지 확인한다.
      if (!/^mysql-[1-9]\d{0,18}$/.test(photoId)) {
        if (!photoPattern.test(photoId)) return json({ error: "사진 정보를 확인해 주세요." }, 400);
        if (!memberId || !env.DB) return json({ error: "사진 소유자를 확인할 수 없어요." }, 503);
        try {
          const owned = await env.DB.prepare(
            "SELECT attachment_id FROM community_attachment WHERE attachment_id=? AND member_id=?",
          ).bind(photoId, memberId).first();
          if (!owned) return json({ error: "본인이 업로드한 사진만 첨부할 수 있어요." }, 403);
          headers["x-myprep-verified-photo-id"] = photoId;
        } catch {
          return json({ error: "사진 소유자를 확인하지 못했어요." }, 502);
        }
      }
    }
  }
  try {
    const response = await fetch("http://127.0.0.1:3001/api/community", {
      method, headers,
      body: method === "POST" ? JSON.stringify(body) : undefined,
      cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("Unexpected community response");
    }
    const data = payload as Record<string, unknown>;
    if (!response.ok) return json({
      error: typeof data?.error === "string" ? data.error : "커뮤니티 요청을 처리하지 못했어요.",
    }, response.status);
    if (method === "GET" && (!data || !Array.isArray(data.posts) ||
        !Array.isArray(data.comments) || !Array.isArray(data.likes))) {
      throw new Error("Unexpected community response");
    }
    if (method === "POST" && data?.success !== true) throw new Error("Unconfirmed write");
    return json(data, response.status);
  } catch {
    return json({ error: method === "POST"
      ? "처리 결과를 확인하지 못했어요. 목록을 새로 확인한 뒤 다시 시도해 주세요."
      : "커뮤니티 서버에 연결하지 못했어요." }, 502);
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
  if (Number(request.headers.get("content-length") || 0) > 100000) {
    return json({ error: "요청 내용이 너무 커요." }, 413);
  }
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 100000) return json({ error: "요청 내용이 너무 커요." }, 413);
    body = JSON.parse(raw);
  } catch { return json({ error: "요청 내용을 확인해 주세요." }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body) || !actions.includes(body.action)) {
    return json({ error: "지원하지 않는 요청이에요." }, 400);
  }
  return forward(request, "POST", {
    action: body.action, post_id: body.post_id, comment_id: body.comment_id,
    title: body.title, content: body.content, category: body.category,
    photo_id: body.photo_id, liked: body.liked,
  });
}
