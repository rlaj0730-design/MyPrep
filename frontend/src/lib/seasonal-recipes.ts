import type { Recipe } from "./recipes";
export function seoulMonth(date = new Date()) {
  return Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Seoul",
      month: "numeric",
    }).format(date),
  );
}
export function seasonalIngredients(recipe: Recipe, month: number) {
  return recipe.ingredients.filter((ingredient) =>
    ingredient.season.includes(month),
  );
}
export function seasonalOptions(recipes: Recipe[], month: number) {
  return [
    ...new Map(
      recipes
        .filter((r) => r.suitable && r.review === "검토완료")
        .flatMap((r) => seasonalIngredients(r, month))
        .map((i) => [i.id, { id: i.id, name: i.name }]),
    ).values(),
  ];
}
export function seasonalRecipes(
  recipes: Recipe[],
  month: number,
  ingredientId: number | null = null,
) {
  return recipes
    .filter(
      (r) =>
        r.suitable &&
        r.review === "검토완료" &&
        seasonalIngredients(r, month).some(
          (i) => ingredientId === null || i.id === ingredientId,
        ),
    )
    .sort(
      (a, b) =>
        seasonalIngredients(b, month).length -
          seasonalIngredients(a, month).length ||
        a.time - b.time ||
        a.id - b.id,
    );
}
