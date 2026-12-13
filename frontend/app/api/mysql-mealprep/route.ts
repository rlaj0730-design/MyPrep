import { authenticatedRequest } from "../../../src/lib/myprep-auth-server";
import { env } from "cloudflare:workers";

const responseHeaders = {
  "Cache-Control": "private, no-store",
};

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: responseHeaders,
  });
}

function displayName(request: Request) {
  const raw =
    request.headers.get("oai-authenticated-user-full-name") || "";

  let name = raw;

  if (/%[0-9a-f]{2}/i.test(raw)) {
    try {
      name = decodeURIComponent(raw);
    } catch {
      name = raw;
    }
  }

  return name.trim().slice(0, 50) || "프렙 메이트";
}

async function forward(
  request: Request,
  method: "GET" | "POST",
  body?: unknown,
) {
  const memberId = request.headers.get("oai-authenticated-user-id");

  if (!memberId || !memberId.trim() || memberId.length > 50) {
    return json({ error: "로그인이 필요해요." }, 401);
  }

  const serverEnv = env as unknown as {
    APP_SERVER_SECRET?: string;
  };

  const secret = serverEnv.APP_SERVER_SECRET;

  if (!secret) {
    return json({ error: "서버 인증 설정이 필요해요." }, 503);
  }

  const headers: Record<string, string> = {
    "x-myprep-server-key": secret,
    "x-myprep-member-id": memberId,
  };

  if (method === "POST") {
    const email =
      request.headers.get("oai-authenticated-user-email")?.trim() || null;

    if (email && email.length > 255) {
      return json({ error: "회원 이메일 형식을 확인해 주세요." }, 400);
    }

    headers["Content-Type"] = "application/json";
    headers["x-myprep-member-profile"] = encodeURIComponent(
      JSON.stringify({
        name: displayName(request),
        email,
      }),
    );
  }

  try {
    const response = await fetch(
      "http://127.0.0.1:3001/api/mealprep_batch",
      {
        method,
        headers,
        body: method === "POST" ? JSON.stringify(body) : undefined,
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );

    const data: unknown = await response.json();

    if (!response.ok) {
      const message =
        data &&
        typeof data === "object" &&
        "error" in data &&
        typeof data.error === "string"
          ? data.error
          : "조리 기록 요청을 처리하지 못했어요.";

      return json({ error: message }, response.status);
    }

    if (
      (method === "GET" && !Array.isArray(data)) ||
      (method === "POST" &&
        (!data || typeof data !== "object" || Array.isArray(data)))
    ) {
      throw new Error("Unexpected mealprep response");
    }

    return json(data, response.status);
  } catch {
    return json(
      {
        error:
          method === "POST"
            ? "저장 결과를 확인하지 못했어요. 조리 기록 목록을 확인한 뒤 다시 시도해 주세요."
            : "조리 기록 서버에 연결하지 못했어요.",
      },
      502,
    );
  }
}

export async function GET(request: Request) {
  request = await authenticatedRequest(request);

  return forward(request, "GET");
}

export async function POST(request: Request) {
  request = await authenticatedRequest(request);

  const origin = request.headers.get("origin");

  if (origin !== new URL(request.url).origin) {
    return json({ error: "허용되지 않은 요청이에요." }, 403);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({ error: "요청 내용을 확인해 주세요." }, 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ error: "요청 형식이 올바르지 않아요." }, 400);
  }

  // 회원 정보는 브라우저가 보낸 본문에서 가져오지 않는다.
  return forward(request, "POST", {
    recipe_id: body.recipe_id,
    total_meals: body.total_meals,
    storage_location: body.storage_location,
    cooked_on: body.cooked_on,
  });
}