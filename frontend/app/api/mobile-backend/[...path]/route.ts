const PREFIX = "/api/mobile-backend";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const path = url.pathname.slice(PREFIX.length);

  const allowed =
    /^\/api\/recipe(?:\/seasonal)?$/.test(path) ||
    /^\/api\/recipe_step\/[1-9]\d*$/.test(path) ||
    /^\/images\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:png|jpe?g|webp|gif|svg)$/i.test(path);

  if (!url.pathname.startsWith(PREFIX + "/") || !allowed) {
    return Response.json({ error: "지원하지 않는 요청이에요." }, { status: 404 });
  }

  try {
    const upstream = await fetch(
      "http://127.0.0.1:3001" + path + url.search,
      {
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(60000),
      }
    );

    if (upstream.status >= 300 && upstream.status < 400) {
      return Response.json({ error: "백엔드 주소를 확인해 주세요." }, { status: 502 });
    }

    const headers = new Headers({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    const contentType = upstream.headers.get("content-type");
    if (contentType) headers.set("Content-Type", contentType);

    return new Response(upstream.body, {
      status: upstream.status,
      headers,
    });
  } catch {
    return Response.json(
      { error: "레시피 서버에 연결하지 못했어요." },
      { status: 502 }
    );
  }
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const path = url.pathname.slice("/api/mobile-backend".length);

  if (!["/api/recognize", "/api/foodlens/recommend"].includes(path)) {
    return Response.json({ error: "지원하지 않는 요청이에요." }, { status: 404 });
  }

  if (request.headers.get("origin") !== url.origin) {
    return Response.json({ error: "허용되지 않은 요청이에요." }, { status: 403 });
  }

  const limit = 13 * 1024 * 1024;
  if (Number(request.headers.get("content-length") || 0) > limit) {
    return Response.json({ error: "사진 크기를 줄여 주세요." }, { status: 413 });
  }

  try {
    const body = await request.arrayBuffer();
    if (body.byteLength > limit) {
      return Response.json({ error: "사진 크기를 줄여 주세요." }, { status: 413 });
    }

    const headers = new Headers();
    const contentType = request.headers.get("content-type");
    if (contentType) headers.set("Content-Type", contentType);

    const upstream = await fetch("http://127.0.0.1:3001" + path, {
      method: "POST",
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(90000),
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      return Response.json({ error: "분석 서버 주소를 확인해 주세요." }, { status: 502 });
    }

    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json(
      { error: "사진 분석 서버에 연결하지 못했어요. 백엔드 로그를 확인해 주세요." },
      { status: 502 }
    );
  }
}