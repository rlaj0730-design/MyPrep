import { authenticatedRequest } from "../../../../src/lib/myprep-auth-server";
import { env } from "cloudflare:workers";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  request = await authenticatedRequest(request);
  const { id } = await params;
  if (!env.BUCKET) return new Response(null, { status: 503 });
  let photoId = id;
  const mysqlPhoto = /^mysql-[1-9]\d{0,18}$/.test(id);
  try {
    if (mysqlPhoto) {
      const secret = (env as unknown as { APP_SERVER_SECRET?: string }).APP_SERVER_SECRET;
      if (!secret) return new Response(null, { status: 503 });
      const response = await fetch(
        "http://127.0.0.1:3001/api/community/attachment/" + id.slice(6),
        {
          headers: { "x-myprep-server-key": secret },
          cache: "no-store", signal: AbortSignal.timeout(10000),
        },
      );
      if (!response.ok) return new Response(null, { status: response.status });
      const data: unknown = await response.json();
      if (!data || typeof data !== "object" ||
          !("photo_id" in data) || typeof data.photo_id !== "string") {
        return new Response(null, { status: 404 });
      }
      photoId = data.photo_id;
    } else {
      // 기존 D1 게시글 및 본인 미게시 업로드의 접근 규칙은 유지한다.
      const uid = request.headers.get("oai-authenticated-user-id");
      if (!uid) return new Response(null, { status: 401 });
      if (!/^[a-f0-9-]{36}$/.test(id) || !env.DB) return new Response(null, { status: 404 });
      const allowed = await env.DB.prepare(
        "SELECT attachment_id FROM community_attachment WHERE attachment_id=? AND (member_id=? OR EXISTS (SELECT 1 FROM community WHERE photo_id=?))",
      ).bind(id, uid, id).first();
      if (!allowed) return new Response(null, { status: 404 });
    }
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(photoId)) {
      return new Response(null, { status: 404 });
    }
    const object = await env.BUCKET.get("photos/" + photoId);
    if (!object) return new Response(null, { status: 404 });
    return new Response(object.body, { headers: {
      "Content-Type": object.httpMetadata?.contentType || "application/octet-stream",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch { return new Response(null, { status: 502 }); }
}
