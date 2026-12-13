"use client";
import { useEffect, useState } from "react";
import { Minus, Plus } from "lucide-react";
import "./db-recipe-preparation.css";

type Row = {
  line_no: number; ingredient_id: string | null; ingredient_name: string; raw_text: string;
  owned: boolean; needed_quantity: string | null; needed_unit: string | null;
  usage_cost_krw: string | null; cost_reason: string | null;
  purchase_unit: null | { label: string; quantity: string; quantity_unit: string; assumption: boolean };
  purchase_count: string | null; purchase_note: string | null;
};
export type Preparation = {
  recipe_id: string; baseline_meals: number | null; baseline_source: string;
  price_date: string | null; data_kind: "SYNTHETIC"; total_lines: number; owned_lines: number;
  costed_lines: number; remaining_lines: number; remaining_costed_lines: number;
  unpriced_remaining_lines: number; known_total_krw: string | null;
  known_owned_krw: string | null; remaining_cost_krw: string | null; is_partial: boolean;
  rows: Row[];
};
function isPreparation(value: unknown): value is Preparation {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<Preparation>;
  return v.data_kind === "SYNTHETIC" && typeof v.recipe_id === "string" &&
    (v.baseline_meals === null || (Number.isInteger(v.baseline_meals) && Number(v.baseline_meals) > 0)) &&
    typeof v.total_lines === "number" && typeof v.unpriced_remaining_lines === "number" &&
    typeof v.is_partial === "boolean" &&
    [v.known_total_krw,v.known_owned_krw,v.remaining_cost_krw].every(n => n === null || (typeof n === "string" && /^\d+\.\d{2}$/.test(n))) &&
    Array.isArray(v.rows) && v.rows.every(row => row && Number.isInteger(row.line_no) &&
      typeof row.ingredient_name === "string" && typeof row.raw_text === "string" &&
      (row.needed_quantity === null || typeof row.needed_quantity === "string") &&
      (row.usage_cost_krw === null || typeof row.usage_cost_krw === "string") &&
      (!row.purchase_unit || (typeof row.purchase_unit.label === "string" &&
        typeof row.purchase_unit.quantity === "string" && typeof row.purchase_unit.quantity_unit === "string")));
}
// 화면 금액만 원 단위로 반올림하며 실제 계산 정밀도는 유지한다.
function money(value: string | null | undefined) {
  if (value == null) return "확인 필요";
  const [whole, cents = "00"] = value.split(".");
  const rounded = BigInt(whole) + (Number(cents.padEnd(2, "0").slice(0,2)) >= 50 ? 1n : 0n);
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "원";
}
export function amount(value: string, unit: string | null) {
  if (!/^\d+(?:\.\d+)?$/.test(value)) return "수량 확인 필요";
  const [whole, frac = ""] = value.split(".");
  const denominator = 10n ** BigInt(frac.length);
  const numerator = BigInt(whole + frac);
  const largeUnit = numerator >= denominator * 1000n && (unit === "g" || unit === "mL");
  const divisor = denominator * (largeUnit ? 1000n : 1n);
  const hundredths = (numerator * 100n + divisor / 2n) / divisor;
  const label = largeUnit ? unit === "g" ? "kg" : "L" : unit || "";
  if (numerator > 0n && hundredths === 0n) return `0.01 ${label} 미만`;
  const digits = (hundredths % 100n).toString().padStart(2,"0").replace(/0+$/, "");
  return (hundredths / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (digits ? "." + digits : "") + " " + label;
}
function purchaseLabel(row: Row) {
  if (!row.purchase_unit || row.purchase_count === null) return row.purchase_note?.includes("합산") ? "위 항목에 합산" : "구매량 확인 필요";
  return `구매 ${row.purchase_count}${row.purchase_unit.label}`;
}
export type PreparationSnapshot = { meals: number; status: "loading" | "ready" | "error"; data: Preparation | null };
export default function DbRecipePreparation({ recipeId, onSnapshot }: { recipeId: number | string; onSnapshot?: (value: PreparationSnapshot) => void }) {
  const [meals, setMeals] = useState(3);
  const [owned, setOwned] = useState<number[]>([]);
  const [data, setData] = useState<Preparation | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setStatus("loading"); setError("");
    const query = new URLSearchParams({ recipe_id: String(recipeId), meals: String(meals), assume_single_meal: "1" });
    if (owned.length) query.set("owned", owned.join(","));
    const timer = setTimeout(() => { void (async () => {
      try {
        const response = await fetch("/api/mysql-preparation?" + query, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25000)]), cache: "no-store",
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
            ? result.error : "재료 계산을 불러오지 못했어요.";
          throw Error(message);
        }
        if (!isPreparation(result) || result.recipe_id !== String(recipeId)) throw Error("재료 계산 응답을 확인하지 못했어요.");
        if (!active) return;
        setData(result); setStatus("ready");
      } catch (e) {
        if (!active) return;
        setStatus("error"); setError(e instanceof Error ? e.message : "재료 계산을 불러오지 못했어요.");
      }
    })(); }, 150);
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [recipeId, meals, owned, retry]);
  useEffect(() => { onSnapshot?.({ meals, status, data: status === "ready" ? data : null }); }, [meals, status, data, onSnapshot]);
  const ready = status === "ready";
  const calculated = ready && data?.baseline_meals != null;
  return (
    <section className="mp-preparation db-preparation" aria-label="재료와 끼니 준비" aria-busy={status === "loading"}>
      <div className="mp-prep-summary">
        <h2>몇 끼를 준비할까요?</h2>
        <p>만들 끼니 수만 정하면 필요한 재료량을 맞춰 드려요.</p>
        <label className="mp-serving-label">준비할 총 끼니 수</label>
        <div className="mp-serving-stepper">
          <button type="button" aria-label="끼니 줄이기" disabled={meals <= 1} onClick={() => setMeals(n => Math.max(1,n-1))}><Minus size={18} /></button>
          <b aria-live="polite">{meals}<small>끼</small></b>
          <button type="button" aria-label="끼니 늘리기" disabled={meals >= 99} onClick={() => setMeals(n => Math.min(99,n+1))}><Plus size={18} /></button>
        </div>
        <div className="mp-prep-cost" aria-live="polite">
          <span>{data?.is_partial ? "추가 준비 재료비 · 계산 가능한 항목" : "추가로 준비할 예상 재료비"}</span>
          <b>{calculated && data?.remaining_cost_krw != null ? money(data.remaining_cost_krw) : "—"}</b>
          <small>{status === "loading" ? "계산 중이에요" : status === "error" ? "계산 정보를 불러오지 못했어요" : !calculated ? "분량 정보를 확인하지 못했어요" : "체크한 보유 재료를 뺀 사용량 기준"}</small>
          <div className="mp-cost-breakdown">
            <span>전체 재료비{data?.costed_lines !== data?.total_lines ? " · 일부" : ""}<strong>{calculated ? money(data?.known_total_krw) : "—"}</strong></span>
            <span>이미 보유한 재료<strong>{calculated && data?.known_owned_krw != null ? "−" + money(data.known_owned_krw) : "—"}</strong></span>
          </div>
          {ready && data && <small>{data.costed_lines} / {data.total_lines}개 항목 비용 계산 가능</small>}
        </div>
        <div className="mp-cost-notice db-prep-disclosure">
          <span className="db-prep-estimate-tag">참고용 예상 금액</span>
          <p>합성 가격과 가정 구매 규격 기준 · 실제 시세 아님</p>
          {data?.baseline_source === "sample_fixture" && <p>샘플용 기준 분량 · 실제 원본 분량 검증값이 아닙니다.</p>}
          {data?.baseline_source === "assumed_one_meal" && <p>원본 분량 미확인 · 재료량을 1끼 분량으로 가정해 계산했어요.</p>}
          <details><summary>계산 기준 보기</summary><p>사용량 기준으로 계산하며 구매 묶음 전체의 결제 금액과 달라요. 금액은 원 단위로 반올림해요.</p>
            {data?.baseline_source === "source_text" && <p>원본 {data.baseline_meals}끼 분량을 기준으로 조절했어요.</p>}
            {data?.price_date && <p>가격 기준일 {data.price_date}</p>}
          </details>
        </div>
      </div>
      {error && <div className="db-prep-error" role="alert"><p>{error}</p><button type="button" onClick={() => setRetry(n => n+1)}>다시 불러오기</button></div>}

      {data && <div className="mp-ingredients-sheet">
        <div className="mp-ingredients-heading">
          <div><h2>{meals}끼를 위한 재료</h2><p className="mp-owned-help">필요량을 이미 갖고 있는 재료에 체크해 주세요. 추가 준비 계산에서 제외돼요.</p></div>
          <span>{owned.filter(n => data?.rows.some(r => r.line_no === n)).length} / {data?.total_lines ?? 0} 보유</span>
        </div>
        {status === "loading" && !data && <p role="status">재료를 불러오고 있어요.</p>}
        {!!data?.rows.length && <div className="mp-ingredient-table">
          <div className="mp-ingredient-table-head"><span>재료 · 필요량</span><span>추가 구매</span><span>예상 비용</span></div>
          {data.rows.map(row => {
            const checked = owned.includes(row.line_no);
            return <label key={row.line_no} className={"mp-ingredient-row" + (checked ? " is-checked" : "")} title={row.raw_text}>
              <span><input type="checkbox" aria-label={row.ingredient_name + " 필요량 보유"} checked={checked}
                onChange={() => setOwned(values => values.includes(row.line_no) ? values.filter(n => n !== row.line_no) : [...values,row.line_no])} />
                <span><b>{row.ingredient_name}</b><small className="db-prep-required">{status === "loading" ? "계산 중…" : calculated && row.needed_quantity !== null
                  ? "필요 " + amount(row.needed_quantity, row.needed_unit) : row.raw_text}</small>
                  {calculated && row.needed_quantity === null && <small>수량 확인 필요</small>}</span>
              </span>
              <span>{checked ? "보유 중" : status === "loading" ? "계산 중…" : calculated ? purchaseLabel(row) : "구매량 확인 필요"}
                {row.purchase_unit && <small>{row.purchase_unit.label}당 {amount(row.purchase_unit.quantity, row.purchase_unit.quantity_unit)}</small>}</span>
              <span className="db-prep-row-cost">{checked ? "제외됨" : status === "loading" ? "…" : calculated ? money(row.usage_cost_krw) : "—"}
                {!checked && calculated && row.usage_cost_krw === null && <small>{row.cost_reason}</small>}</span>
            </label>;
          })}
        </div>}
        {ready && data && !data.rows.length && <p>등록된 재료 목록이 없어요.</p>}
        {calculated && !!data?.unpriced_remaining_lines && <p className="db-prep-note">추가 준비 항목 중 {data.unpriced_remaining_lines}개는 비용을 계산하지 못했어요. 표시 금액에 포함되지 않았으며 0원을 뜻하지 않아요.</p>}
      </div>}
    </section>
  );
}

