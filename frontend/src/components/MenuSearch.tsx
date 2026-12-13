"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Clock, Search, X } from "lucide-react";
import type { Recipe } from "../lib/recipes";
import { addRecentSearch, normalizeMenuQuery } from "../lib/menu-search";
import DbRecipeNotebook, { type DbNotebookRecipe } from "./DbRecipeNotebook";
import "./menu-search.css";

const historyKey = "myprep-menu-searches-v1";
const suggestions = [
  "닭가슴살", "볶음밥", "두부", "불고기", "파스타",
  "카레", "브로콜리", "잡채", "연어", "스튜",
];

type Props = {
  recipes: Recipe[];
  initialQuery?: string;
  onBack: () => void;
  onOpen: (recipe: Recipe) => void;
};

export default function MenuSearch({ initialQuery = "", onBack }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [submitted, setSubmitted] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [dbRecipes, setDbRecipes] = useState<DbNotebookRecipe[]>([]);
  const [selectedRecipe, setSelectedRecipe] = useState<DbNotebookRecipe | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(historyKey) || "[]");
      if (Array.isArray(stored)) {
        setRecent(
          stored
            .filter((term): term is string => typeof term === "string")
            .map(normalizeMenuQuery)
            .filter(Boolean)
            .slice(0, 10),
        );
      }
    } catch {
      // 저장된 검색 기록을 읽지 못하면 빈 목록으로 시작해요.
    }
    input.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadRecipes() {
      try {
        const response = await fetch("/api/mobile-backend/api/recipe", {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`레시피 조회 실패 (${response.status})`);
        }

        const rows: unknown = await response.json();
        if (!Array.isArray(rows)) {
          throw new Error("레시피 목록 형식이 올바르지 않아요.");
        }

        if (controller.signal.aborted) return;
        setDbRecipes(rows);
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }

    void loadRecipes();
    return () => controller.abort();
  }, []);

  function save(values: string[]) {
    setRecent(values);
    try {
      localStorage.setItem(historyKey, JSON.stringify(values));
    } catch {
      // 저장할 수 없는 환경에서는 현재 화면에만 기록을 유지해요.
    }
  }

  function submit(value: string) {
    const term = normalizeMenuQuery(value);
    setSubmitted(term);
    if (!term) return;

    setQuery(term);
    save(addRecentSearch(recent, term));
    input.current?.blur();
  }

  if (selectedRecipe) {
    return (
      <DbRecipeNotebook
        key={selectedRecipe.recipe_id}
        recipe={selectedRecipe}
        onBack={() => setSelectedRecipe(null)}
      />
    );
  }

  const searchTerm = submitted.toLowerCase();
  const matches = submitted
    ? dbRecipes.filter((recipe) =>
        normalizeMenuQuery(recipe.recipe_name).toLowerCase().includes(searchTerm),
      )
    : [];

  return (
    <section className="ms-page" aria-label="밀프렙 검색">
      <div className="ms-search-bar">
        <button type="button" className="ms-back" onClick={onBack} aria-label="검색 닫기">
          <ArrowLeft size={21} />
        </button>

        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            submit(query);
          }}
        >
          <input
            ref={input}
            aria-label="밀프렙 검색어"
            placeholder="레시피 이름을 검색해 주세요"
            value={query}
            maxLength={60}
            onChange={(event) => {
              setQuery(event.target.value);
              setSubmitted("");
            }}
          />
          {query && (
            <button
              type="button"
              className="ms-clear"
              aria-label="검색어 지우기"
              onClick={() => {
                setQuery("");
                setSubmitted("");
                input.current?.focus();
              }}
            >
              <X size={14} />
            </button>
          )}
          <button type="submit" className="ms-submit" aria-label="메뉴 검색">
            <Search size={19} />
          </button>
        </form>
      </div>

      {!submitted ? (
        <>
          <div className="ms-section-title">
            <h2>최근 검색어</h2>
            {recent.length > 0 && (
              <button type="button" onClick={() => save([])}>모두 지우기</button>
            )}
          </div>

          {recent.length > 0 ? (
            <div className="ms-recent">
              {recent.map((term) => (
                <div className="ms-chip" key={term}>
                  <button type="button" onClick={() => submit(term)}>{term}</button>
                  <button
                    type="button"
                    aria-label={`${term} 최근 검색어 삭제`}
                    onClick={() => save(recent.filter((item) => item !== term))}
                  >
                    <X size={11} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="ms-no-history">최근 검색어가 없어요.</p>
          )}

          <div className="ms-section-title ms-suggest-title">
            <h2>추천 검색어</h2>
          </div>
          <ol className="ms-keywords">
            {suggestions.map((term, index) => (
              <li key={term}>
                <button type="button" onClick={() => submit(term)}>
                  <b>{index + 1}</b>
                  <span>{term}</span>
                  <ArrowUpRight size={12} />
                </button>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <div className="ms-results-title">
            <h2>‘{submitted}’ 검색 결과</h2>
            {status === "ready" && <span>{matches.length}개</span>}
          </div>

          {status === "loading" && <p role="status">레시피를 불러오는 중이에요.</p>}
          {status === "error" && <p role="alert">레시피를 불러오지 못했어요.</p>}

          {status === "ready" && matches.length > 0 && (
            <div className="ms-results">
              {matches.map((recipe) => (
                <button
                  type="button"
                  key={recipe.recipe_id}
                  onClick={() => setSelectedRecipe(recipe)}
                >
                  <img
                    src="/recipe-placeholder.png"
                    alt=""
                    loading="lazy"
                    style={{ objectFit: "contain" }}
                  />
                  {recipe.total_time_min != null && (
                    <span className="ms-menu-meta">
                      <Clock size={11} aria-hidden="true" />
                      {recipe.total_time_min}분
                    </span>
                  )}
                  <h3>{recipe.recipe_name}</h3>
                </button>
              ))}
            </div>
          )}

          {status === "ready" && matches.length === 0 && (
            <div className="ms-empty">
              <Search size={28} />
              <h3>검색한 메뉴가 없어요.</h3>
              <p>다른 레시피 이름으로 찾아보세요.</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
