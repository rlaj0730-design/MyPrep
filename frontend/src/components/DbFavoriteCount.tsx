"use client";

import { useEffect, useState } from "react";

export default function DbFavoriteCount() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let controller: AbortController | undefined;

    async function refresh() {
      controller?.abort();
      const request = new AbortController();
      controller = request;

      try {
        const response = await fetch("/api/mysql-favorites", {
          cache: "no-store",
          signal: request.signal,
        });

        if (request.signal.aborted) return;

        if (response.status === 401) {
          setCount(0);
          return;
        }

        const rows: unknown = await response.json();

        if (!response.ok || !Array.isArray(rows)) {
          throw new Error("찜 개수 조회 실패");
        }

        if (!request.signal.aborted) setCount(rows.length);
      } catch {
        if (!request.signal.aborted) setCount(null);
      }
    }

    const reload = () => void refresh();

    reload();
    window.addEventListener("myprep-favorites-changed", reload);
    window.addEventListener("focus", reload);

    return () => {
      controller?.abort();
      window.removeEventListener("myprep-favorites-changed", reload);
      window.removeEventListener("focus", reload);
    };
  }, []);

  return (
    <span aria-label={count === null ? "찜 개수 확인 중" : `찜한 레시피 ${count}개`}>
      {count ?? "—"}
    </span>
  );
}