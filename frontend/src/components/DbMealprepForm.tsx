"use client";

import { useRef, useState, type FormEvent } from "react";

function todayInSeoul() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default function DbMealprepForm({
  recipeId,
}: {
  recipeId: number | string;
}) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (lock.current || saved || uncertain) return;

    const form = new FormData(event.currentTarget);
    const totalMeals = Number(form.get("total_meals"));

    if (!Number.isInteger(totalMeals) || totalMeals < 1 || totalMeals > 99) {
      setMessage("만든 끼니 수를 1~99 사이 정수로 입력해 주세요.");
      return;
    }

    lock.current = true;
    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/mysql-mealprep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipe_id: String(recipeId),
          total_meals: totalMeals,
          storage_location: form.get("storage_location"),
          cooked_on: form.get("cooked_on"),
        }),
      });

      // 중계 오류는 DB에 이미 저장됐을 가능성이 있으므로 재전송을 막는다.
      if (response.status >= 502) {
        setUncertain(true);
        setMessage("저장 결과를 확인하지 못했어요. 조리 기록을 먼저 확인해 주세요.");
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        setMessage(
          typeof data?.error === "string"
            ? data.error
            : "저장하지 못했어요.",
        );
        return;
      }

      if (!data || typeof data.batch_id !== "string") {
        setUncertain(true);
        setMessage("응답을 확인하지 못했어요. 조리 기록을 먼저 확인해 주세요.");
        return;
      }

      setSaved(true);
      setMessage(`${data.total_meals}끼 조리 기록을 저장했어요.`);
      window.dispatchEvent(new Event("myprep-mealprep-changed"));
    } catch {
      setUncertain(true);
      setMessage("연결이 끊겼어요. 중복 저장을 피하려면 조리 기록을 먼저 확인해 주세요.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <section
      style={{
        margin: "24px 0",
        padding: 20,
        border: "1px solid var(--line, #dce2d5)",
        borderRadius: 20,
      }}
    >
      <h3 style={{ margin: "0 0 16px" }}>만든 밀프렙 기록</h3>

      <form onSubmit={submit}>
        <fieldset
          disabled={busy || saved || uncertain}
          style={{
            display: "grid",
            gap: 14,
            margin: 0,
            padding: 0,
            border: 0,
          }}
        >
          <label style={{ display: "grid", gap: 6 }}>
            만든 끼니 수
            <input
              name="total_meals"
              type="number"
              min="1"
              max="99"
              step="1"
              required
              placeholder="예: 5"
            />
          </label>

          <label style={{ display: "grid", gap: 6 }}>
            보관 위치
            <select name="storage_location" required defaultValue="">
              <option value="" disabled>선택해 주세요</option>
              <option value="fridge">냉장</option>
              <option value="freezer">냉동</option>
            </select>
          </label>

          <label style={{ display: "grid", gap: 6 }}>
            조리 날짜
            <input
              name="cooked_on"
              type="date"
              required
              defaultValue={todayInSeoul()}
            />
          </label>

          <button
            type="submit"
            style={{
              padding: "12px 16px",
              border: 0,
              borderRadius: 12,
              background: "#315940",
              color: "#fff",
              font: "inherit",
              cursor: busy || saved || uncertain ? "default" : "pointer",
            }}
          >
            {busy ? "저장 중…" : saved ? "저장 완료" : "조리 기록 저장"}
          </button>
        </fieldset>
      </form>

      {message && (
        <p role="status" style={{ marginBottom: 0 }}>
          {message}
        </p>
      )}
    </section>
  );
}