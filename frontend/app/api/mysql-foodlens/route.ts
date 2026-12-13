export async function POST(request: Request) {
  const json = (data: unknown, status = 200) => Response.json(data, {
    status, headers: { 'Cache-Control': 'no-store' },
  });
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return json({ error: '허용되지 않은 요청이에요.' }, 403);
  }
  let names: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 5000) return json({ error: '요청 내용이 너무 커요.' }, 413);
    const body: unknown = JSON.parse(raw);
    names = body && typeof body === 'object' && 'ingredients' in body ? body.ingredients : null;
  } catch { return json({ error: '재료 이름을 확인해 주세요.' }, 400); }
  if (!Array.isArray(names) || !names.length || names.length > 20 ||
      names.some(n => typeof n !== 'string' || !n.trim() || n.length > 40)) {
    return json({ error: '재료 이름은 각 40자, 최대 20개까지 입력해 주세요.' }, 400);
  }
  try {
    const response = await fetch('http://127.0.0.1:3001/api/recipe/by-ingredients', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ingredients: names }),
      cache: 'no-store', signal: AbortSignal.timeout(20000),
    });
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw Error();
    const data = payload as Record<string, unknown>;
    if (!response.ok) return json({ error: typeof data.error === 'string' ? data.error : '레시피 조회 실패' }, response.status);
    if (!Array.isArray(data.results) || !Array.isArray(data.unmatched)) throw Error();
    return json(data);
  } catch { return json({ error: '레시피 서버에 연결하지 못했어요. 백엔드 실행 상태를 확인해 주세요.' }, 502); }
}
