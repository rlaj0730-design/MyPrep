import { type Recipe, type Ingredient } from "./recipes";
export const cuisines = ["한식", "양식"] as const;
export type PantryChoice = { name: string; quantity: number };
const normalized = (v: string) => v.replace(/\s/g, "").toLowerCase();
export function pantryMatches(ingredient: string, pantry: string) {
  const a = normalized(ingredient),
    b = normalized(pantry);
  return a === b || (a.length >= 2 && b.includes(a));
}
export function ingredientChoices(pool: Recipe[], category: string) {
  const map = new Map<number, Ingredient>();
  for (const r of pool.filter(
    (r) => category === "전체" || r.category === category,
  ))
    for (const i of r.ingredients) map.set(i.id, i);
  return [...map.values()];
}
export function recommend(
  pool: Recipe[],
  category: string,
  selected: number[],
) {
  const ids = [...new Set(selected)];
  return pool
    .filter((r) => category === "전체" || r.category === category)
    .map((r) => ({
      recipe: r,
      matches: r.ingredients
        .filter((i) => ids.includes(i.id))
        .map((i) => i.name),
    }))
    .filter((x) => !ids.length || x.matches.length > 0)
    .sort(
      (a, b) =>
        b.matches.length - a.matches.length ||
        a.recipe.time - b.recipe.time ||
        a.recipe.id - b.recipe.id,
    );
}
