import type { Recipe } from "./recipes";
export type TasteAnswers = { flavor: string; texture: string; time: string };
export const defaultTasteAnswers: TasteAnswers = {
  flavor: "any",
  texture: "any",
  time: "any",
};
export const tasteQuestions = [
  {
    key: "flavor" as const,
    title: "오늘은 어떤 맛이 당기세요?",
    description: "지금 먹고 싶은 맛 하나만 골라주세요.",
    options: [
      {
        id: "mild",
        label: "담백하고 깔끔하게",
        detail: "부담 없이 먹기 좋은 맛",
      },
      { id: "spicy", label: "매콤하게", detail: "입맛 당기는 매운 양념" },
      {
        id: "creamy",
        label: "고소하고 부드럽게",
        detail: "크림이나 페스토의 고소함",
      },
      {
        id: "savory",
        label: "짭짤한 감칠맛",
        detail: "간장 양념이나 진한 소스",
      },
      {
        id: "any",
        label: "아무거나 좋아요",
        detail: "여러 맛을 골고루 볼래요",
      },
    ],
  },
  {
    key: "texture" as const,
    title: "어떤 식감이면 좋을까요?",
    description: "먹는 느낌까지 맞으면 한 끼가 더 맛있죠.",
    options: [
      {
        id: "soft",
        label: "촉촉하고 부드럽게",
        detail: "국물·소스와 함께 부드럽게",
      },
      { id: "chewy", label: "씹는 맛 있게", detail: "고기나 면을 씹는 즐거움" },
      {
        id: "fluffy",
        label: "고슬고슬한 밥",
        detail: "밥알이 살아 있는 한 끼",
      },
      { id: "any", label: "식감은 상관없어요", detail: "어느 쪽이든 괜찮아요" },
    ],
  },
  {
    key: "time" as const,
    title: "요리할 시간은 얼마나 있나요?",
    description: "오늘 내 여유에 맞춰 골라봐요.",
    options: [
      {
        id: "quick",
        label: "20분 안에 간단히",
        detail: "후딱 만들어두고 싶어요",
      },
      {
        id: "normal",
        label: "30분 안팎이면 좋아요",
        detail: "조금 손이 가도 괜찮아요",
      },
      { id: "any", label: "시간은 넉넉해요", detail: "천천히 맛있게 만들래요" },
    ],
  },
];
const profiles: Record<number, { flavor: string; texture: string }> = {
  1: { flavor: "savory", texture: "soft" },
  2: { flavor: "savory", texture: "fluffy" },
  3: { flavor: "savory", texture: "chewy" },
  4: { flavor: "mild", texture: "soft" },
  5: { flavor: "mild", texture: "fluffy" },
  7: { flavor: "savory", texture: "soft" },
  8: { flavor: "savory", texture: "soft" },
  9: { flavor: "savory", texture: "soft" },
  10: { flavor: "savory", texture: "chewy" },
  11: { flavor: "spicy", texture: "chewy" },
  12: { flavor: "spicy", texture: "fluffy" },
  13: { flavor: "savory", texture: "soft" },
  14: { flavor: "savory", texture: "chewy" },
  15: { flavor: "spicy", texture: "soft" },
  16: { flavor: "savory", texture: "soft" },
  17: { flavor: "mild", texture: "soft" },
  18: { flavor: "creamy", texture: "chewy" },
  19: { flavor: "creamy", texture: "chewy" },
  20: { flavor: "creamy", texture: "soft" },
  21: { flavor: "savory", texture: "soft" },
  22: { flavor: "mild", texture: "fluffy" },
  23: { flavor: "mild", texture: "chewy" },
  24: { flavor: "creamy", texture: "soft" },
  25: { flavor: "savory", texture: "soft" },
};
const flavorLabels: Record<string, string> = {
  mild: "담백한 맛",
  spicy: "매콤한 맛",
  creamy: "고소한 맛",
  savory: "감칠맛",
};
const textureLabels: Record<string, string> = {
  soft: "촉촉하고 부드러움",
  chewy: "씹는 맛",
  fluffy: "고슬고슬한 밥",
};
export function recommendByTaste(pool: Recipe[], answers: TasteAnswers) {
  const ranked = pool
    .filter(
      (r) =>
        r.suitable &&
        r.review === "검토완료" &&
        (answers.time === "quick"
          ? r.time <= 20
          : answers.time === "normal"
            ? r.time <= 35
            : true),
    )
    .map((recipe) => {
      const p = profiles[recipe.id];
      let score = 0;
      const reasons: string[] = [];
      if (p && answers.flavor !== "any" && p.flavor === answers.flavor) {
        score += 6;
        reasons.push(flavorLabels[p.flavor]);
      }
      if (p && answers.texture !== "any" && p.texture === answers.texture) {
        score += 3;
        reasons.push(textureLabels[p.texture]);
      }
      if (
        (answers.time === "quick" && recipe.time <= 20) ||
        (answers.time === "normal" && recipe.time <= 35)
      ) {
        score += 2;
        reasons.push(recipe.time + "분 조리");
      }
      return {
        recipe,
        score,
        reasons: reasons.length
          ? reasons
          : [...(p ? [flavorLabels[p.flavor], textureLabels[p.texture]] : [])],
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.recipe.time - b.recipe.time ||
        a.recipe.id - b.recipe.id,
    );
  const max = ranked[0]?.score || 0;
  return (max ? ranked.filter((r) => r.score > 0) : ranked).slice(0, 8);
}
