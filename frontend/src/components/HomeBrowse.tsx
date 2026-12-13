"use client";
import { useRef } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Clock } from "lucide-react";
import { level, type Recipe } from "../lib/recipes";
export default function HomeBrowse({
  recipes,
  onOpen,
}: {
  recipes: Recipe[];
  onOpen: (r: Recipe) => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  function move(d: number) {
    const el = rail.current;
    if (!el) return;
    const card = el.firstElementChild as HTMLElement | null;
    el.scrollBy({
      left: d * ((card?.offsetWidth || 250) + 22),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <section
      className="mp-weekly mp-home-browse"
      aria-labelledby="home-browse-title"
    >
      <div className="mp-weekly-heading">
        <div>
          <span className="eyebrow">OUR RECIPE COLLECTION</span>
          <h2 id="home-browse-title">밀프렙 둘러보기</h2>
          <p>해두면 든든한 메뉴, 하나씩 골라보세요.</p>
        </div>
        <div className="mp-browse-heading-actions">
          <div className="mp-rail-controls">
            <button aria-label="이전 밀프렙" onClick={() => move(-1)}>
              <ArrowLeft size={18} />
            </button>
            <button aria-label="다음 밀프렙" onClick={() => move(1)}>
              <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </div>
      <div
        className="mp-weekly-rail"
        ref={rail}
        role="region"
        aria-label="전체 밀프렙 미리보기"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            move(e.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        {recipes.map((r) => (
          <button
            className="mp-weekly-recipe"
            key={r.id}
            onClick={() => onOpen(r)}
          >
            <div className="mp-weekly-photo">
              <img
                src={r.image}
                alt={r.name + " 밀프렙 연출 이미지"}
                loading="lazy"
              />
              <span className="mp-menu-arrow">
                <ArrowUpRight size={20} />
              </span>
            </div>
            <div className="mp-weekly-caption">
              <span>
                <Clock size={12} />
                {r.time}분<i />
                {r.category} · {level(r.difficulty)}
              </span>
              <h3>{r.name}</h3>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
