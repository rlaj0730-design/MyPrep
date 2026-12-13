// 검토한 11월 특집 목록. 부재료 개수 점수와 구분하여 관리한다.
// ID와 음식명이 모두 맞는 실제 DB 행만 사용한다. 원본 레시피/DB는 변경하지 않는다.
const NOVEMBER_FEATURED = Object.freeze([
  { recipe_id: 132, recipe_name: '단호박 배추 된장국', ingredients: '배추 · 단호박' },
  { recipe_id: 257, recipe_name: '소고기 무국', ingredients: '무' },
  { recipe_id: 86, recipe_name: '단호박 제육볶음', ingredients: '단호박' },
  { recipe_id: 224, recipe_name: '단호박리조또', ingredients: '단호박' },
  { recipe_id: 30, recipe_name: '유자 삼치구이', ingredients: '삼치 · 유자' },
  { recipe_id: 176, recipe_name: '잣소스 새송이볶음', ingredients: '잣' },
  { recipe_id: 364, recipe_name: '매실장아찌와 과매기구이', ingredients: '과메기' },
].map(Object.freeze));
const key = value => String(value || '').normalize('NFC').replace(/\s+/g, '');
function matches(row, entry) {
  return Number(row.recipe_id) === entry.recipe_id && key(row.recipe_name) === key(entry.recipe_name);
}
function withNovemberImage(row) {
  const entry = NOVEMBER_FEATURED.find(entry => matches(row, entry));
  return entry ? { ...row, image_url: `/images/recipes/${entry.recipe_id}.png` } : row;
}
function selectNovemberRecipes(rows) {
  return NOVEMBER_FEATURED.flatMap(entry => {
    const row = rows.find(row => matches(row, entry));
    return row ? [{ ...withNovemberImage(row), seasonal_ingredients: entry.ingredients }] : [];
  });
}
module.exports = { NOVEMBER_FEATURED, withNovemberImage, selectNovemberRecipes };
