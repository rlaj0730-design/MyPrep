export async function GET(request: Request) {
  const json = (body: unknown, status = 200) => Response.json(body, {
    status, headers: { 'Cache-Control': 'no-store' },
  });
  const url = new URL(request.url);
  const recipe = url.searchParams.get('recipe_id');
  if (!recipe || !/^[1-9]\d{0,18}$/.test(recipe)) return json({ error: '레시피 번호를 확인해 주세요.' }, 400);
  const query = new URLSearchParams();
  for (const key of ['meals','base_meals','owned','assume_single_meal']) {
    const values = url.searchParams.getAll(key);
    if (values.length > 1 || (values[0] && values[0].length > 5000)) return json({ error: '입력값을 확인해 주세요.' }, 400);
    if (values[0]) query.set(key, values[0]);
  }
  try {
    const response = await fetch(`http://127.0.0.1:3001/api/recipe/preparation/${recipe}?${query}`, {
      cache: 'no-store', signal: AbortSignal.timeout(20000),
    });
    const body = await response.text();
    let payload: unknown;
    try { payload = JSON.parse(body); }
    catch {
      return json({ error: response.status === 404
        ? '재료 계산 API가 실행되지 않았어요. 교체한 뒤 백엔드 서버를 재시작해 주세요.'
        : '백엔드 응답을 확인하지 못했어요. 서버 터미널의 오류를 확인해 주세요.' }, 502);
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw Error();
    const value = payload as Record<string, unknown>;
    if (!response.ok) return json({ error: typeof value.error === 'string' ? value.error : '재료 계산 실패' }, response.status);
    if (value.recipe_id !== recipe || !Array.isArray(value.rows) || value.data_kind !== 'SYNTHETIC') throw Error();
    return json(value);
  } catch { return json({ error: '백엔드 서버(3001)에 연결하지 못했어요. 서버 실행 상태를 확인해 주세요.' }, 502); }
}
