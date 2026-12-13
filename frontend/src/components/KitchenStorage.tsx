"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Leaf,
  LoaderCircle,
  Minus,
  Package,
  Plus,
  ReceiptText,
  RotateCcw,
  ScanBarcode,
  Search,
  Snowflake,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import { recipes } from "../lib/recipes";
import { storagePage } from "../lib/storage-pages";
import {
  pantryCategories,
  parseReceipt,
  receiptItem,
  type ReceiptItem,
} from "../lib/receipt";
import "./kitchen-storage.css";

type Meal = {
  inventory_id: string;
  recipe_id: number | null;
  food_name: string;
  made_date: string;
  initial_quantity: number;
  remaining_quantity: number;
};
type Pantry = {
  item_id: string;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  location: string;
  purchased_at: string;
  source: string;
  receipt_code?: string | null;
};
type Props = {
  inventory: Meal[];
  userId: string | null;
  ready: boolean;
  busy: boolean;
  onRegister: () => void;
  onMutate: (body: any, message: string) => Promise<boolean>;
  requestedView?: string;
};
const localKey = "myprep-pantry-v1";
const dateNow = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  "batch-" +
    Date.now().toString(36) +
    "-" +
    Math.random().toString(36).slice(2);
const categoryShort: Record<string, string> = {
  "채소·과일": "채소 · 과일",
  "육류·생선": "육류 · 생선",
  "유제품·달걀": "유제품 · 달걀",
  기타: "기타 식재료",
};
function FoodMark({ category }: { category: string }) {
  return category === "채소·과일" ? (
    <Leaf size={25} />
  ) : category === "육류·생선" ? (
    <Utensils size={25} />
  ) : (
    <Package size={25} />
  );
}

export default function KitchenStorage({
  inventory,
  userId,
  ready,
  busy,
  onRegister,
  onMutate,
  requestedView,
}: Props) {
  const [view, setView] = useState<"ingredients" | "meals">("ingredients"),
    [shelfPage, setShelfPage] = useState(1);
  const [pantry, setPantry] = useState<Pantry[]>([]),
    [pantryReady, setPantryReady] = useState(false),
    [pantryError, setPantryError] = useState(""),
    [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(""),
    [category, setCategory] = useState("전체"),
    [query, setQuery] = useState("");
  const [ingredientId, setIngredientId] = useState(""),
    [mealId, setMealId] = useState(""),
    [mealFilter, setMealFilter] = useState("보관 중");
  const [entry, setEntry] = useState<"receipt" | "manual" | null>(null),
    [items, setItems] = useState<ReceiptItem[]>([]),
    [purchaseDate, setPurchaseDate] = useState(dateNow),
    [batchId, setBatchId] = useState("");
  const [receiptText, setReceiptText] = useState(""),
    [receiptCode, setReceiptCode] = useState(""),
    [photo, setPhoto] = useState(""),
    [ocrBusy, setOcrBusy] = useState(false),
    [ocrProgress, setOcrProgress] = useState(0),
    [entryError, setEntryError] = useState(""),
    [scanNote, setScanNote] = useState("");
  const modal = useRef<HTMLDialogElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    barcodeInput = useRef<HTMLInputElement>(null),
    lock = useRef(false),
    worker = useRef<any>(null),
    alive = useRef(true),
    previousMeals = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!ready) return;
    const added =
      previousMeals.current &&
      inventory.find((x) => !previousMeals.current!.has(x.inventory_id));
    if (added) {
      setMealId(added.inventory_id);
      setView("meals");
      setMealFilter("보관 중");
      setShelfPage(
        Math.floor(
          inventory
            .filter((x) => x.remaining_quantity > 0)
            .findIndex((x) => x.inventory_id === added.inventory_id) / 6,
        ) + 1,
      );
    }
    previousMeals.current = new Set(inventory.map((x) => x.inventory_id));
  }, [inventory, ready]);
  useEffect(() => {
    if (requestedView === "meals") setView("meals");
  }, [requestedView]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      worker.current?.terminate();
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!photo) return;
    return () => URL.revokeObjectURL(photo);
  }, [photo]);
  useEffect(() => {
    if (entry && !modal.current?.open) modal.current?.showModal();
    else if (!entry && modal.current?.open) modal.current?.close();
  }, [entry]);
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setPantryReady(false);
    setPantryError("");
    setPantry([]);
    if (userId) {
      fetch("/api/pantry")
        .then(async (res) => {
          const body = (await res.json()) as any;
          if (!res.ok) throw Error(body.error);
          if (!cancelled) {
            setPantry(body.items);
            setPantryReady(true);
          }
        })
        .catch((e) => {
          if (!cancelled) {
            setPantryError(e.message);
            setPantryReady(true);
          }
        });
    } else {
      try {
        const stored = JSON.parse(localStorage.getItem(localKey) || "[]");
        if (!Array.isArray(stored)) throw Error();
        setPantry(stored);
      } catch {
        setPantryError(
          "저장된 식재료를 읽지 못했어요. 브라우저 저장 공간을 확인해 주세요.",
        );
      }
      setPantryReady(true);
    }
    return () => {
      cancelled = true;
    };
  }, [ready, userId]);
  async function pantryAction(body: any) {
    if (lock.current || !pantryReady || pantryError) return false;
    lock.current = true;
    setPending(true);
    try {
      if (userId) {
        const res = await fetch("/api/pantry", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
          result = (await res.json()) as any;
        if (!res.ok) throw Error(result.error);
        const r = await fetch("/api/pantry"),
          d = (await r.json()) as any;
        if (!r.ok) throw Error(d.error);
        setPantry(d.items);
      } else {
        let next = [...pantry];
        if (body.action === "import") {
          const additions = body.items.map((x: ReceiptItem, i: number) => ({
            item_id: body.batch_id + "-" + i,
            name: x.name,
            quantity: x.quantity,
            unit: x.unit,
            category: x.category,
            location: x.location,
            purchased_at: body.purchased_at,
            source: body.source,
            receipt_code: body.receipt_code,
          }));
          next = [
            ...additions.filter(
              (x: Pantry) => !next.some((y) => y.item_id === x.item_id),
            ),
            ...next,
          ];
        } else
          next = next.map((x) =>
            x.item_id === body.id
              ? {
                  ...x,
                  quantity: Math.max(0, Math.min(999, x.quantity + body.delta)),
                }
              : x,
          );
        localStorage.setItem(localKey, JSON.stringify(next));
        setPantry(next);
      }
      return true;
    } catch (e: any) {
      setEntryError(e.message || "저장하지 못했어요.");
      setNotice(e.message || "저장하지 못했어요.");
      return false;
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  function openEntry(mode: "receipt" | "manual") {
    setEntry(mode);
    setItems(mode === "manual" ? [receiptItem("")] : []);
    setBatchId(uid());
    setPurchaseDate(dateNow());
    setReceiptText("");
    setReceiptCode("");
    setPhoto("");
    setEntryError("");
    setScanNote("");
  }
  function closeEntry() {
    if (ocrBusy || pending) return;
    setEntry(null);
  }
  function updateItem(index: number, patch: Partial<ReceiptItem>) {
    setItems((rows) =>
      rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  }
  async function saveItems() {
    const selected = items.filter((x) => x.selected);
    if (!selected.length)
      return setEntryError("냉장고에 담을 품목을 선택해 주세요.");
    if (
      selected.some(
        (x) =>
          !x.name.trim() ||
          !x.unit.trim() ||
          !Number.isInteger(x.quantity) ||
          x.quantity < 1 ||
          x.quantity > 999,
      )
    )
      return setEntryError("품목명·단위와 수량(1~999)을 확인해 주세요.");
    if (
      !purchaseDate ||
      purchaseDate > dateNow() ||
      purchaseDate < "2000-01-01"
    )
      return setEntryError("구입 날짜를 확인해 주세요.");
    if (
      await pantryAction({
        action: "import",
        batch_id: batchId,
        items: selected,
        purchased_at: purchaseDate,
        source: entry === "receipt" ? "receipt" : "manual",
        receipt_code: receiptCode,
      })
    ) {
      setEntry(null);
      setView("ingredients");
      setIngredientId(batchId + "-0");
      setShelfPage(1);
      setCategory("전체");
      setQuery("");
      setNotice(`${selected.length}개 품목을 냉장고에 담았어요.`);
    }
  }
  async function readReceipt(file?: File) {
    if (!file || ocrBusy) return;
    if (
      !/^image\/(jpeg|png|webp)$/.test(file.type) ||
      file.size > 12 * 1024 * 1024
    )
      return setEntryError("12MB 이하 JPG·PNG·WebP 사진을 선택해 주세요.");
    setPhoto(URL.createObjectURL(file));
    setEntryError("");
    setOcrBusy(true);
    setOcrProgress(0);
    setItems([]);
    setBatchId(uid());
    try {
      const { createWorker, PSM } = await import("tesseract.js");
      const w = await createWorker("kor+eng", 1, {
        workerPath: new URL("/ocr/worker.min.js", location.origin).href,
        langPath: new URL("/ocr/lang", location.origin).href,
        corePath: new URL("/ocr/core", location.origin).href,
        workerBlobURL: false,
        logger: (m) => {
          if (alive.current && m.status === "recognizing text")
            setOcrProgress(Math.round(m.progress * 100));
        },
      });
      worker.current = w;
      await w.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        preserve_interword_spaces: "1",
      });
      const { data } = await w.recognize(file);
      if (alive.current) {
        setReceiptText(data.text);
        setItems(parseReceipt(data.text));
        setScanNote(
          "읽은 품목을 확인해 주세요. 수량은 구매한 묶음 단위로 맞춰 주세요.",
        );
        if (!parseReceipt(data.text).length)
          setEntryError(
            "품목을 찾지 못했어요. 영수증 글자를 수정하거나 아래에서 품목을 추가해 주세요.",
          );
      }
    } catch (e) {
      console.error("Receipt OCR failed", e);
      if (alive.current)
        setEntryError(
          "사진을 읽지 못했어요. 다른 사진을 선택하거나 영수증 글자를 직접 붙여 넣어 주세요.",
        );
    } finally {
      await worker.current?.terminate();
      worker.current = null;
      if (alive.current) setOcrBusy(false);
    }
  }
  async function readBarcode(file?: File) {
    if (!file) return;
    setEntryError("");
    if (!file.type.startsWith("image/") || file.size > 12 * 1024 * 1024)
      return setEntryError("12MB 이하 바코드 사진을 선택해 주세요.");
    const Detector = (window as any).BarcodeDetector;
    setScanNote("바코드를 읽고 있어요…");
    try {
      let code = "";
      if (Detector) {
        try {
          const bitmap = await createImageBitmap(file);
          try {
            const result = await new Detector().detect(bitmap);
            code = result[0]?.rawValue || "";
          } finally {
            bitmap.close();
          }
        } catch {}
      }
      if (!code) {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const url = URL.createObjectURL(file);
        try {
          const result =
            await new BrowserMultiFormatReader().decodeFromImageUrl(url);
          code = result.getText();
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      if (code) {
        setReceiptCode(code.slice(0, 100));
        setScanNote(
          "영수증 번호를 읽었어요. 품목을 가져오려면 영수증 전체 사진도 올려 주세요.",
        );
      } else
        setEntryError(
          "바코드를 찾지 못했어요. 가까이 찍거나 번호를 직접 입력해 주세요.",
        );
    } catch {
      setEntryError(
        "바코드를 읽지 못했어요. 영수증 번호를 직접 입력해 주세요.",
      );
    }
  }

  const available = pantry.filter((x) => x.quantity > 0),
    filtered = available.filter(
      (x) =>
        (category === "전체" || x.category === category) &&
        x.name.includes(query),
    );
  const ingredientPage = storagePage(filtered, shelfPage),
    mealPage = storagePage(
      inventory.filter(
        (x) =>
          mealFilter === "전체" ||
          (mealFilter === "보관 중"
            ? x.remaining_quantity > 0
            : x.remaining_quantity === 0),
      ),
      shelfPage,
    );
  const selectedIngredient =
    ingredientPage.rows.find((x) => x.item_id === ingredientId) ||
    ingredientPage.rows[0];
  const meals = inventory.filter(
    (x) =>
      mealFilter === "전체" ||
      (mealFilter === "보관 중"
        ? x.remaining_quantity > 0
        : x.remaining_quantity === 0),
  );
  const selectedMeal =
    mealPage.rows.find((x) => x.inventory_id === mealId) || mealPage.rows[0];
  const remaining = inventory.reduce((n, x) => n + x.remaining_quantity, 0),
    eaten = inventory.reduce(
      (n, x) => n + x.initial_quantity - x.remaining_quantity,
      0,
    );
  const currentShelf = view === "ingredients" ? ingredientPage : mealPage;
  const shelfGroups = Array.from({ length: 2 }, (_, i) => ({
    label:
      (view === "ingredients" ? "재료 서랍 " : "밀프렙 서랍 ") +
      String(i + 1).padStart(2, "0"),
    rows: currentShelf.rows.slice(i * 3, i * 3 + 3),
  }));
  const disabled = busy || pending || !ready || !pantryReady || !!pantryError;
  return (
    <div className="ks-page">
      <div className="ks-title">
        <div>
          <span className="eyebrow">MY KITCHEN, WELL STOCKED.</span>
          <h1>우리 집 냉장고.</h1>
          <p>장 봐온 재료와 미리 만든 한 끼를 한곳에.</p>
        </div>
        <button
          className="btn primary"
          disabled={view === "ingredients" ? disabled : busy || !ready}
          onClick={() =>
            view === "ingredients" ? openEntry("receipt") : onRegister()
          }
        >
          {view === "ingredients" ? (
            <ReceiptText size={18} />
          ) : (
            <Plus size={18} />
          )}{" "}
          {view === "ingredients" ? "영수증으로 담기" : "밀프렙 등록"}
        </button>
      </div>
      <div className="ks-view-bar">
        <div>
          <p>
            {view === "ingredients"
              ? "장 봐온 재료, 잊기 전에 한 번 꺼내봐요."
              : "미리 해둔 한 끼가 있으니, 오늘 저녁은 한결 가볍죠."}
          </p>
          <span>
            {view === "ingredients"
              ? "뭐가 남았는지 보고, 오늘 해둘 메뉴를 골라보세요."
              : "하나씩 꺼내 먹고, 남은 개수만 맞춰두세요."}
          </span>
        </div>
        <div
          className="ks-compact-tabs"
          role="tablist"
          aria-label="냉장고 보기"
        >
          <button
            role="tab"
            aria-selected={view === "ingredients"}
            aria-controls="ks-content"
            id="ks-tab-ingredients"
            onClick={() => {
              setShelfPage(1);
              setView("ingredients");
            }}
          >
            장 봐온 재료
          </button>
          <button
            role="tab"
            aria-selected={view === "meals"}
            aria-controls="ks-content"
            id="ks-tab-meals"
            onClick={() => {
              setShelfPage(1);
              setView("meals");
            }}
          >
            만들어 둔 한 끼
          </button>
        </div>
      </div>
      {pantryError && (
        <p className="ks-error" role="alert">
          {pantryError}{" "}
          <button onClick={() => location.reload()}>다시 불러오기</button>
        </p>
      )}
      <section
        id="ks-content"
        role="tabpanel"
        aria-labelledby={"ks-tab-" + view}
      >
        <div
          className="ks-live-summary"
          aria-label="냉장고 현재 현황"
          aria-live="polite"
        >
          <div>
            <span>냉장고 재료</span>
            <b>
              {pantryReady && !pantryError ? available.length : "—"}
              <small>품목</small>
            </b>
          </div>
          <div>
            <span>남은 밀프렙</span>
            <b>
              {ready ? remaining : "—"}
              <small>개</small>
            </b>
          </div>
          <div>
            <span>꺼내 먹은 밀프렙</span>
            <b>
              {ready ? eaten : "—"}
              <small>개</small>
            </b>
          </div>
        </div>
        <div className="ks-toolbar">
          {view === "ingredients" ? (
            <>
              <div className="ks-filters">
                {["전체", ...pantryCategories].map((cat) => (
                  <button
                    key={cat}
                    aria-pressed={category === cat}
                    onClick={() => {
                      setCategory(cat);
                      setShelfPage(1);
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="ks-tools">
                <label className="ks-search">
                  <Search size={15} />
                  <input
                    aria-label="냉장고 식재료 검색"
                    placeholder="재료 찾기"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setShelfPage(1);
                    }}
                  />
                </label>
                <button
                  className="ks-text-button"
                  disabled={disabled}
                  onClick={() => openEntry("manual")}
                >
                  <Plus size={15} />
                  직접 등록
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="ks-filters">
                {["보관 중", "모두 먹음", "전체"].map((f) => (
                  <button
                    key={f}
                    aria-pressed={mealFilter === f}
                    onClick={() => {
                      setMealFilter(f);
                      setShelfPage(1);
                    }}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <span className="ks-toolbar-note">
                서랍 속 용기를 누르면 아래에서 수량을 조절해요.
              </span>
            </>
          )}
        </div>
        <div className="ks-storage-layout">
          <div
            className={
              "ks-cabinet " + (view === "meals" ? "ks-meal-cabinet" : "")
            }
          >
            <div className="ks-cabinet-head">
              <b>
                MyPrep{" "}
                <span>
                  {view === "ingredients" ? "FRESH PANTRY" : "PREP COLLECTION"}
                </span>
              </b>
              <span className="ks-light">
                ●{" "}
                <small>
                  {view === "ingredients"
                    ? "MY INGREDIENTS"
                    : "MY MEAL DRAWERS"}
                </small>
              </span>
            </div>
            {!pantryReady && view === "ingredients" ? (
              <div className="ks-loading">
                <LoaderCircle className="ks-spin" />
                냉장고를 열고 있어요…
              </div>
            ) : (
              shelfGroups.map((group, i) => (
                <div
                  className="ks-drawer"
                  key={view + "-" + currentShelf.page + "-" + group.label}
                >
                  <div className="ks-drawer-label">
                    <span>{String(i + 1).padStart(2, "0")}</span>
                    {group.label}
                    <small>
                      {group.rows.length}{" "}
                      {view === "ingredients" ? "품목" : "묶음"}
                    </small>
                  </div>
                  <div className="ks-display-grid">
                    {group.rows.map((row) => {
                      if (view === "ingredients") {
                        const item = row as Pantry;
                        return (
                          <button
                            key={item.item_id}
                            className={
                              "ks-ingredient " +
                              (selectedIngredient?.item_id === item.item_id
                                ? "is-selected"
                                : "")
                            }
                            aria-pressed={
                              selectedIngredient?.item_id === item.item_id
                            }
                            onClick={() => setIngredientId(item.item_id)}
                          >
                            <span
                              className={
                                "ks-food-mark tone-" +
                                pantryCategories.indexOf(item.category)
                              }
                            >
                              <FoodMark category={item.category} />
                            </span>
                            <b>{item.name}</b>
                            <span>
                              {item.quantity}
                              <small>{item.unit}</small>
                            </span>
                            <em>{item.location}</em>
                          </button>
                        );
                      }
                      const meal = row as Meal,
                        image = recipes.find(
                          (r) => r.id === meal.recipe_id,
                        )?.image;
                      return (
                        <button
                          key={meal.inventory_id}
                          className={
                            "ks-meal-box " +
                            (selectedMeal?.inventory_id === meal.inventory_id
                              ? "is-selected"
                              : "") +
                            (meal.remaining_quantity === 0 ? " is-empty" : "")
                          }
                          aria-pressed={
                            selectedMeal?.inventory_id === meal.inventory_id
                          }
                          onClick={() => setMealId(meal.inventory_id)}
                        >
                          <span className="ks-box-lid" />
                          <span className="ks-box-photo">
                            {image ? (
                              <img src={image} alt={meal.food_name} />
                            ) : (
                              <Utensils size={30} />
                            )}
                          </span>
                          <span className="ks-box-label">
                            <b>{meal.food_name}</b>
                            <span>
                              {meal.remaining_quantity}
                              <small>개 남음</small>
                            </span>
                            <em>{meal.made_date.slice(5).replace("-", ".")}</em>
                          </span>
                        </button>
                      );
                    })}
                    {!group.rows.length && (
                      <button
                        className="ks-empty-slot"
                        disabled={
                          view === "ingredients" ? disabled : busy || !ready
                        }
                        onClick={() =>
                          view === "ingredients"
                            ? openEntry("manual")
                            : onRegister()
                        }
                      >
                        <Plus size={20} />
                        <span>
                          {view === "ingredients"
                            ? "재료를 채워 주세요"
                            : "다음 한 끼를 위한 자리"}
                        </span>
                      </button>
                    )}
                  </div>
                  <div className="ks-drawer-handle" />
                </div>
              ))
            )}
            <div className="ks-shelf-pagination" aria-label="냉장고 페이지">
              <button
                aria-label="이전 냉장고 페이지"
                disabled={currentShelf.page <= 1}
                onClick={() => setShelfPage(currentShelf.page - 1)}
              >
                <ChevronLeft size={19} />
              </button>
              <span aria-live="polite">
                <b>{currentShelf.page}</b> / {currentShelf.pages}
                <small>
                  {view === "ingredients" ? filtered.length : meals.length}
                  {view === "ingredients" ? "품목" : "묶음"} · 한 페이지 6개
                </small>
              </span>
              <button
                aria-label="다음 냉장고 페이지"
                disabled={currentShelf.page >= currentShelf.pages}
                onClick={() => setShelfPage(currentShelf.page + 1)}
              >
                <ChevronRight size={19} />
              </button>
            </div>
            <div className="ks-cabinet-foot">
              {view === "ingredients"
                ? "A FRESH START FOR EVERY MEAL."
                : "PREPARED ONCE. ENJOYED EVERY DAY."}
            </div>
          </div>
          <aside
            className="ks-detail"
            aria-label={
              view === "ingredients"
                ? "선택한 식재료 관리"
                : "선택한 밀프렙 관리"
            }
          >
            <span className="eyebrow">
              {view === "ingredients"
                ? "FRESH FROM YOUR GROCERY"
                : "YOUR NEXT MEAL, READY."}
            </span>
            {view === "ingredients" ? (
              selectedIngredient ? (
                <>
                  <span className="ks-detail-kind">
                    {selectedIngredient.category}
                  </span>
                  <h2>{selectedIngredient.name}</h2>
                  <p>필요한 만큼 꺼내 쓰고 남은 수량을 기록해요.</p>
                  <div className="ks-detail-facts">
                    <div>
                      <span>구입 날짜</span>
                      <b>
                        {selectedIngredient.purchased_at.replaceAll("-", ".")}
                      </b>
                    </div>
                    <div>
                      <span>등록 방법</span>
                      <b>
                        {selectedIngredient.source === "receipt"
                          ? "영수증에서 담음"
                          : "직접 담음"}
                      </b>
                    </div>
                    {selectedIngredient.receipt_code && (
                      <div>
                        <span>영수증 번호</span>
                        <b>{selectedIngredient.receipt_code}</b>
                      </div>
                    )}
                  </div>
                  <div className="ks-quantity">
                    <span>지금 냉장고에</span>
                    <b>
                      {selectedIngredient.quantity}
                      <small>{selectedIngredient.unit}</small>
                    </b>
                  </div>
                  <div className="ks-counter">
                    <button
                      aria-label={selectedIngredient.name + " 한 단위 사용"}
                      disabled={disabled || selectedIngredient.quantity === 0}
                      onClick={() =>
                        pantryAction({
                          action: "adjust",
                          id: selectedIngredient.item_id,
                          delta: -1,
                        })
                      }
                    >
                      <Minus size={20} />
                    </button>
                    <span>1{selectedIngredient.unit}씩 조절</span>
                    <button
                      aria-label={selectedIngredient.name + " 한 단위 추가"}
                      disabled={disabled || selectedIngredient.quantity >= 999}
                      onClick={() =>
                        pantryAction({
                          action: "adjust",
                          id: selectedIngredient.item_id,
                          delta: 1,
                        })
                      }
                    >
                      <Plus size={20} />
                    </button>
                  </div>
                  <small className="ks-help">
                    수량이 0이 되면 진열장에서 빠져요.
                  </small>
                </>
              ) : (
                <>
                  <h2>
                    장 봐온 재료부터
                    <br />
                    여기 챙겨둘까요?
                  </h2>
                  <p>
                    {query || category !== "전체"
                      ? "찾는 재료가 없어요. 다른 이름이나 분류로 찾아보세요."
                      : "영수증 사진 한 장으로 장 본 재료를 확인하고 냉장고에 담아 보세요."}
                  </p>
                  <button
                    className="btn primary"
                    disabled={disabled}
                    onClick={() => openEntry("receipt")}
                  >
                    <ReceiptText size={17} />
                    영수증으로 담기
                    <ArrowUpRight size={17} />
                  </button>
                  <button
                    className="ks-text-button"
                    disabled={disabled}
                    onClick={() => openEntry("manual")}
                  >
                    직접 입력해서 담기
                    <ChevronRight size={15} />
                  </button>
                </>
              )
            ) : selectedMeal ? (
              <>
                <div className="ks-meal-progress">
                  <span>
                    {selectedMeal.remaining_quantity
                      ? "아직 든든하게 남아 있어요."
                      : "한 묶음, 맛있게 비웠네요."}
                  </span>
                  <div>
                    <b>
                      {selectedMeal.remaining_quantity}
                      <small> / {selectedMeal.initial_quantity}개</small>
                    </b>
                    <strong>
                      {Math.round(
                        ((selectedMeal.initial_quantity -
                          selectedMeal.remaining_quantity) /
                          selectedMeal.initial_quantity) *
                          100,
                      )}
                      <small>% 먹었어요</small>
                    </strong>
                  </div>
                  <div className="ks-meal-progress-track">
                    <i
                      style={{
                        width:
                          ((selectedMeal.initial_quantity -
                            selectedMeal.remaining_quantity) /
                            selectedMeal.initial_quantity) *
                            100 +
                          "%",
                      }}
                    />
                  </div>
                </div>
                <span className="ks-detail-kind">MY PREP COLLECTION</span>
                <h2>{selectedMeal.food_name}</h2>
                <p>한 끼 꺼냈다면 한 개씩. 오늘의 수량을 맞춰 주세요.</p>
                <div className="ks-detail-facts">
                  <div>
                    <span>만든 날짜</span>
                    <b>{selectedMeal.made_date.replaceAll("-", ".")}</b>
                  </div>
                </div>
                <div className="ks-meal-actions">
                  <button
                    className="btn primary"
                    disabled={
                      busy || !ready || selectedMeal.remaining_quantity === 0
                    }
                    onClick={() =>
                      onMutate(
                        { action: "consume", id: selectedMeal.inventory_id },
                        "한 개를 꺼내 먹었어요. 맛있게 드세요!",
                      )
                    }
                  >
                    <Minus size={18} />한 개 먹었어요
                  </button>
                  <button
                    className="ks-undo"
                    disabled={
                      busy ||
                      !ready ||
                      selectedMeal.remaining_quantity >=
                        selectedMeal.initial_quantity
                    }
                    onClick={() =>
                      onMutate(
                        { action: "restore", id: selectedMeal.inventory_id },
                        "한 개를 되돌렸어요.",
                      )
                    }
                    aria-label="밀프렙 한 개 되돌리기"
                  >
                    <RotateCcw size={19} />
                  </button>
                </div>
                <button
                  className="ks-text-button"
                  disabled={busy || !ready}
                  onClick={onRegister}
                >
                  <Plus size={16} />
                  새로 만든 밀프렙 등록
                </button>
              </>
            ) : (
              <>
                <h2>
                  {mealFilter === "모두 먹음"
                    ? "아직 비운 서랍이 없어요."
                    : "이번 주 먹을 것, 챙겨둘까요?"}
                </h2>
                <p>
                  완성한 밀프렙을 등록하면 서랍에 용기가 놓여요. 용기를 골라
                  수량을 관리해 보세요.
                </p>
                <button
                  className="btn primary"
                  disabled={busy || !ready}
                  onClick={onRegister}
                >
                  <Plus size={17} />
                  밀프렙 등록
                </button>
              </>
            )}
            <div className="ks-side-note">
              <span>01 재료를 담고</span>
              <span>02 요리하고</span>
              <span>03 한 끼씩 즐겨요</span>
            </div>
          </aside>
        </div>
        <p className="ks-storage-note">
          {userId
            ? "내 계정에 저장돼요."
            : "로그인 전 체험 데이터는 현재 브라우저에 저장돼요."}{" "}
          보관 위치와 날짜는 기록용이며 섭취 가능 여부를 판단하지 않아요.
        </p>
      </section>
      <dialog
        ref={modal}
        className="ks-entry-dialog"
        onCancel={(e) => {
          if (ocrBusy || pending) e.preventDefault();
          else setEntry(null);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) closeEntry();
        }}
      >
        <div className="ks-entry-head">
          <div>
            <span className="eyebrow">
              {entry === "receipt"
                ? "FROM RECEIPT TO FRIDGE"
                : "A LITTLE MORE IN YOUR FRIDGE"}
            </span>
            <h2>
              {entry === "receipt"
                ? "장 본 재료, 한 번에 담아요."
                : "식재료 직접 담기"}
            </h2>
          </div>
          <button
            className="ks-close"
            aria-label="식재료 등록 닫기"
            disabled={ocrBusy || pending}
            onClick={closeEntry}
          >
            <X size={22} />
          </button>
        </div>
        {entry === "receipt" && (
          <>
            <div className="ks-receipt-upload">
              <div>
                <ReceiptText size={31} />
                <b>영수증 전체가 보이게 찍어 주세요.</b>
                <p>
                  사진에서 품목을 읽어 드려요. 담기 전에 이름과 수량을 확인해
                  주세요.
                </p>
                <div className="ks-upload-actions">
                  <button
                    className="btn primary"
                    disabled={ocrBusy || pending}
                    onClick={() => fileInput.current?.click()}
                  >
                    {ocrBusy ? (
                      <LoaderCircle className="ks-spin" size={16} />
                    ) : (
                      <Camera size={16} />
                    )}{" "}
                    {ocrBusy ? "영수증 읽는 중…" : "사진 촬영 · 선택"}
                  </button>
                  <button
                    className="btn outline"
                    disabled={ocrBusy || pending}
                    onClick={() => {
                      setReceiptText(
                        "양파 2,980 1 2,980\n당근 1,500 2 3,000\n우유 2,800 1 2,800\n닭가슴살 5,900 1 5,900",
                      );
                      setItems([
                        receiptItem("양파"),
                        receiptItem("당근", 2),
                        receiptItem("우유"),
                        receiptItem("닭가슴살"),
                      ]);
                      setBatchId(uid());
                      setScanNote(
                        "직접 불러온 예시 품목이에요. 실제 구입한 식재료로 수정해 주세요.",
                      );
                    }}
                  >
                    예시로 체험
                  </button>
                </div>
                {ocrBusy && (
                  <div className="ks-ocr-progress" role="status">
                    <span style={{ width: Math.max(5, ocrProgress) + "%" }} />
                    {ocrProgress > 0 ? ocrProgress + "%" : "인식 준비 중…"}
                  </div>
                )}
              </div>
              {photo && <img src={photo} alt="선택한 영수증 사진" />}
            </div>
            <input
              ref={fileInput}
              className="ks-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={(e) => {
                readReceipt(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <details className="ks-receipt-extra">
              <summary>
                <ScanBarcode size={16} />
                바코드 · 영수증 번호로 등록할 수 있나요?
              </summary>
              <p>
                마트 연동 전에는 바코드만으로 구매 품목을 가져올 수 없어요.
                번호를 기록하고 영수증 전체 사진으로 재료를 읽어 주세요.
              </p>
              <div className="ks-barcode-fields">
                <input
                  aria-label="영수증 번호"
                  placeholder="영수증 번호 (선택)"
                  maxLength={100}
                  value={receiptCode}
                  disabled={ocrBusy || pending}
                  onChange={(e) => setReceiptCode(e.target.value)}
                />
                <button
                  className="btn outline"
                  disabled={ocrBusy || pending}
                  onClick={() => barcodeInput.current?.click()}
                >
                  <ScanBarcode size={16} />
                  바코드 사진 읽기
                </button>
              </div>
              <input
                ref={barcodeInput}
                className="ks-file-input"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  readBarcode(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </details>
            <details className="ks-receipt-extra">
              <summary>인식한 영수증 글자 확인 · 직접 붙여 넣기</summary>
              <textarea
                aria-label="영수증 글자"
                value={receiptText}
                disabled={ocrBusy || pending}
                onChange={(e) => setReceiptText(e.target.value)}
                placeholder={"양파 2,980 1 2,980\n당근 1,500 2 3,000"}
              />
              <button
                className="btn outline"
                disabled={ocrBusy || pending || !receiptText.trim()}
                onClick={() => {
                  setItems(parseReceipt(receiptText));
                  setBatchId(uid());
                  setEntryError("");
                }}
              >
                글자에서 품목 다시 읽기
              </button>
            </details>
          </>
        )}
        {scanNote && (
          <p className="ks-scan-note" role="status">
            {scanNote}
          </p>
        )}
        <div className="ks-review-heading">
          <div>
            <h3>
              {entry === "receipt"
                ? "담을 품목을 확인해 주세요"
                : "냉장고에 무엇을 넣을까요?"}
            </h3>
            <p>수량은 개·봉·팩 등 실제 보관하는 단위로 입력해 주세요.</p>
          </div>
          <label>
            구입 날짜
            <input
              aria-label="식재료 구입 날짜"
              type="date"
              min="2000-01-01"
              max={dateNow()}
              value={purchaseDate}
              disabled={ocrBusy || pending}
              onChange={(e) => setPurchaseDate(e.target.value)}
            />
          </label>
        </div>
        <div className="ks-review-list">
          {items.map((item, index) => (
            <div
              key={index}
              className={
                "ks-review-row " + (!item.selected ? "is-excluded" : "")
              }
            >
              <input
                type="checkbox"
                aria-label={"품목 " + (index + 1) + " 담기"}
                checked={item.selected}
                disabled={ocrBusy || pending}
                onChange={(e) =>
                  updateItem(index, { selected: e.target.checked })
                }
              />
              <label className="ks-review-name">
                품목명
                <input
                  aria-label={"품목 " + (index + 1) + " 이름"}
                  maxLength={100}
                  value={item.name}
                  placeholder="예: 양파"
                  disabled={ocrBusy || pending}
                  onChange={(e) => updateItem(index, { name: e.target.value })}
                />
              </label>
              <label>
                수량
                <input
                  aria-label={"품목 " + (index + 1) + " 수량"}
                  type="number"
                  min="1"
                  max="999"
                  step="1"
                  value={item.quantity || ""}
                  disabled={ocrBusy || pending}
                  onChange={(e) =>
                    updateItem(index, { quantity: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                단위
                <select
                  aria-label={"품목 " + (index + 1) + " 단위"}
                  value={item.unit}
                  disabled={ocrBusy || pending}
                  onChange={(e) => updateItem(index, { unit: e.target.value })}
                >
                  {["개", "봉", "팩", "병", "통", "묶음", "판", "캔", "kg"].map(
                    (unit) => (
                      <option key={unit}>{unit}</option>
                    ),
                  )}
                </select>
              </label>
              <label>
                분류
                <select
                  aria-label={"품목 " + (index + 1) + " 분류"}
                  value={item.category}
                  disabled={ocrBusy || pending}
                  onChange={(e) =>
                    updateItem(index, { category: e.target.value })
                  }
                >
                  {pantryCategories.map((cat) => (
                    <option key={cat}>{cat}</option>
                  ))}
                </select>
              </label>
              <label>
                보관
                <select
                  aria-label={"품목 " + (index + 1) + " 보관"}
                  value={item.location}
                  disabled={ocrBusy || pending}
                  onChange={(e) =>
                    updateItem(index, { location: e.target.value })
                  }
                >
                  {["냉장", "냉동", "실온"].map((loc) => (
                    <option key={loc}>{loc}</option>
                  ))}
                </select>
              </label>
              <button
                className="ks-remove-row"
                aria-label={"품목 " + (index + 1) + " 삭제"}
                disabled={ocrBusy || pending}
                onClick={() =>
                  setItems((rows) => rows.filter((_, i) => i !== index))
                }
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          {!items.length && (
            <div className="ks-review-empty">
              {ocrBusy
                ? "영수증에서 품목을 읽고 있어요."
                : "사진을 읽거나 아래에서 품목을 직접 추가해 주세요."}
            </div>
          )}
        </div>
        <button
          className="ks-text-button ks-add-row"
          disabled={items.length >= 50 || ocrBusy || pending}
          onClick={() => setItems((rows) => [...rows, receiptItem("")])}
        >
          <Plus size={16} />
          품목 추가
        </button>
        {entryError && (
          <p role="alert" className="ks-error">
            {entryError}
          </p>
        )}
        <div className="ks-entry-footer">
          <span>
            {items.filter((x) => x.selected).length}개 품목 선택 · 사진은
            기기에서 인식해요.
          </span>
          <button
            className="btn primary"
            disabled={disabled || ocrBusy || !items.some((x) => x.selected)}
            onClick={saveItems}
          >
            {pending ? (
              <LoaderCircle className="ks-spin" size={17} />
            ) : (
              <Check size={17} />
            )}
            선택한 재료 냉장고에 담기
            <ArrowRight size={17} />
          </button>
        </div>
      </dialog>
      {notice && (
        <div className="ks-toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}
