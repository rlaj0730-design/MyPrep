"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Clock } from "lucide-react";
import DbRecipeNotebook, { type DbNotebookRecipe } from "./DbRecipeNotebook";

type Props = {
  onBack: () => void;
};

export default function DbFavoritesPanel({ onBack }: Props) {
  const [recipes, setRecipes] = useState<DbNotebookRecipe[]>([]);
  const [selected, setSelected] = useState<DbNotebookRecipe | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "login">(
    "loading",
  );
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");

    async function loadFavorites() {
      try {
        const response = await fetch("/api/mysql-favorites", {
          cache: "no-store",
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (response.status === 401) {
          setRecipes([]);
          setStatus("login");
          return;
        }

        const rows: unknown = await response.json();
        if (!response.ok || !Array.isArray(rows)) {
          throw new Error("찜 조회 실패");
        }
        if (controller.signal.aborted) return;

        setRecipes(rows);
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }

    const reload = () => setRefresh((value) => value + 1);
    window.addEventListener("myprep-favorites-changed", reload);
    void loadFavorites();

    return () => {
      controller.abort();
      window.removeEventListener("myprep-favorites-changed", reload);
    };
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
      <h2>찜한 레시피</h2>

      {status === "loading" && <p role="status">찜 목록을 불러오는 중이에요.</p>}

      {status === "login" && (
        <a href="/?account=login#favorites">로그인하고 찜 목록 보기</a>
      )}

      {status === "error" && (
        <div role="alert">
          <p>찜 목록을 불러오지 못했어요.</p>
          <button type="button" onClick={() => setRefresh((value) => value + 1)}>
            다시 불러오기
          </button>
        </div>
      )}

      {status === "ready" && recipes.length === 0 && (
        <p>찜한 레시피가 없어요.</p>
      )}

      {status === "ready" && recipes.length > 0 && (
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
                  <Clock size={13} aria-hidden="true" /> {recipe.total_time_min}분
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}