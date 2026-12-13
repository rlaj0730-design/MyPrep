import type { Recipe } from "./recipes";
export function normalizeMenuQuery(value: string) {
  return value.trim().replace(/\s+/g, " ").slice(0, 60);
}
export function addRecentSearch(history: string[], value: string) {
  const query = normalizeMenuQuery(value);
  return query
    ? [
        query,
        ...history.filter(
          (item) => item.toLocaleLowerCase() !== query.toLocaleLowerCase(),
        ),
      ].slice(0, 10)
    : history;
}
export function searchMenus(recipes: Recipe[], value: string) {
  const query = normalizeMenuQuery(value)
    .toLocaleLowerCase()
    .replace(/\s+/g, "");
  if (!query) return [];
  return recipes.filter(
    (r) =>
      r.suitable &&
      r.review === "검토완료" &&
      [r.name, r.category, ...r.ingredients.map((i) => i.name)].some((text) =>
        text.toLocaleLowerCase().replace(/\s+/g, "").includes(query),
      ),
  );
}
