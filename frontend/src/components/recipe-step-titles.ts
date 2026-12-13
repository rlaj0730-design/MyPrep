import saved from "../data/recipe-step-titles.json";

type TitleEntry = { instruction: string; title: string };
const entries: Record<string, TitleEntry> = saved.entries;

// 줄바꿈이나 선두 단계 번호만 달라진 경우도 같은 원문으로 비교한다.
export function normalizeStepInstruction(value: string): string {
  return value.normalize("NFC")
    .replace(/\\r\\n|\\n|\r\n/g, "\n")
    .replace(/^\s*\d+[.)．、][ \t]*/, "")
    .replace(/\s+/g, " ").trim();
}

// CSV에 없거나 본문이 바뀐 단계에는 이전 본문의 제목을 재사용하지 않는다.
// 새 재료나 과정을 추가하지 않고 본문에 있는 동작으로 기본 제목을 표시한다.
export function fallbackStepTitle(instruction: string): string {
  const text = normalizeStepInstruction(instruction);
  const rules: [RegExp, string][] = [
    [/빚|만두.*만들|완자.*만들/, "모양 빚기"],
    [/반죽/, "반죽 만들기"],
    [/돌돌.*말|감싸|말아|말아서/, "재료 말기"],
    [/튀겨|튀긴|튀기|튀겨서/, "재료 튀기기"],
    [/구워|굽는|굽기|굽고|구운/, "재료 굽기"],
    [/볶아|볶는|볶기|볶고|볶다가|볶는다/, "재료 볶기"],
    [/졸여|졸인|졸이|졸인다|조려|조린|조리기/, "재료 조리기"],
    [/찜|쪄|찌고|찐다/, "재료 찌기"],
    [/밥을 (?:해|지어|짓|한다)|밥을? 짓/, "밥 짓기"],
    [/데쳐|데친|데치/, "재료 데치기"],
    [/삶아|삶은|삶는|삶고|삶는다/, "재료 삶기"],
    [/끓여|끓인|끓이|끓인다/, "재료 끓이기"],
    [/소스.*만들|드레싱/, "소스 만들기"],
    [/양념장.*만들/, "양념장 만들기"],
    [/갈아|간다|갈은|갈아서|으깨|으깬/, "재료 곱게 만들기"],
    [/다져|다진다|다지고/, "재료 다지기"],
    [/채.*썰|채썰/, "재료 채 썰기"],
    [/썰|자른|잘라/, "재료 썰기"],
    [/불려|불린|불리/, "재료 불리기"],
    [/양념|밑간|재운|재워|마리네이드/, "재료 양념하기"],
    [/섞|버무/, "재료 고루 섞기"],
    [/담아|담는다|담고/, "그릇에 담기"],
    [/씻|헹|손질|다듬|물기/, "재료 손질하기"],
  ];
  return rules.find(([pattern]) => pattern.test(text))?.[1] || "조리 과정 살펴보기";
}

export function getRecipeStepTitle(recipeId: number | string, stepNo: number, instruction: string): string {
  const key = `${String(recipeId)}:${stepNo}`;
  const entry = Object.hasOwn(entries, key) ? entries[key] : undefined;
  return entry && normalizeStepInstruction(entry.instruction) === normalizeStepInstruction(instruction)
    ? entry.title : fallbackStepTitle(instruction);
}
