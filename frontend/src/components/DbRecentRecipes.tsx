"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Clock } from "lucide-react";
import DbRecipeNotebook, { type DbNotebookRecipe } from "./DbRecipeNotebook";

const historyKey = "myprep-mysql-recent-v1";
const historyEvent = "myprep-mysql-recent-changed";

function readIds(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(historyKey) || "[]");

    if (!Array.isArray(stored)) return [];

    return [...new Set(
      stored.filter(
        (id): id is string =>
          typeof id === "string" && /^[1-9]\d{0,18}$/.test(id),
      ),
    )].slice(0, 20);
  } catch {
    return [];
  }
}

export function DbRecentRecorder({
  recipeId,
}: {
  recipeId: number | string;
}) {
  useEffect(() => {
    const id = String(recipeId);
    const next = [id, ...readIds().filter((value) => value !== id)].slice(0, 20);

    try {
      localStorage.setItem(historyKey, JSON.stringify(next));
      window.dispatchEvent(new Event(historyEvent));
    } catch {
      // 브라우저에서 저장을 허용하지 않으면 기록하지 않아요.
    }
  }, [recipeId]);

  return null;
}

export function DbRecentCount() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const sync = () => setCount(readIds().length);

    sync();
    window.addEventListener(historyEvent, sync);
    window.addEventListener("storage", sync);

    return () => {
      window.removeEventListener(historyEvent, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return <span>{count}</span>;
}

export default function DbRecentRecipes({
  onBack,
}: {
  onBack: () => void;
}) {
  const [recipes, setRecipes] = useState<DbNotebookRecipe[]>([]);
  const [selected, setSelected] = useState<DbNotebookRecipe | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");

    async function loadRecipes() {
      const ids = readIds();

      if (ids.length === 0) {
        setRecipes([]);
        setStatus("ready");
        return;
      }

      try {
        const response = await fetch("/api/mobile-backend/api/recipe", {
          signal: controller.signal,
        });

        const rows: unknown = await response.json();
        if (!response.ok || !Array.isArray(rows)) {
          throw new Error("최근 레시피 조회 실패");
        }
        if (controller.signal.aborted) return;

        const byId = new Map<string, DbNotebookRecipe>(
          rows.map((recipe: DbNotebookRecipe) => [
            String(recipe.recipe_id),
            recipe,
          ]),
        );

        const found = ids
          .map((id) => byId.get(id))
          .filter((recipe): recipe is DbNotebookRecipe => recipe !== undefined);

        setRecipes(found);
        setStatus("ready");

        try {
          localStorage.setItem(
            historyKey,
            JSON.stringify(found.map((recipe) => String(recipe.recipe_id))),
          );
          window.dispatchEvent(new Event(historyEvent));
        } catch {
          // 목록은 저장 가능 여부와 관계없이 표시해요.
        }
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }

    void loadRecipes();
    return () => controller.abort();
  }, [refresh]);

  if (selected) {
    return (
      <DbRecipeNotebook
        key={selected.recipe_id}
        recipe={selected}
        onBack={() => {
          setSelected(null);
          setRefresh((value) => value + 1);
        }}
      />
    );
  }

  return (
    <section className="my-detail db-favorites">
      <button type="button" onClick={onBack}>
        <ArrowLeft size={18} aria-hidden="true" /> 마이프렙
      </button>
      <h2>최근 본 레시피</h2>

      {status === "loading" && <p role="status">최근 기록을 불러오는 중이에요.</p>}

      {status === "error" && (
        <div role="alert">
          <p>레시피를 불러오지 못했어요.</p>
          <button type="button" onClick={() => setRefresh((value) => value + 1)}>
            다시 불러오기
          </button>
        </div>
      )}

      {status === "ready" && recipes.length === 0 && (
        <p>아직 최근 본 레시피가 없어요.</p>
      )}

      {status === "ready" && (
        <div className="my-menu-grid">
          {recipes.map((recipe) => (
            <button
              type="button"
              key={recipe.recipe_id}
              onClick={() => setSelected(recipe)}
            >
              <img
                src="/recipe-placeholder.png"
                alt=""
                loading="lazy"
                style={{ objectFit: "contain" }}
              />
              <h3>{recipe.recipe_name}</h3>
              {recipe.total_time_min != null && (
                <span>
                  <Clock size={13} aria-hidden="true" />
                  {recipe.total_time_min}분
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
