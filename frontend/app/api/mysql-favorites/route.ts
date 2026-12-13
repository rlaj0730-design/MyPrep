import { authenticatedRequest } from "../../../src/lib/myprep-auth-server";
import { env } from "cloudflare:workers";

export const dynamic = "force-dynamic";

type ServerEnv = {
  APP_SERVER_SECRET?: string;
};

const backendUrl = "http://127.0.0.1:3001/api/favorite";

function reply(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

async function forward(
  request: Request,
  method: "GET" | "PUT" | "DELETE",
  recipeId?: string,
) {
  const memberId = request.headers.get("oai-authenticated-user-id");

  if (!memberId || memberId.length > 50) {
    return reply({ error: "로그인 후 이용해 주세요." }, 401);
  }

  const secret = (env as unknown as ServerEnv).APP_SERVER_SECRET;

  if (!secret) {
    return reply({ error: "앱 서버 연결 설정이 필요해요." }, 503);
  }

  let name = request.headers.get("oai-authenticated-user-full-name") || "";

  if (
    request.headers.get("oai-authenticated-user-full-name-encoding") ===
    "percent-encoded-utf-8"
  ) {
    try {
      name = decodeURIComponent(name);
    } catch {
      return reply({ error: "로그인 프로필을 확인해 주세요." }, 400);
    }
  }

  const profile = {
    name: Array.from(name.trim() || "프렙 메이트").slice(0, 50).join(""),
    email: request.headers.get("oai-authenticated-user-email")?.trim() || null,
  };

  try {
    const response = await fetch(
      recipeId ? `${backendUrl}/${encodeURIComponent(recipeId)}` : backendUrl,
      {
        method,
        headers: {
          "x-myprep-server-key": secret,
          "x-myprep-member-id": memberId,
          "x-myprep-member-profile": encodeURIComponent(JSON.stringify(profile)),
        },
        signal: AbortSignal.timeout(10_000),
      },
    );

    const data: unknown = await response.json();
    return reply(data, response.status);
  } catch {
    return reply({ error: "찜 서버에 연결하지 못했어요." }, 502);
  }
}

export async function GET(request: Request) {
  request = await authenticatedRequest(request);

  return forward(request, "GET");
}

export async function POST(request: Request) {
  request = await authenticatedRequest(request);

  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return reply({ error: "허용되지 않은 요청이에요." }, 403);
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return reply({ error: "요청 내용을 확인해 주세요." }, 400);
  }

  if (typeof body !== "object" || body === null) {
    return reply({ error: "요청 내용을 확인해 주세요." }, 400);
  }

  const { recipe_id, saved } = body as {
    recipe_id?: unknown;
    saved?: unknown;
  };

  const validIdType =
    typeof recipe_id === "string" ||
    (typeof recipe_id === "number" && Number.isSafeInteger(recipe_id));

  if (
    !validIdType ||
    !/^[1-9]\d{0,18}$/.test(String(recipe_id)) ||
    typeof saved !== "boolean"
  ) {
    return reply({ error: "레시피와 찜 상태를 확인해 주세요." }, 400);
  }

  return forward(request, saved ? "PUT" : "DELETE", String(recipe_id));
}