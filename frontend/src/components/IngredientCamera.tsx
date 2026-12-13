"use client";
import { useEffect, useRef, useState } from "react";

import { ArrowLeft, ArrowRight, Camera, CircleHelp, ImagePlus, Keyboard, Refrigerator, ScanLine, Sparkles, Utensils, X } from "lucide-react";
import "./foodlens.css";
import "./ingredient-camera.css";
import "./foodlens-manual-guide.css";
import { parseFoodlensManual, manualCandidates } from "./foodlens-manual";
import { imgSrc } from "../lib/img";

type Stage = "start" | "review" | "result";
type Props = { onStageChange?: (stage: Stage) => void; backTick?: number;
            onOpenRecipe?: (id: number) => void; [key: string]: unknown };
type Candidate = { name: string; confidence: number; selected: boolean };
type Rec = {
  recipe_id: number; recipe_name: string; category: string;
  total_time_min: number | null; image_url: string | null;
  matched: string[]; missing: string[]; total: number; lines: string[];
};

const API = "/api/mobile-backend/api";
const norm = (s: string) => s.replace(/\s/g, "");

async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("변환 실패"))), "image/jpeg", 0.8),

  );
}

function HeroArt() {
  return (
    <div className="ic-kitchen-space" aria-hidden="true">
      <div className="ic-lens-garden">
        <svg viewBox="0 0 340 240" fill="none" aria-hidden="true">
          <ellipse cx="170" cy="121" rx="104" ry="101" fill="currentColor" opacity=".055" />
          <ellipse cx="170" cy="121" rx="82" ry="80" stroke="currentColor" opacity=".16" />
          <path d="M110 68h-13v19m133-19h13v19M97 157v19h13m133-19v19h-13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <defs>
            <radialGradient id="ic-capture-light"><stop offset="0" stopColor="#fffef5" /><stop offset=".24" stopColor="#fff3cf" stopOpacity=".92" /><stop offset=".6" stopColor="#ddc58f" stopOpacity=".35" /><stop offset="1" stopColor="#ddc58f" stopOpacity="0" /></radialGradient>
            <radialGradient id="ic-ray-light" gradientUnits="userSpaceOnUse" cx="170" cy="122" r="150"><stop offset=".15" stopColor="#fffdf0" /><stop offset=".42" stopColor="#e7cf96" stopOpacity=".9" /><stop offset="1" stopColor="#d9bd80" stopOpacity="0" /></radialGradient>
          </defs>
          <g className="ic-shutter-flash">
            <ellipse className="ic-shutter-bloom" cx="170" cy="122" rx="168" ry="119" fill="url(#ic-capture-light)" />
            <circle className="ic-shutter-wave" cx="170" cy="122" r="44" stroke="currentColor" strokeWidth="1.7" />
            <circle className="ic-shutter-wave ic-shutter-wave-two" cx="170" cy="122" r="44" stroke="currentColor" strokeWidth=".9" />
            <g className="ic-shutter-rays" stroke="url(#ic-ray-light)" strokeLinecap="round">
              <path d="M170 78V9m0 157v69M126 122H8m206 0h118" strokeWidth="3.5" />
              <path d="m139 91-56-56m118 118 56 56M201 91l56-56m-118 118-56 56M153 81l-19-45m53 127 19 45M129 105l-64-27m146 61 64 27M187 81l19-45m-53 127-19 45M211 105l64-27m-146 61-64 27" strokeWidth="1.7" />
            </g>
            <ellipse className="ic-shutter-flare" cx="170" cy="122" rx="153" ry="4" fill="url(#ic-capture-light)" />
          </g>
          <g className="ic-camera-core" transform="translate(140 92)" stroke="currentColor" strokeWidth="1.8">
            <rect x="0" y="9" width="60" height="43" rx="10" fill="var(--lens-paper)" />
            <path d="m15 9 5-9h20l5 9" />
            <circle cx="30" cy="30" r="12" />
            <circle cx="49" cy="19" r="2" fill="currentColor" stroke="none" />
          </g>
          <g className="ic-produce-vortex">
            <g className="ic-produce ic-produce-0" transform="translate(25 44) rotate(-15 30 30)" stroke="#4d763f" strokeWidth="1.6"><path d="M15 32C-3 9 13-1 27 12 42-9 59 7 44 29 67 31 51 51 32 44 24 63 3 50 15 32Z" fill="#80b65b" /><path d="m15 50 22-32m-15 21-6-15m14 4 14-2" /></g>
            <g className="ic-produce ic-produce-1" transform="translate(264 45)" stroke="#af5039" strokeWidth="1.5"><path d="M27 19C0 1-10 47 17 55 45 66 65 24 38 18Z" fill="#e77351" /><path d="m29 24-9-12 13 5 9-10-3 13 11 4-16 3Z" fill="#77a24e" stroke="#4d763f" /></g>
            <g className="ic-produce ic-produce-2" transform="translate(41 156) rotate(20 25 22)" stroke="#b2732d" strokeWidth="1.5"><path d="M17 23 1 66c-1 8 34-20 37-30 4-11-12-20-21-13Z" fill="#efa23e" /><path d="m19 29 8 5m-15 8 7 4" /><path d="M27 23C9 0 34-6 31 17 42-4 57 8 36 26" fill="#80b45c" stroke="#4f7c3e" /></g>
            <g className="ic-produce ic-produce-3" transform="translate(255 164) rotate(-16 28 25)" stroke="#94713c" strokeWidth="1.5"><path d="M24 22 20 49c5 7 18 7 21 0l-5-27" fill="#f6e8c7" /><path d="M3 25c0-33 52-33 54 0-9 12-45 12-54 0Z" fill="#c4a16a" /><path d="M13 21c4-11 12-13 19-13" stroke="#fff5dc" strokeWidth="3" strokeLinecap="round" /></g>
          </g>
          <g fill="#b7a17d"><circle cx="117" cy="30" r="2" /><circle cx="228" cy="211" r="2" /><circle cx="306" cy="132" r="2" /></g>
          <path d="m83 117 4 4 4-4m142-87v10m-5-5h10M160 213v8m-4-4h8" stroke="#9bad87" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}

export default function IngredientCamera({ onStageChange, backTick = 0, onOpenRecipe }: Props) {
  const [stage, setStage] = useState<Stage>("start");
  const [items, setItems] = useState<Candidate[]>([]);
  const [preview, setPreview] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [manual, setManual] = useState("");
  const [manualEntry, setManualEntry] = useState(false);
  const [help, setHelp] = useState(false);
  const [recs, setRecs] = useState<Rec[]>([]);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [recLoading, setRecLoading] = useState(false);
  const [visible, setVisible] = useState(5);
  const [openId, setOpenId] = useState<number | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const addRef = useRef<HTMLInputElement>(null);
  const manualHeading = useRef<HTMLHeadingElement>(null);
  const helpDialog = useRef<HTMLDialogElement>(null);
  const recommendLock = useRef(false);

  useEffect(() => {
    if(stage === "review" && manualEntry) manualHeading.current?.focus();
  }, [stage, manualEntry]);
  useEffect(() => {
    const dialog=helpDialog.current;
    if(!help || !dialog) return;
    const previous=document.body.style.overflow;
    if(!dialog.open) dialog.showModal();
    document.body.style.overflow="hidden";
    return () => { if(dialog.open)dialog.close();document.body.style.overflow=previous; };
  }, [help]);

  useEffect(() => {
    onStageChange?.(stage);
  }, [stage]);
  useEffect(() => {
    if (backTick > 0 && stage === "result") {
        setStage("review");   // "재료 수정하기" 버튼과 같은 동작
        window.scrollTo({ top: 0, behavior: "smooth" });
        }
    }, [backTick]);

  const selected = items.filter((i) => i.selected).map((i) => i.name);

  function addItem(name: string, confidence = 1, on = true) {
    const n = name.trim();
    if (!n) return;
    setItems((prev) =>
      prev.some((p) => norm(p.name) === norm(n))
        ? prev.map((p) => (norm(p.name) === norm(n) ? { ...p, selected: true } : p))
        : [...prev, { name: n, confidence, selected: on }],
    );
  }

  function toggle(name: string) {
    setItems((p) => p.map((x) => (x.name === name ? { ...x, selected: !x.selected } : x)));
  }

  function reset() {
    setItems([]); setPreview(""); setMsg(""); setManual(""); setHelp(false);
    setRecs([]); setUnknown([]); setVisible(5); setOpenId(null);
    setManualEntry(false);
    setStage("start");
  }

  function openManual() {
    setMsg("");
    setManual(selected.join(", "));
    setManualEntry(true);
    setStage("review");
  }

  function submitManual(e: React.FormEvent) {
    e.preventDefault();
    const words = parseFoodlensManual(manual);
    if (!words.length) return;
    words.forEach((w) => addItem(w));
    setManual("");
    setMsg("");
    setStage("review");
  }

  async function findManualRecipes(e: React.FormEvent) {
    e.preventDefault();
    if(loading || recLoading) return;
    const names=parseFoodlensManual(manual);
    if(!names.length) return;
    if(names.length>30){setMsg("재료는 한 번에 30개까지 입력해 주세요.");return;}
    setItems(manualCandidates(names));
    await recommend(names);
  }

  function returnToInputChoice(){
    if(loading || recLoading) return;
    setMsg("");setManualEntry(false);setStage("start");
    window.scrollTo({top:0,behavior:"smooth"});
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return setMsg("이미지 파일을 선택해 주세요.");
    setLoading(true);
    setMsg("");
    try {
      const blob = await shrink(file);
      setPreview(URL.createObjectURL(blob));
      const fd = new FormData();
      fd.append("photo", blob, "photo.jpg");
      const r = await fetch(`${API}/recognize`, { method: "POST", body: fd });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "인식에 실패했어요.");
      if (!d.ingredients.length) {
        setMsg("식재료를 찾지 못했어요. 밝은 곳에서 다시 찍거나 직접 입력해 주세요.");
      } else {
        d.ingredients.forEach((i: any) => addItem(i.name, i.confidence, i.confidence >= 0.6));
        setManualEntry(false);
        setStage("review");
      }
    } catch (err: any) {
      setMsg(err.message || "인식에 실패했어요. 직접 입력으로 이용해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  async function recommend(ingredientNames: string[] = selected) {
    if(recommendLock.current || loading || !ingredientNames.length) return;
    recommendLock.current=true;
    setRecLoading(true);
    setMsg("");
    try {
      const r = await fetch(`${API}/foodlens/recommend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ingredients: ingredientNames }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "추천에 실패했어요.");
      setRecs(d.recipes);
      setUnknown(d.unknown);
      setVisible(5);
      setOpenId(null);
      setStage("result");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setRecLoading(false);
      recommendLock.current=false;
    }
  }

  return (
    <>
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={onPhoto} />
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPhoto} />

      {stage === "start" && (
        <section className="ic-page ic-step-photo" aria-label="푸드렌즈 시작">
          <div className="ic-heading">
            <div className="ic-heading-top">
              <span className="eyebrow">지금 냉장고에 있는</span>
              <button type="button" className="ic-guide-button" aria-haspopup="dialog" aria-controls="fl-guide-dialog" onClick={() => setHelp(true)}>
                <CircleHelp size={14} aria-hidden="true" />이용 방법
              </button>
            </div>
            <h1>이 재료들로<br />어떤 요리를 만들 수 있을까요?</h1>
            <p>찍거나, 고르거나, 직접 적어서<br />있는 재료로 한 끼를 찾아보세요.</p>
          </div>
          <HeroArt />
          {loading && <p className="ic-review-note" role="status">사진을 분석하는 중이에요…</p>}
          {msg && <p className="ic-error" role="alert">{msg}</p>}
          <div className="ic-entry-actions" aria-label="재료 입력 방법">
            <button type="button" disabled={loading} onClick={() => fileRef.current?.click()}>
              <span><ImagePlus size={25} strokeWidth={1.7} /></span><b>앨범</b><small>사진 선택</small>
            </button>
            <button type="button" className="ic-camera-action" disabled={loading} onClick={() => camRef.current?.click()}>
              <span><Camera size={25} strokeWidth={1.7} /></span><b>카메라</b><small>바로 촬영</small>
            </button>
            <button type="button" disabled={loading} onClick={openManual}>
              <span><Keyboard size={25} strokeWidth={1.7} /></span><b>입력</b><small>재료 직접 입력</small>
            </button>
          </div>
        </section>
      )}

      {stage === "review" && manualEntry && (
        <section className="ic-page ic-step-review fl-manual-entry" aria-label="직접 재료 입력">
          <div className="ic-progress" aria-label="재료 선택, 재료 확인, 메뉴 추천">
            {["재료 선택","재료 확인","메뉴 추천"].map((label,index)=><span key={label} className={index<=1?"active":""} aria-current={index===1?"step":undefined}><b>{index+1}</b>{label}</span>)}
          </div>
          <div className="ic-heading">
            <div className="ic-heading-top"><span className="eyebrow">지금 있는 재료부터 맛있게</span>
              <button type="button" className="ic-guide-button" aria-haspopup="dialog" aria-controls="fl-guide-dialog" onClick={()=>setHelp(true)}><CircleHelp size={14}/>이용 방법</button>
            </div>
            <h1 ref={manualHeading} tabIndex={-1}>냉장고 속 재료를 알려주세요</h1>
            <p>재료 이름을 알려주시면 어울리는 밀프렙을 찾아드려요.</p>
          </div>
          <form className="ic-correction" onSubmit={findManualRecipes} aria-busy={recLoading}>
            <h2>어떤 재료가 있나요?</h2>
            <p>갖고 있는 재료 이름을 적어주세요.<br/>여러 개라면 쉼표로 나눠주세요.</p>
            <label htmlFor="fl-manual-ingredients">재료 이름</label>
            <input id="fl-manual-ingredients" placeholder="예: 당근, 두부" maxLength={500} value={manual} disabled={recLoading||loading} onChange={e=>{setManual(e.target.value);setMsg("");}}/>
            {msg&&<p className="ic-error" role="alert">{msg}</p>}
            <button type="submit" className="ic-primary" disabled={!parseFoodlensManual(manual).length||recLoading||loading}><Sparkles size={19}/>{recLoading?"메뉴 찾는 중…":"이 재료로 메뉴 찾기"}<ArrowRight size={18}/></button>
            <button type="button" className="ic-text-back" disabled={recLoading||loading} onClick={returnToInputChoice}><ArrowLeft size={15}/>입력 방법 다시 선택</button>
          </form>
        </section>
      )}

      {stage === "review" && !manualEntry && (
        <section className="fl" aria-label="재료 확인">
          <div>
            <span className="fl-step">1단계 · 재료 확인</span>
            <h2 className="fl-h">이 재료가 맞나요?</h2>
            <p className="fl-sub">틀린 재료는 눌러서 빼고, 빠진 재료는 아래에서 추가해 주세요.</p>
          </div>

          {preview && (
            <div className="fl-photo"><img src={preview} alt="분석한 사진" /></div>
          )}
          {loading && <p className="fl-status" role="status">사진을 분석하는 중이에요…</p>}
          {msg && <p className="fl-alert" role="alert">{msg}</p>}

          {items.length === 0 ? (
            <p className="fl-empty-hint">아직 재료가 없어요. 아래에 재료 이름을 적어 추가해 주세요.</p>
          ) : (
            <div className="fl-chips">
              {items.map((i) => (
                <button
                  key={i.name}
                  type="button"
                  aria-pressed={i.selected}
                  className={"fl-chip" + (i.confidence < 0.6 ? " is-low" : "") + (i.selected ? "" : " is-off")}
                  onClick={() => toggle(i.name)}
                >
                  {i.selected ? "✓" : "＋"} {i.name}
                  {i.confidence < 1 && <small>{i.confidence < 0.6 ? "확인 필요" : `${Math.round(i.confidence * 100)}%`}</small>}
                </button>
              ))}
            </div>
          )}

          <form className="fl-add" onSubmit={submitManual}>
            <input
              ref={addRef}
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="재료 추가 (예: 대파, 달걀)"
              aria-label="식재료 추가"
            />
            <button type="submit" className="fl-btn">추가</button>
          </form>

          <div className="fl-row">
            <button type="button" className="fl-btn" disabled={loading} onClick={() => camRef.current?.click()}>사진 더 찍기</button>
            <button type="button" className="fl-btn" disabled={loading} onClick={() => fileRef.current?.click()}>사진 더 올리기</button>
          </div>

          <button type="button" className="fl-btn primary" disabled={!selected.length || recLoading || loading} onClick={()=>void recommend()}>
            {recLoading ? "레시피 찾는 중…" : selected.length ? `선택한 ${selected.length}개 재료로 레시피 추천받기` : "재료를 하나 이상 선택해 주세요"}
          </button>
        </section>
      )}

      {stage === "result" && (
        <section className="fl" aria-label="추천 레시피">
          <div>
            <span className="fl-step">2단계 · 추천 레시피</span>
            <h2 className="fl-h">오늘은 이런 한 끼, 어떠세요?</h2>
            <p className="fl-sub">고른 재료가 많이 들어간 순서예요.</p>
          </div>

          <div className="fl-tags">
            {selected.map((n) => <span key={n} className="fl-tag m">{n}</span>)}
          </div>
          {unknown.length > 0 && (
            <p className="fl-note">우리 재료 DB에 없어 계산에서 빠진 재료: {unknown.join(", ")}</p>
          )}

          <div className="fl-row">
            <button type="button" className="fl-btn" onClick={() => setStage("review")}>재료 수정하기</button>
            <button type="button" className="fl-btn" onClick={reset}>처음으로</button>
          </div>

          {!recs.length && (
            <div className="fl-empty">
              <b>일치하는 레시피가 없어요</b>
              <p>재료를 더 추가하거나 다른 재료를 선택해 보세요.</p>
            </div>
          )}

          {recs.slice(0, visible).map((x) => {
            const pct = x.total ? Math.round((x.matched.length / x.total) * 100) : 0;
            const open = openId === x.recipe_id;
            return (
              <article key={x.recipe_id} className="fl-card">
                <div className="fl-ctop" role="button" tabIndex={0} aria-label={`${x.recipe_name} 레시피 보기`}
                    onClick={() => onOpenRecipe?.(x.recipe_id)} onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onOpenRecipe?.(x.recipe_id);
                        }
                    }}>
                  <img
                    className="fl-thumb"
                    src={imgSrc(x.image_url) || "/recipe-placeholder.png"}
                    alt={x.image_url ? x.recipe_name : "레시피 이미지 준비 중"}
                    loading="lazy"
                    style={{ objectFit: x.image_url ? "cover" : "contain" }}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.src.endsWith("/recipe-placeholder.png")) {
                        img.src = "/recipe-placeholder.png";
                        img.style.objectFit = "contain";
                      }
                    }}
                  />
                  <div>
                    <div className="fl-meta">{x.category}{x.total_time_min ? ` · ${x.total_time_min}분` : ""}</div>
                    <h3 className="fl-title">{x.recipe_name}</h3>
                    <div className="fl-rate">
                      <span>일치 <b>{x.matched.length}</b>/{x.total}</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="fl-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
                  </div>
                  <span className="fl-chev" aria-hidden="true">›</span>
                </div> 

                <div className="fl-tags">
                  {x.matched.map((n) => <span key={"m" + n} className="fl-tag m">✓ {n}</span>)}
                  {x.missing.slice(0, 6).map((n) => <span key={"x" + n} className="fl-tag">{n}</span>)}
                  {x.missing.length > 6 && <span className="fl-tag">+{x.missing.length - 6}</span>}
                </div>

                <button type="button" className="fl-more" aria-expanded={open} onClick={() => setOpenId(open ? null : x.recipe_id)}>
                  {open ? "재료 접기 ▲" : "재료 전체 보기 ▼"}
                </button>
                {open && <ul className="fl-lines">{x.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
              </article>
            );
          })}

          {visible < recs.length && (
            <button type="button" className="fl-btn" onClick={() => setVisible((v) => v + 5)}>
              레시피 더 보기 ({recs.length - visible}개 남음)
            </button>
          )}
        </section>
      )}
      <dialog ref={helpDialog} id="fl-guide-dialog" className="ic-guide-dialog fl-guide-dialog" aria-labelledby="fl-guide-title"
        onCancel={()=>setHelp(false)} onClose={()=>setHelp(false)} onClick={e=>{if(e.target===e.currentTarget)setHelp(false);}}>
        <div className="ic-guide-content">
          <button type="button" className="ic-guide-close" aria-label="이용 방법 닫기" onClick={()=>setHelp(false)}><X size={20}/></button>
          <span className="ic-guide-kicker">3단계로 쉽게!</span>
          <h2 id="fl-guide-title">냉장고 속 재료로<br/>오늘의 메뉴 찾기</h2>
          <ol>
            <li><span className="ic-guide-number">1</span><span className="ic-guide-icon"><Refrigerator size={29}/></span><div><h3>입력 방법 선택</h3><p>카메라·앨범·직접 입력 중<br/>편한 방법을 골라주세요.</p></div></li>
            <li><span className="ic-guide-number">2</span><span className="ic-guide-icon"><ScanLine size={29}/></span><div><h3>재료 확인하기</h3><p>사진에서 찾은 재료가 맞는지 확인해요.<br/>틀린 재료만 수정해 주세요.</p></div></li>
            <li><span className="ic-guide-number">3</span><span className="ic-guide-icon"><Utensils size={29}/></span><div><h3>맞춤 메뉴 추천</h3><p>있는 재료로 만들 메뉴와<br/>추가로 필요한 재료를 확인해요.</p></div></li>
          </ol>
          <button type="button" className="ic-primary" onClick={()=>setHelp(false)}>알겠어요</button>
        </div>
      </dialog>
    </>
  );
}