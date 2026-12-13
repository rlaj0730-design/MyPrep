type SeasonalMenu = { recipe_name: string; seasonal_ingredients?: string | null };

export function seasonalHeading(month: number) {
  return Number.isInteger(month) && month >= 1 && month <= 12
    ? `${month}월의 제철을 담은 밀프렙`
    : "이달의 제철을 담은 밀프렙";
}

export function seasonalIntroduction(month: number) {
  if (month === 11) return "달큰한 무와 배추, 고소한 단호박으로 11월의 한 끼를 준비해요.";
  return "이달의 제철 재료를 담아, 매일의 한 끼를 준비해요.";
}

const menuNotes: Record<string, string> = {
  "단호박 배추 된장국": "배추의 달큰함에 단호박을 풀었어요",
  "소고기 무국": "가을 무를 넣어 따뜻하게 끓였어요",
  "단호박 제육볶음": "매콤한 제육에 단호박의 달큰함을 더해요",
  "단호박리조또": "단호박과 현미로 부드럽고 든든하게",
  "유자 삼치구이": "노릇한 삼치에 유자 향을 더해요",
  "잣소스 새송이볶음": "고소한 잣소스를 곁들인 전병 한입",
  "인삼 떡갈비": "향을 담아 구운 든든한 한 접시",
  "해물볶음밥": "해물과 채소로 채운 한 끼",
  "참치비빔밥롤": "참치와 채소를 한입에 담아요",
  "미니 함박스테이크": "작게 빚어 든든하게 즐겨요",
  "꽃게 바지락찌개": "찬 바람에 생각나는 따뜻한 국물",
  "알파벳 스프": "채소를 담아 따뜻하게 즐겨요",
  "매실장아찌와 과매기구이": "짭조름한 구이에 더한 새콤함",
};

export function seasonalMenuNote(recipe: SeasonalMenu) {
  const ingredients = typeof recipe.seasonal_ingredients === "string"
    ? [...new Set(recipe.seasonal_ingredients.split(/[·,]/).map(value => value.trim()).filter(Boolean))].slice(0, 2).join(" · ")
    : "";
  const note = menuNotes[recipe.recipe_name] || "이달의 재료로 차린 한 끼";
  return ingredients ? `${ingredients} — ${note}` : note;
}
