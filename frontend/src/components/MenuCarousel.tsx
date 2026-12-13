"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { ArrowUpRight, Clock } from "lucide-react";
import {
  carouselDistance,
  holdCarousels,
  releaseCarousels,
  pauseCarousels,
  subscribeCarousel,
} from "../lib/carousel-clock";
import { level, type Recipe } from "../lib/recipes";
type CarouselItem = {
  id: number | string;
  name: string;
  image: string;
  time?: number | null;
  category?: string | null;
  difficulty?: Recipe["difficulty"] | null;
};

type Props<T extends CarouselItem> = {
  items: T[];
  title: string;
  eyebrow: string;
  onOpen: (recipe: T) => void;
  weekly?: boolean;
  showFooter?: boolean;
  filters?: ReactNode;
  recipeNote?: (recipe: T) => string;
  emptyMessage?: string;
};

export default function MenuCarousel<T extends CarouselItem>({
  items,
  title,
  eyebrow,
  onOpen,
  weekly = false,
  filters,
  recipeNote,
  emptyMessage = "표시할 메뉴가 없어요. 다른 메뉴를 둘러보세요.",
}: Props<T>) {
  
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    rail.current?.scrollTo({ left: 0, behavior: "instant" });
  }, [items]);
  useEffect(() => {
    const element = rail.current;
    if (!weekly || items.length < 2 || !element) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const owner = {};
    let dragging = false,
      width = 0,
      visible = false,
      startX = 0,
      startScroll = 0,
      pointer = -1,
      mouse = false,
      moved = false,
      offset = 0,
      manuallyPausedUntil = 0,
      unsubscribe: (() => void) | null = null;
    const measure = () => {
      const second = element.querySelector<HTMLElement>(
        '[data-loop-copy="true"]',
      );
      const first = element.firstElementChild as HTMLElement | null;
      width = second && first ? second.offsetLeft - first.offsetLeft : 0;
    };
    const pause = () => {
      manuallyPausedUntil = performance.now() + 3000;
      pauseCarousels();
      offset = element.scrollLeft - carouselDistance();
    };
    const down = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return;
      dragging = true;
      holdCarousels(owner);
      pointer = event.pointerId;
      mouse = event.pointerType === "mouse";
      moved = false;
      startX = event.clientX;
      startScroll = element.scrollLeft;
      pause();
    };
    const move = (event: PointerEvent) => {
      if (!dragging || event.pointerId !== pointer || !mouse) return;
      const distance = event.clientX - startX;
      if (Math.abs(distance) > 5) moved = true;
      if (moved) {
        event.preventDefault();
        element.scrollLeft = startScroll - distance;
        offset = element.scrollLeft - carouselDistance();
      }
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      dragging = false;
      pointer = -1;
      releaseCarousels(owner);
      pause();
    };
    const click = (event: MouseEvent) => {
      if (moved) {
        event.preventDefault();
        event.stopPropagation();
        moved = false;
      }
    };
    const scroll = () => {
      if (dragging || performance.now() < manuallyPausedUntil)
        offset = element.scrollLeft - carouselDistance();
    };
    const wheel = (event: WheelEvent) => {
    const isHorizontal =
    Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
    (event.shiftKey && event.deltaY !== 0);

    if (isHorizontal) pause();
    };
    const key = (event: KeyboardEvent) => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      pause();
      element.scrollLeft +=
        (event.key === "ArrowRight" ? 1 : -1) * element.clientWidth * 0.7;
      offset = element.scrollLeft - carouselDistance();
    };
    const preventImageDrag = (event: DragEvent) => event.preventDefault();
    const paint = (distance: number, paused: boolean) => {
      if (paused || dragging || width <= 0) return;
      element.scrollLeft = (((distance + offset) % width) + width) % width;
    };
    const resume = () => {
      const active = visible && !document.hidden && !reduced.matches;
      if (active && !unsubscribe) unsubscribe = subscribeCarousel(paint);
      else if (!active && unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    };
    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries[0].isIntersecting;
        resume();
      },
      { rootMargin: "60px" },
    );
    observer.observe(element);
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    measure();
    element.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move, { passive: false });
    element.addEventListener("click", click, true);
    element.addEventListener("scroll", scroll, { passive: true });
    element.addEventListener("wheel", wheel, { passive: true });
    element.addEventListener("keydown", key);
    element.addEventListener("dragstart", preventImageDrag);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    document.addEventListener("visibilitychange", resume);
    reduced.addEventListener("change", resume);
    return () => {
      unsubscribe?.();
      releaseCarousels(owner);
      observer.disconnect();
      resize.disconnect();
      element.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      element.removeEventListener("click", click, true);
      element.removeEventListener("scroll", scroll);
      element.removeEventListener("wheel", wheel);
      element.removeEventListener("keydown", key);
      element.removeEventListener("dragstart", preventImageDrag);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.removeEventListener("visibilitychange", resume);
      reduced.removeEventListener("change", resume);
    };
  }, [items, weekly]);
  return (
    <section
      className={
        "mp-weekly " + (weekly ? "mp-weekly-compact" : "mp-home-browse")
      }
      aria-label={title}
    >
      <div className="mp-weekly-heading">
        <div>
          <span className="eyebrow">{eyebrow}</span>
          <h2>{title}</h2>
        </div>
      </div>
      {filters}
      <div
        className={
          "mp-weekly-rail" +
          (weekly && items.length > 1 ? " mp-weekly-auto" : "")
        }
        ref={rail}
        role="region"
        aria-label={title + " 좌우 스크롤"}
        tabIndex={0}
      >
        {(weekly && items.length > 1 ? [...items, ...items] : items).map(
          (r, index) => (
            <div
              className="mp-weekly-page"
              key={r.id + "-" + index}
              data-loop-copy={index === items.length ? "true" : undefined}
              aria-hidden={index >= items.length ? true : undefined}
            >
              <button
                tabIndex={index >= items.length ? -1 : undefined}
                className="mp-weekly-recipe"
                onClick={() => onOpen(r)}
                aria-label={r.name + " 레시피 보기"}
              >
                <div className="mp-weekly-photo">
                  <img
                    draggable={false}
                    src={r.image}
                    onError={event => {
                      const image = event.currentTarget;
                      if (image.dataset.fallback !== "true") {
                        image.dataset.fallback = "true";
                        image.src = "/recipe-placeholder.png";
                      }
                    }}
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="mp-menu-arrow">
                    <ArrowUpRight size={16} />
                  </span>
                </div>
                <div
                  className={
                    "mp-weekly-caption" +
                    (recipeNote ? " has-ingredient-note" : "")
                  }
                >
                  {(r.time != null || r.category || r.difficulty != null) && (
  <span>
    {r.time != null && (
      <>
        <Clock size={11} aria-hidden="true" />
        {r.time}분
      </>
    )}
      {r.time != null && r.category && <i />}
      {r.category}
      {r.difficulty != null && (
        <>
          {r.category ? " · " : r.time != null ? <i /> : null}
          {level(r.difficulty)}
        </>
      )}
    </span>
  )}
                  <h3>{r.name}</h3>
                  {recipeNote && (
                    <small className="app-seasonal-match">
                      {recipeNote(r)}
                    </small>
                  )}
                </div>
              </button>
            </div>
          ),
        )}
        {!items.length && <p className="mp-no-menus">{emptyMessage}</p>}
      </div>
    </section>
  );
}
