import type { Recipe } from "./recipes";
const aliases: Record<string, string> = {
  닭고기: "닭가슴살",
  치킨: "닭가슴살",
  양송이: "버섯",
  양송이버섯: "버섯",
  표고버섯: "버섯",
  흰쌀: "쌀",
  밥: "쌀",
  크림: "생크림",
  쇠고기: "소고기",
};
export function ingredientKey(name: string) {
  const key = name.trim().replace(/\s+/g, "");
  return aliases[key] || key;
}
export function photoRecommendations(pool: Recipe[], names: string[]) {
  const keys = new Set(names.map(ingredientKey).filter(Boolean));
  if (!keys.size) return [];
  return pool
    .filter((r) => r.suitable && r.review === "검토완료")
    .map((recipe) => {
      const matches = recipe.ingredients
        .filter((i) => keys.has(ingredientKey(i.name)))
        .map((i) => i.name);
      const missing = recipe.ingredients
        .filter((i) => !keys.has(ingredientKey(i.name)))
        .map((i) => i.name);
      return { recipe, matches, missing };
    })
    .filter((r) => r.matches.length > 0)
    .sort(
      (a, b) =>
        b.matches.length - a.matches.length ||
        a.missing.length - b.missing.length ||
        a.recipe.time - b.recipe.time ||
        a.recipe.id - b.recipe.id,
    );
}
