"use client";

import { useEffect, useRef, useState } from "react";
import { Heart, RotateCcw } from "lucide-react";

type Props = {
  recipeId: number | string;
};

type Status = "loading" | "ready" | "error" | "login";

export default function DbFavoriteButton({ recipeId }: Props) {
  const [saved, setSaved] = useState(false);
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  const lock = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    setStatus("loading");
    setMessage("");
    setSaved(false);

    async function loadFavorite() {
      try {
        const response = await fetch("/api/mysql-favorites", {
          cache: "no-store",
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (response.status === 401) {
          setStatus("login");
          return;
        }

        const rows: unknown = await response.json();

        if (!response.ok || !Array.isArray(rows)) {
          throw new Error("찜 상태를 불러오지 못했어요.");
        }

        if (controller.signal.aborted) return;

        setSaved(
          rows.some(
            (row) =>
              row &&
              typeof row === "object" &&
              "recipe_id" in row &&
              String(row.recipe_id) === String(recipeId),
          ),
        );
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) {
          setStatus("error");
          setMessage("찜 상태를 불러오지 못했어요.");
        }
      }
    }

    void loadFavorite();
    return () => controller.abort();
  }, [recipeId, retry]);

  async function toggleFavorite() {
    if (lock.current || status !== "ready") return;

    lock.current = true;
    setBusy(true);
    setMessage("");

    const nextSaved = !saved;

    try {
      const response = await fetch("/api/mysql-favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipe_id: String(recipeId),
          saved: nextSaved,
        }),
      });

      if (response.status === 401) {
        setStatus("login");
        return;
      }

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "찜을 변경하지 못했어요.");
      }

      if (result.saved !== nextSaved) {
        throw new Error("찜 상태를 다시 확인해 주세요.");
      }

      setSaved(nextSaved);
      setMessage(nextSaved ? "찜했어요." : "찜을 해제했어요.");
      window.dispatchEvent(new Event("myprep-favorites-changed"));
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "찜을 변경하지 못했어요.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="db-favorite-control">
      {status === "login" ? (
        <a className="db-favorite-login" href="/?account=login#favorites" aria-label="로그인하고 찜하기" title="로그인하고 찜하기"><Heart size={24} aria-hidden="true" /><span className="db-favorite-label">찜</span></a>
      ) : status === "error" ? (
        <button type="button" className="db-favorite-retry" aria-label="찜 상태 다시 불러오기" title="찜 상태 다시 불러오기" onClick={() => setRetry((value) => value + 1)}>
          <RotateCcw size={20} aria-hidden="true" /><span className="db-favorite-label">재시도</span>
        </button>
      ) : (
        <button
          type="button"
          className="db-favorite-button"
          aria-label={saved ? "찜 해제" : "찜하기"}
          aria-pressed={saved}
          disabled={status === "loading" || busy}
          onClick={() => void toggleFavorite()}
        >
          <Heart
            size={30}
            fill={saved ? "currentColor" : "none"}
            aria-hidden="true"
          />
          <span className="db-favorite-label">찜</span>
        </button>
      )}

      {message && (
        <p role="status" className="db-favorite-message">
          {message}
        </p>
      )}
    </div>
  );
}
