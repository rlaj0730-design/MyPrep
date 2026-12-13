import { level } from "../lib/recipes";

export type RecipeMetadata = {
  recipe_id: number | string;
  brief?: string | null;
  difficulty?: number | string | null;
};

export function briefText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function difficultyText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string" && !value.trim()) return "";
  if (typeof value !== "number" && typeof value !== "string") return "";
  const text = String(value).trim();
  const number = Number(text);
  // 기존 앱 lib/recipes.ts의 난이도 표시 기준을 재사용한다.
  if (Number.isInteger(number) && number >= 1 && number <= 3) return level(number);
  // 확인되지 않은 숫자 코드는 쉬움/보통/어려움으로 임의 변환하지 않는다.
  if (typeof value === "number" && !Number.isFinite(value)) return "";
  return text.replace(/^난이도\s*[:：]?\s*/, "").trim();
}

export function selectRecipeMetadata(rows: unknown, recipeId: number | string): RecipeMetadata {
  if (!Array.isArray(rows)) throw new Error("레시피 소개 응답 형식 오류");
  const row = rows.find(value => value && typeof value === "object" &&
    String(value.recipe_id) === String(recipeId));
  if (!row) throw new Error("레시피 소개를 찾지 못했어요.");
  return {
    recipe_id: row.recipe_id,
    brief: typeof row.brief === "string" ? row.brief : null,
    difficulty: typeof row.difficulty === "number" || typeof row.difficulty === "string" ? row.difficulty : null,
  };
}

export async function loadRecipeMetadata(recipeId: number | string, signal: AbortSignal): Promise<RecipeMetadata> {
  // 공개 목록 API에 포함된 brief/difficulty만 선택해 사용한다.
  // 부분 응답을 쓰는 제철/푸드렌즈에서도 서버 라우트를 덮어쓰지 않고 보완한다.
  const response = await fetch("/api/mobile-backend/api/recipe", { signal, cache: "no-store" });
  if (!response.ok) throw new Error(`레시피 소개 조회 실패: HTTP ${response.status}`);
  return selectRecipeMetadata(await response.json(), recipeId);
}

