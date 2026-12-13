"use client";

import { useEffect, useMemo, useState } from "react";
import type { Recipe } from "../lib/recipes";
import { imgSrc } from "../lib/img";
import CuisineIcon, { cuisines } from "./CuisineIcon";
import DbRecipeNotebook, { type DbNotebookRecipe } from "./DbRecipeNotebook";
import MenuCarousel from "./MenuCarousel";
import "./recipe-refresh.css";
import { seasonalHeading, seasonalIntroduction, seasonalMenuNote } from "./seasonal-menu-copy";
import "./seasonal-menu-copy.css";

type Props = {
  recipes: Recipe[];
  onOpen: (recipe: Recipe) => void;
  onCategory: (category: string) => void;
};

type HomeRecipe = DbNotebookRecipe & { cuisine?: string | null };
type SeasonalRecipe = HomeRecipe & { seasonal_ingredients: string };
type SeasonalResponse = { month: number; recipes: SeasonalRecipe[] };
type Status = "loading" | "ready" | "error";

const recipeApi = "/api/mobile-backend/api/recipe";

function getKoreanWeek() {
  const koreanDay = Math.floor((Date.now() + 9 * 3_600_000) / 86_400_000);
  return Math.floor((koreanDay + 3) / 7);
}

function recipeImage(value: string | null | undefined) {
  if (typeof value !== "string") return "/recipe-placeholder.png";
  if (value === "/recipe-placeholder.png") return value;
  if (/^https?:\/\//i.test(value)) return value;
  return /^\/(?!\/)/.test(value) ? imgSrc(value) : "/recipe-placeholder.png";
}
function toCarouselItem<T extends HomeRecipe>(recipe: T) {
  return {
    id: recipe.recipe_id,
    name: recipe.recipe_name,
    time: recipe.total_time_min,
    category: recipe.cuisine,
    image: recipeImage(recipe.image_url),
    recipe,
  };
}

export default function HomeShowcase({ onCategory }: Props) {
  const [recipes, setRecipes] = useState<HomeRecipe[]>([]);
  const [selected, setSelected] = useState<HomeRecipe | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [week, setWeek] = useState(getKoreanWeek);
  const [seasonal, setSeasonal] = useState<SeasonalResponse | null>(null);
  const [seasonalStatus, setSeasonalStatus] = useState<Status>("loading");

  useEffect(() => {
    const timer = window.setInterval(() => setWeek(getKoreanWeek()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadRecipes() {
      try {
        const response = await fetch(recipeApi, { signal: controller.signal });
        if (!response.ok) throw new Error("레시피 조회 실패");

        const rows: unknown = await response.json();
        if (!Array.isArray(rows)) throw new Error("레시피 응답 형식 오류");
        if (controller.signal.aborted) return;

        setRecipes(rows);
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }

    async function loadSeasonalRecipes() {
      try {
        const response = await fetch(`${recipeApi}/seasonal`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("제철 레시피 조회 실패");

        const result: SeasonalResponse | null = await response.json();
        if (
          !result ||
          !Number.isInteger(result.month) ||
          result.month < 1 ||
          result.month > 12 ||
          !Array.isArray(result.recipes)
        ) {
          throw new Error("제철 레시피 응답 형식 오류");
        }
        if (controller.signal.aborted) return;

        setSeasonal(result);
        setSeasonalStatus("ready");
      } catch {
        if (!controller.signal.aborted) setSeasonalStatus("error");
      }
    }

    void loadRecipes();
    void loadSeasonalRecipes();
    return () => controller.abort();
  }, []);

  const weekly = useMemo(() => {
    if (!recipes.length) return [];

    const ordered = [...recipes].sort((a, b) =>
      String(a.recipe_id).localeCompare(String(b.recipe_id), "en", {
        numeric: true,
      }),
    );
    const count = Math.min(7, ordered.length);
    const step = ordered.length > count ? count : 1;
    const start = (week * step) % ordered.length;

    return Array.from({ length: count }, (_, index) =>
      toCarouselItem(ordered[(start + index) % ordered.length]),
    );
  }, [recipes, week]);

  const seasonalItems = useMemo(() => {
    if (!seasonal) return [];
    const weeklyIds = new Set(weekly.map((item) => String(item.id)));

    return seasonal.recipes
      .filter((recipe) => !weeklyIds.has(String(recipe.recipe_id)))
      .slice(0, 7)
      .map(toCarouselItem);
  }, [seasonal, weekly]);

  if (selected) {
    return (
      <DbRecipeNotebook
        key={selected.recipe_id}
        recipe={selected}
        onBack={() => setSelected(null)}
      />
    );
  }

  return (
    <div className="mp-home">
      <div className="app-home-greeting">
        <span>잘 챙겨 먹는 나의 일상</span>
        <h2>
          매일의 식탁을 채우는
          <br />
          나만의 밀프렙
        </h2>
      </div>

      <section className="app-cuisines" aria-label="종류별 밀프렙">
        <div className="app-cuisine-grid">
          {cuisines.map((kind) => (
            <button type="button" key={kind} onClick={() => onCategory(kind)}>
              <span className={`app-cuisine-icon cuisine-${kind}`}>
                <CuisineIcon kind={kind} />
              </span>
              <b>{kind}</b>
            </button>
          ))}
        </div>
      </section>

      <hr className="app-home-menu-divider" aria-hidden="true" />

      <MenuCarousel
        items={weekly}
        title="이번 주 추천 메뉴"
        eyebrow="THIS WEEK’S LITTLE FAVORITES"
        weekly
        onOpen={({ recipe }) => setSelected(recipe)}
        emptyMessage={
          status === "loading"
            ? "레시피를 불러오는 중이에요."
            : status === "error"
              ? "레시피를 불러오지 못했어요."
              : "등록된 레시피가 없어요."
        }
      />

      <div className="app-seasonal">
        <MenuCarousel
          items={seasonalItems}
          title={seasonal ? seasonalHeading(seasonal.month) : "이달의 제철 밀프렙"}
          eyebrow="IN SEASON"
          weekly
          onOpen={({ recipe }) => setSelected(recipe)}
          filters={seasonal && seasonalItems.length > 0 ? <p className="mp-seasonal-intro">{seasonalIntroduction(seasonal.month)}</p> : undefined}
          recipeNote={({ recipe }) => seasonalMenuNote(recipe)}
          emptyMessage={
            seasonalStatus === "loading"
              ? "제철 메뉴를 불러오는 중이에요."
              : seasonalStatus === "error"
                ? "제철 메뉴를 불러오지 못했어요."
                : "이달의 제철 메뉴를 준비 중이에요."
          }
        />
      </div>
    </div>
  );
}