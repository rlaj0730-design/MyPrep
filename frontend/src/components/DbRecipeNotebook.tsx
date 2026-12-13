"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Maximize2,
  Minimize2,
  Video,
  X,
  ShoppingBasket,
} from "lucide-react";
import "./recipe-refresh.css";
import { getRecipeStepTitle } from "./recipe-step-titles";
import { getRecipeStepTip } from "./recipe-step-tips";
import { briefText, difficultyText, loadRecipeMetadata, type RecipeMetadata } from "./db-recipe-metadata";
import "./db-recipe-notebook.css";
import DbRecipePreparation, { amount, type PreparationSnapshot } from "./DbRecipePreparation";
import DbFavoriteButton from "./DbFavoriteButton";
import { DbRecentRecorder } from "./DbRecentRecipes";
import { imgSrc } from "../lib/img";


export type DbNotebookRecipe = {
  recipe_id: number | string;
  recipe_name: string;
  total_time_min: number | null;
  description?: string | null;
  brief?: string | null;
  difficulty?: number | string | null;
  image_url?: string | null;
  cuisine?: string | null;
};

type Props = {
  recipe: DbNotebookRecipe;
  onBack: () => void;
};

type Step = {
  step_no: number;
  instruction: string;
  tip?: string | null;
};

type Tab = "cooking" | "ingredients";
type StepStatus = "loading" | "ready" | "error";

function splitDescription(description: string) {
  const text = description.replace(/\\r\\n|\\n|\r\n/g, "\n").trim();
  const ingredientsHeading = /^[ \t]*\[재료\][ \t]*/m;
  const cookingHeading = /^[ \t]*\[조리법[^\]\r\n]*\]/m;
  const cookingMatch = cookingHeading.exec(text);

  if (cookingMatch) {
    return {
      ingredients: text
        .slice(0, cookingMatch.index)
        .replace(ingredientsHeading, "")
        .trim(),
      cooking: text.slice(cookingMatch.index).trim(),
    };
  }

  if (ingredientsHeading.test(text)) {
    return {
      ingredients: text.replace(ingredientsHeading, "").trim(),
      cooking: "",
    };
  }

  return { ingredients: "", cooking: text };
}

function isStep(value: unknown): value is Step {
  if (typeof value !== "object" || value === null) return false;
  const step = value as Partial<Step>;

  return (
    typeof step.step_no === "number" &&
    Number.isInteger(step.step_no) &&
    step.step_no > 0 &&
    typeof step.instruction === "string" &&
    step.instruction.trim().length > 0
  );
}

export default function DbRecipeNotebook({ recipe, onBack }: Props) {
  const [metadata, setMetadata] = useState<RecipeMetadata | null>(null);
  const [tab, setTab] = useState<Tab>("cooking");
  const [steps, setSteps] = useState<Step[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [turnDirection, setTurnDirection] = useState<"forward" | "back">("forward");
  const [status, setStatus] = useState<StepStatus>("loading");
  const [readerOpen, setReaderOpen] = useState(false);
  const [amountsOpen, setAmountsOpen] = useState(false);
  const [preparation, setPreparation] = useState<PreparationSnapshot | null>(null);
  const reader = useRef<HTMLDialogElement>(null);
  const readerScroll = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const panelId = `db-recipe-${recipe.recipe_id}`;

  const { cooking } = splitDescription(recipe.description ?? "");
  const currentStep = steps[stepIndex];
  const currentTip = currentStep ? getRecipeStepTip(recipe.recipe_id, currentStep.step_no, currentStep.instruction, currentStep.tip) : "";
  // 소개는 팀원이 입력한 recipe.brief만 사용하고 조리 원문과 구분한다.
  const sameRecipeMetadata = metadata && String(metadata.recipe_id) === String(recipe.recipe_id) ? metadata : null;
  const summary = briefText(sameRecipeMetadata ? sameRecipeMetadata.brief : recipe.brief);
  const difficulty = difficultyText(sameRecipeMetadata ? sameRecipeMetadata.difficulty : recipe.difficulty);
  const rawImage = recipe.image_url;
  const validImage =
    !!rawImage && (/^https?:\/\//i.test(rawImage) || /^\/(?!\/)/.test(rawImage));
  const imageUrl = validImage ? imgSrc(rawImage) : "/recipe-placeholder.png";

  useEffect(() => {
    setMetadata(null);
    // 전체 레시피 목록에서 넘어온 값이 있으면 추가 요청 없이 바로 표시한다.
    if (recipe.brief !== undefined && recipe.difficulty !== undefined) return;
    const controller = new AbortController();
    void loadRecipeMetadata(recipe.recipe_id, controller.signal)
      .then(value => { if (!controller.signal.aborted) setMetadata(value); })
      .catch(() => {
        // 부가 소개 조회 실패가 조리법/재료량 화면을 막지 않도록 한다.
      });
    return () => controller.abort();
  }, [recipe.recipe_id, recipe.brief, recipe.difficulty]);

  useEffect(() => {
    const controller = new AbortController();
    const id = encodeURIComponent(String(recipe.recipe_id));

    setStatus("loading");
    setSteps([]);
    setStepIndex(0);

    async function loadSteps() {
      try {
        const response = await fetch(
          `/api/mobile-backend/api/recipe_step/${id}`,
          { signal: controller.signal },
        );

        if (!response.ok) throw new Error("조리 단계 조회 실패");

        const rows: unknown = await response.json();
        if (!Array.isArray(rows) || !rows.every(isStep)) {
          throw new Error("조리 단계 응답 형식 오류");
        }

        if (controller.signal.aborted) return;

        setSteps([...rows].sort((a, b) => a.step_no - b.step_no));
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }

    void loadSteps();
    return () => controller.abort();
  }, [recipe.recipe_id]);

  useEffect(() => {
    setTab("cooking");
    setAmountsOpen(false);
    setPreparation(null);
    setReaderOpen(false);
  }, [recipe.recipe_id]);

  useEffect(() => {
    if (!readerOpen || !reader.current) return;
    const dialog = reader.current;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [readerOpen]);

  useEffect(() => {
    if (readerOpen) readerScroll.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [readerOpen, stepIndex]);

  function pageTo(next: number) {
    if (next < 0 || next >= steps.length || next === stepIndex) return;
    setTurnDirection(next > stepIndex ? "forward" : "back");
    setStepIndex(next);
  }

  function renderBook(readerView = false) {
    return <div className="mp-book-area">
      <div className="mp-book" tabIndex={0} role="region" aria-label="조리법 책, 방향키 또는 스와이프로 넘기기"
        onKeyDown={event => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault(); pageTo(stepIndex + (event.key === "ArrowLeft" ? -1 : 1));
          }
        }}
        onTouchStart={event => { touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }}
        onTouchEnd={event => {
          const start = touch.current; touch.current = null;
          if (!start) return;
          const dx = event.changedTouches[0].clientX - start.x;
          const dy = event.changedTouches[0].clientY - start.y;
          if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) pageTo(stepIndex + (dx < 0 ? 1 : -1));
        }}>
        <div key={`${recipe.recipe_id}-${stepIndex}`} className={`mp-book-page mp-book-right turn-${turnDirection}`}>
          <div className="mp-book-running-head">
            <span>차근차근 따라 만들어요</span>
            <span>{steps.length ? `${String(stepIndex + 1).padStart(2,"0")} / ${String(steps.length).padStart(2,"0")}` : "—"}</span>
          </div>
          <div className="mp-book-step" aria-live="polite" aria-atomic="true">
            <div className="mp-step-toolbar">
              <span className="mp-step-number">{currentStep ? String(currentStep.step_no).padStart(2,"0") : "—"}</span>
              <div className="mp-book-tools">
                <button type="button" aria-expanded={amountsOpen} aria-controls={`${panelId}-amounts${readerView ? "-reader" : ""}`} onClick={() => setAmountsOpen(value => !value)}><ShoppingBasket size={15} /><span>재료량</span></button>
                <button type="button" aria-label={readerOpen ? "레시피 전체 화면 닫기" : "레시피 전체 화면으로 크게 보기"} onClick={() => setReaderOpen(value => !value)}>{readerOpen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}<span>{readerOpen ? "작게" : "크게"}</span></button>
              </div>
            </div>
            {amountsOpen && <div id={`${panelId}-amounts${readerView ? "-reader" : ""}`} className="mp-book-amounts" role="region" aria-label="조리 분량에 맞춘 재료량" aria-live="polite">
              <b>지금 {preparation?.meals ?? 3}끼 분량이에요</b>
              {preparation?.status === "ready" && preparation.data ? <>
                <div>{preparation.data.rows.map(row => <span key={row.line_no}>{row.ingredient_name}<strong>{row.needed_quantity !== null && preparation.data?.baseline_meals != null ? amount(row.needed_quantity, row.needed_unit) : "수량 확인 필요"}</strong></span>)}</div>
                {!preparation.data.rows.length && <p>등록된 재료 목록이 없어요.</p>}
                {preparation.data.baseline_source === "assumed_one_meal" && <p>원본 분량 미확인 · 재료량을 1끼 분량으로 가정해 계산했어요.</p>}
                <p>분량은 ‘재료 · 끼니 준비’에서 조절할 수 있어요.</p>
              </> : <p>{preparation?.status === "error" ? "재료량을 불러오지 못했어요. ‘재료 · 끼니 준비’에서 다시 불러와 주세요." : "재료량을 불러오는 중이에요."}</p>}
            </div>}
            {status === "loading" ? <p className="mp-step-paragraph">조리 단계를 불러오는 중이에요.</p>
              : currentStep ? <>
                <h3>{getRecipeStepTitle(recipe.recipe_id, currentStep.step_no, currentStep.instruction)}</h3>
                <p className="mp-step-paragraph" style={{ whiteSpace: "pre-wrap" }}>{currentStep.instruction.replace(/^\s*\d+\.[ \t]*/, "")}</p>
                <div className="mp-book-note"><span>이럴 땐 이렇게</span><p>{currentTip}</p></div>
              </> : <>
                {status === "error" && <p className="mp-step-paragraph" role="status">단계별 조리법을 불러오지 못했어요.</p>}
                {cooking && <h3>레시피 설명에 저장된 조리법</h3>}
                <p className="mp-step-paragraph" style={{ whiteSpace: "pre-wrap" }}>{cooking || "등록된 조리법이 없어요."}</p>
              </>}
          </div>
        </div>
      {steps.length > 1 && <div className="mp-page-controls">
        <button type="button" aria-label="이전 조리 단계" disabled={stepIndex === 0} onClick={() => pageTo(stepIndex - 1)}><ChevronLeft size={20} /><span>이전 장</span></button>
        <div className="mp-page-dots" role="group" aria-label="조리 단계 선택">
          {steps.map((step, index) => <button type="button" key={step.step_no} aria-label={`${step.step_no}단계로 이동`} aria-pressed={stepIndex === index} onClick={() => pageTo(index)}>{String(index + 1).padStart(2,"0")}</button>)}
        </div>
        <button type="button" aria-label="다음 조리 단계" disabled={stepIndex >= steps.length - 1} onClick={() => pageTo(stepIndex + 1)}><span>다음 단계 보기</span><ChevronRight size={20} /></button>
      </div>}
      </div>
      {steps.length > 1 && <small className="mp-book-swipe-hint">한 페이지씩, 옆으로 가볍게 넘겨 보세요.</small>}
    </div>;
  }

  return (
    <article className="mp-recipe-detail db-recipe-notebook">
      <DbRecentRecorder recipeId={recipe.recipe_id} />
      <div className="site-header db-notebook-bar">
        <div className="header-inner"><div className="app-screen-title">
          <button type="button" onClick={onBack} aria-label="이전 화면으로 돌아가기"><ArrowLeft size={20} aria-hidden="true" /></button>
          <b>나의 레시피북</b>
        </div></div>
      </div>
      <header className="mp-recipe-intro">
        <img src={imageUrl} alt={imageUrl === "/recipe-placeholder.png" ? "레시피 이미지 준비 중" : recipe.recipe_name}
          className={imageUrl === "/recipe-placeholder.png" ? "is-placeholder" : ""}
          onError={event => {
            const img = event.currentTarget;
            if (img.getAttribute("src") !== "/recipe-placeholder.png") {
              img.src = "/recipe-placeholder.png"; img.classList.add("is-placeholder"); img.alt = "레시피 이미지 준비 중";
            }
          }} />
        <div className="db-notebook-intro-copy">
          <h1>{recipe.recipe_name}</h1>
          <p className="db-notebook-summary" aria-hidden={!summary || undefined}>{summary}</p>
          <div className="mp-recipe-meta">
            <div className="db-notebook-facts">
              {recipe.total_time_min != null && <span><Clock size={14} aria-hidden="true" />{recipe.total_time_min}분</span>}
              {difficulty && <span>난이도 {difficulty}</span>}
            </div>
            <div className="db-notebook-favorite"><DbFavoriteButton key={recipe.recipe_id} recipeId={recipe.recipe_id} /></div>
          </div>
        </div>
      </header>
      <div className="mp-detail-switch" role="tablist" aria-label="레시피 보기 방식">
        <span className={`mp-switch-thumb${tab === "ingredients" ? " at-right" : ""}`} aria-hidden="true" />
        {[{ id: "cooking" as const, title: "레시피", icon: BookOpen }, { id: "ingredients" as const, title: "재료 · 끼니 준비", icon: ShoppingBasket }].map((item, index) => <button
          type="button" key={item.id} ref={element => { tabRefs.current[index] = element; }} role="tab"
          id={`${panelId}-tab-${item.id}`} aria-selected={tab === item.id} aria-controls={`${panelId}-panel-${item.id}`}
          tabIndex={tab === item.id ? 0 : -1} onClick={() => setTab(item.id)}
          onKeyDown={event => {
            if (["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) {
              event.preventDefault(); const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
              setTab(next === 0 ? "cooking" : "ingredients"); tabRefs.current[next]?.focus();
            }
          }}><item.icon size={18} />{item.title}<small>{index === 0 ? "COOK ALONG" : "PREPARE"}</small></button>)}
      </div>
      <section id={`${panelId}-panel-cooking`} role="tabpanel" aria-labelledby={`${panelId}-tab-cooking`} hidden={tab !== "cooking"} className="mp-cook-room">
        <div className="mp-cook-room-heading"><div><span className="eyebrow">OPEN YOUR RECIPE BOOK</span><h2>한 장씩, 맛있게.</h2></div><span className="db-notebook-tools-space" aria-hidden="true" /></div>
        <div className="mp-cook-workspace without-video">{renderBook()}</div>
      
      </section>
      <section id={`${panelId}-panel-ingredients`} role="tabpanel" aria-labelledby={`${panelId}-tab-ingredients`} hidden={tab !== "ingredients"}>
        <DbRecipePreparation key={String(recipe.recipe_id)} recipeId={recipe.recipe_id} onSnapshot={setPreparation} />
      </section>
      <dialog ref={reader} className="mp-reader-dialog" aria-labelledby={`${panelId}-reader-title`} onCancel={() => setReaderOpen(false)} onClose={() => setReaderOpen(false)}>
        <header className="mp-reader-header"><div><span>나만의 커다란 레시피북</span><h2 id={`${panelId}-reader-title`}>{recipe.recipe_name}</h2></div>
          <button type="button" autoFocus aria-label="레시피 전체 화면 닫기" onClick={() => setReaderOpen(false)}><X size={23} /></button></header>
        {readerOpen && <div className="mp-reader-scroll" ref={readerScroll}><div className="mp-reader-inner">{renderBook(true)}</div></div>}
      </dialog>
    </article>
  );
}

