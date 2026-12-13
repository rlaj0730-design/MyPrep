"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import "./welcome-intro.css";
const introKey = "myprep-photo-welcome-v1";
export default function KitchenIntro() {
  const dialog = useRef<HTMLDialogElement>(null),
    [show, setShow] = useState(false),
    [leaving, setLeaving] = useState(false),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (location.hash && location.hash !== "#home") return;
    try {
      if (sessionStorage.getItem(introKey)) return;
      sessionStorage.setItem(introKey, "1");
    } catch {}
    setShow(true);
  }, []);
  function finish() {
    setLeaving(true);
  }
  useEffect(() => {
    if (!show) return;
    const el = dialog.current;
    if (!el) return;
    const previous = document.activeElement as HTMLElement | null,
      overflow = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = "hidden";
    timer.current = setTimeout(finish, 4000);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      el.close();
      document.body.style.overflow = overflow;
      previous?.focus({ preventScroll: true });
    };
  }, [show]);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setShow(false), 450);
    return () => clearTimeout(t);
  }, [leaving]);
  if (!show) return null;
  return (
    <dialog
      ref={dialog}
      className={"mp-photo-intro " + (leaving ? "is-leaving" : "")}
      aria-labelledby="mp-intro-title"
      onCancel={(e) => {
        e.preventDefault();
        finish();
      }}
    >
      <img
        className="mp-intro-photo"
        src="/food/mealprep/kitchen.webp"
        alt="햇살이 드는 부엌에서 유리 용기에 나누어 담은 밀프렙"
        fetchPriority="high"
        onError={finish}
      />
      <div className="mp-intro-shade" />
      <div className="mp-intro-copy">
        <span>MyPrep.</span>
        <p>한 번 해두면, 며칠이 든든해요.</p>
        <h1 id="mp-intro-title">
          오늘 하루 준비해서,
          <br />
          일주일을 여유롭게.
        </h1>
        <small>우리 집 한 끼를 챙기는 작은 습관</small>
      </div>
      <button autoFocus className="mp-intro-enter" onClick={finish}>
        바로 시작하기
        <ArrowRight size={18} />
      </button>
      <div className="mp-intro-timeline" aria-hidden="true">
        <i />
      </div>
    </dialog>
  );
}
