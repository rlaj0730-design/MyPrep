"use client";
import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  Home,
  Sparkles,
  UserRound,
  ArrowUpRight,
  ArrowRight,
  Plus,
  Minus,
  Search,
  Heart,
  Clock,
  Leaf,
  Snowflake,
  ChefHat,
  Utensils,
  Users,
  ShoppingBasket,
  Check,
  X,
  ChevronRight,
  MessageCircle,
  Camera,
  LogOut,
  BookOpen,
  Grid2X2,
  RotateCcw,
  CheckCircle2,
  Package,
  SlidersHorizontal,
  ArrowDown,
  LoaderCircle,
} from "lucide-react";
import Brand from "../src/components/Brand";
import CuisineIcon, { cuisines } from "../src/components/CuisineIcon";
import { swipeCategory } from "../src/lib/category-swipe";
import {
  getRecipeSubcategories,
  recipeSubcategory,
} from "../src/lib/recipe-categories";
import AppTabIcon from "../src/components/AppTabIcon";
import HomeShowcase from "../src/components/HomeShowcase";
import MenuSearch from "../src/components/MenuSearch";
import RecipeNotebook from "../src/components/RecipeNotebook";
import { readJsonResponse } from "../src/lib/api-response";
import MyPrepLogoutButton from "../src/components/MyPrepLogoutButton";
import DbRecipeNotebook from "../src/components/DbRecipeNotebook";
import IngredientCamera from "../src/components/IngredientCamera";
import CommunityBoard from "../src/components/CommunityBoard";
import CommunityArticle from "../src/components/CommunityArticle";
import KitchenIntro from "../src/components/KitchenIntro";
import "../src/components/refined-theme.css";
import "../src/components/mobile-app.css";
import "../src/components/accessibility-refresh.css";
import "../src/components/ui-consistency.css";
import {
  communityCategories,
  boardCategory,
  type CommunityPost,
} from "../src/lib/community";
import { recipes, level, type Recipe } from "../src/lib/recipes";
const API_ORIGIN = "/api/mobile-backend";
const imgSrc = (u?: string | null) =>
  !u ? "" : /^https?:\/\//.test(u) ? u : API_ORIGIN + u;
type Inv = {
  inventory_id: string;
  recipe_id: number | null;
  food_name: string;
  made_date: string;
  initial_quantity: number;
  remaining_quantity: number;
  created_at: string;
};
type Post = CommunityPost;
type State = {
  user: null | { id: string; name: string; email: string };
  inventory: Inv[];
  favorites: number[];
  hidden: number[];
  cooked: number[];
  posts: Post[];
  comments: any[];
  likes: any[];
  viewedPosts?: string[];
};
const empty: State = {
  user: null,
  inventory: [],
  favorites: [],
  hidden: [],
  cooked: [],
  posts: [],
  comments: [],
  likes: [],
};
function demoState(): State {
  return {
    ...empty,
    inventory: [
      {
        inventory_id: "demo-1",
        recipe_id: 2,
        food_name: "돼지고기 채소 볶음밥",
        made_date: "2026-10-24",
        initial_quantity: 5,
        remaining_quantity: 5,
        created_at: "2026-10-24",
      },
      {
        inventory_id: "demo-2",
        recipe_id: 1,
        food_name: "닭가슴살 채소 카레",
        made_date: "2026-10-22",
        initial_quantity: 4,
        remaining_quantity: 3,
        created_at: "2026-10-22",
      },
    ],
    posts: [
      {
        post_id: "sample-1",
        title: "일요일 한 시간, 평일 점심이 달라졌어요",
        content:
          "메뉴를 정하고 재료부터 준비하니 훨씬 편했어요. 만든 날짜를 적어 두고 한 개씩 꺼내 먹는 습관도 생겼습니다.\n\n이 게시글은 기능 설명을 위한 시연용 이야기입니다.",
        category: "후기",
        author: "프렙 메이트",
        created_at: "2026-10-25",
      },
    ],
  };
}
import MyPrepPage from "../src/components/MyPrepPage";
import AccountEntry from "../src/components/AccountEntry";
import "../src/components/header-account.css";
export default function App() {
  const [accountMode, setAccountMode] = useState<"login" | "register" | null>(null);
  function closeHeaderAccount() {
    setAccountMode(null);
    const url = new URL(location.href);
    url.searchParams.delete("account");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  }
  function openHeaderAccount() {
    setAccountMode("login");
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  const [page, setPage] = useState("home"),
    [data, setData] = useState<State>(empty),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [toast, setToast] = useState("");
  const lock = useRef(false);

  type DbRecipeRow = {
    recipe_id: number | string;
    recipe_name: string;
    cuisine: string | null;
    sub_cuisine: string | null;
    total_time_min: number | null;
    difficulty?: string | null;
    description?: string | null;
    image_url?: string | null;
  };

  const [dbRecipes, setDbRecipes] = useState<DbRecipeRow[]>([]);
  // 화면에 보여줄 레시피 개수
  const [displayCount, setDisplayCount] = useState(10);
  // 스크롤 감지용 요소
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const [selectedDbRecipe, setSelectedDbRecipe] = useState<DbRecipeRow | null>(null);
  const [dbRecipeStatus, setDbRecipeStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [lensRecipe, setLensRecipe] = useState<DbRecipeRow | null>(null);
  const [dbFrom, setDbFrom] = useState<"camera" | "home">("camera");
  useEffect(() => {    

    const controller = new AbortController();
    setDbRecipeStatus("loading");

    async function loadRecipes() {
      try {
        const response = await fetch("/api/mobile-backend/api/recipe", {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const rows: unknown = await response.json();
        if (!Array.isArray(rows))
          throw new Error("레시피 목록 형식이 올바르지 않습니다.");
        if (controller.signal.aborted) return;

        setDbRecipes(rows);
        setDbRecipeStatus("ready");
      } catch {
        if (!controller.signal.aborted) setDbRecipeStatus("error");
      }
    }

    void loadRecipes();
    return () => controller.abort();
  }, []);

  const [month, setMonth] = useState(10);
  const [lensStage, setLensStage] = useState<"start" | "review" | "result">("start");
  const [lensBackTick, setLensBackTick] = useState(0);
  const [lensKey, setLensKey] = useState(0);

  const [recentRecipes, setRecentRecipes] = useState<number[]>([]);
  useEffect(() => {
    try {
      const value = JSON.parse(
        localStorage.getItem("myprep-recent-recipes") || "[]",
      );
      if (Array.isArray(value))
        setRecentRecipes(
          value.filter((n) => typeof n === "number").slice(0, 30),
        );
    } catch {}
  }, []);
  const [theme, setTheme] = useState("light");
  useEffect(() => {
    try {
      setTheme(
        localStorage.getItem("myprep-theme") === "dark" ? "dark" : "light",
      );
    } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  function changeTheme(value: string) {
    setTheme(value);
    try {
      localStorage.setItem("myprep-theme", value);
    } catch {}
  }
  const [recipeOrigin, setRecipeOrigin] = useState("recipes");
  const [searchOrigin, setSearchOrigin] = useState("home"),
    [searchInitial, setSearchInitial] = useState("");
  function openSearch(initial = "") {
    setSearchOrigin(
      page === "search" ? "home" : location.hash.slice(1) || "home",
    );
    setSearchInitial(initial);
    go("search");
  }
  const [editingPost, setEditingPost] = useState<Post | null>(null),
    [removePhoto, setRemovePhoto] = useState(false);
  const [communityCategory, setCommunityCategory] = useState("전체글");
  const countedPosts = useRef(new Set<string>());
  const [catalogSearch, setCatalogSearch] = useState(""),
    [catalogCategory, setCatalogCategory] = useState(""),
    [catalogSubtype, setCatalogSubtype] = useState("");
  // 카테고리, 소분류, 검색어가 변경되면 처음 10개부터
  useEffect(() => {
    setDisplayCount(10);
  }, [catalogCategory, catalogSubtype, catalogSearch]);  
  // 화면 아래에 도달하면 레시피 10개 추가
  useEffect(() => {
    const target = loadMoreRef.current;

    if (!target || page !== "recipes") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setDisplayCount((prev) => prev + 10);
        }
      },
      {
        rootMargin: "200px",
      }
    );

    observer.observe(target);

    return () => observer.disconnect();
  }, [page, catalogCategory, catalogSubtype, catalogSearch, dbRecipeStatus]);
  const categoryGesture = useRef<{ x: number; y: number; id: number } | null>(
      null,
    ),
    categoryTouch = useRef<{ x: number; y: number; id: number } | null>(null),
    suppressCategoryClick = useRef(false);
  const categoryIcons = useRef<HTMLElement | null>(null);
  useEffect(() => {
    categoryIcons.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "smooth",
      });
  }, [catalogCategory]);
  const [recipeEntry, setRecipeEntry] = useState<"ingredients" | "cooking">(
    "cooking",
  );
  const [modal, setModal] = useState<"recipe" | "write" | "help" | null>(null),
    [active, setActive] = useState<Recipe>(recipes[0]),
    [meals, setMeals] = useState(3),
    [checked, setChecked] = useState<number[]>([]),
    [postId, setPostId] = useState(""),
    [attachment, setAttachment] = useState<File | null>(null),
    [preview, setPreview] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const notify = (t: string) => {
    setToast(t);
  };
  useEffect(() => {
    if (!toast) return;
    let timer = setTimeout(() => setToast(""), 3200);
    return () => clearTimeout(timer);
  }, [toast]);
  const [communityError, setCommunityError] = useState("");
  const postSubmitLock = useRef(false);
  const communityActions = new Set([
    "post", "post_edit", "post_delete", "comment",
    "comment_edit", "comment_delete", "like", "view",
  ]);

  async function refresh() {
    const [serviceResult, communityResult, profileResult] = await Promise.allSettled([
      fetch("/api/service", { cache: "no-store" }).then(async (response) => {
        const payload: unknown = await readJsonResponse(response,"계정 정보");
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
          throw Error("계정 응답을 확인할 수 없어요.");
        }
        const value = payload as Partial<State> & { error?: unknown };
        if (!response.ok) throw Error(typeof value.error === "string" ? value.error : "데이터를 불러올 수 없습니다.");
        if (!("user" in value) || !Array.isArray(value.inventory) ||
            !Array.isArray(value.favorites) || !Array.isArray(value.hidden) ||
            !Array.isArray(value.cooked)) {
          throw Error("계정 응답을 확인할 수 없어요.");
        }
        return value as State;
      }),
      fetch("/api/mysql-community", { cache: "no-store" }).then(async (response) => {
        const payload: unknown = await readJsonResponse(response,"커뮤니티");
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
          throw Error("커뮤니티 응답을 확인할 수 없어요.");
        }
        const value = payload as {
          error?: unknown;
          posts: State["posts"];
          comments: State["comments"];
          likes: State["likes"];
        };
        if (!response.ok) throw Error(typeof value.error === "string" ? value.error : "커뮤니티를 불러오지 못했어요.");
        if (!value || !Array.isArray(value.posts) || !Array.isArray(value.comments) || !Array.isArray(value.likes)) {
          throw Error("커뮤니티 응답을 확인할 수 없어요.");
        }
        return value;
      }),
      fetch("/api/profile", { cache: "no-store" }).then(async (response) => {
        const payload: unknown = await readJsonResponse(response,"프로필");
        if (!response.ok || !payload || typeof payload !== "object" ||
            !("name" in payload) ||
            !(payload.name === null || typeof payload.name === "string")) {
          throw Error("프로필 이름을 불러오지 못했어요.");
        }
        return payload.name;
      }),
    ]);
    if (serviceResult.status === "rejected") throw serviceResult.reason;
    let d = serviceResult.value;
    if (d.user && profileResult.status === "fulfilled" && profileResult.value) {
      d = { ...d, user: { ...d.user, name: profileResult.value } };
    }
    let next: State;
    if (d.user) next = d;
    else {
      try {
        const s = JSON.parse(localStorage.getItem("myprep-scenario-demo-v2") || "null");
        next = s ? { ...demoState(), ...s, user: null } : demoState();
      } catch { next = demoState(); }
    }
    if (communityResult.status === "fulfilled") {
      const community = communityResult.value;
      next = { ...next, posts: community.posts, comments: community.comments, likes: community.likes };
      setCommunityError("");
    } else {
      // 다른 저장소의 글을 섞어서 보여 주거나 잘못 수정하지 않는다.
      next = { ...next, posts: [], comments: [], likes: [] };
      setCommunityError(communityResult.reason?.message || "커뮤니티를 불러오지 못했어요.");
    }
    setData(next);
    setLoaded(true);
    setError("");
  }
  useEffect(() => {
    setMonth(
      Number(
        new Intl.DateTimeFormat("en-US", {
          month: "numeric",
          timeZone: "Asia/Seoul",
        }).format(new Date()),
      ),
    );
    refresh().catch((e) => {
      setError(e.message);
      setLoaded(true);
    });
  }, []);
  useEffect(() => {
    const initialAccount = new URLSearchParams(location.search).get("account");
    if (initialAccount === "login" || initialAccount === "register") {
      setAccountMode(initialAccount);
    }
    const onHash = () => {
      const p = location.hash.slice(1) || "home";
      if (p.startsWith("community/post/")) {
        try {
          setPostId(decodeURIComponent(p.slice("community/post/".length)));
          setPage("post");
          return;
        } catch {
          setPage("community");
          return;
        }
      }
      if (p === "recipes" || p.startsWith("recipes/")) {
        let kind = "";
        try {
          kind = decodeURIComponent(p.slice(8));
        } catch {}
        setCatalogCategory(cuisines.includes(kind as any) ? kind : "");
        setCatalogSearch("");
        setCatalogSubtype("");
        setPage("recipes");
        return;
      }
      if (p.startsWith("recipe/")) {
        const r = recipes.find((r) => r.id === Number(p.split("/")[1]));
        if (r) {
          setActive(r);
          setMeals(3);
          setChecked([]);
          setPage("recipe");
          return;
        }
      }
      if (p.startsWith("favorites/")) {
        setPage("favorites");
        return;
      }
      setPage(
        p === "freezer"
          ? "camera"
          : [
                "home",
                "recipes",
                "camera",
                "community",
                "favorites",
                "search",
              ].includes(p)
            ? p
            : "home",
      );
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    if (modal && !dialog.current?.open) dialog.current?.showModal();
    if (!modal && dialog.current?.open) dialog.current?.close();
  }, [modal]);
  useEffect(() => {
    if (!attachment) {
      setPreview("");
      return;
    }
    const u = URL.createObjectURL(attachment);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [attachment]);
  function openWrite() {
    if (!data.user) {
      notify("로그인 후 글을 작성할 수 있어요.");
      go("favorites");
      return;
    }
    setEditingPost(null);
    setRemovePhoto(false);
    setAttachment(null);
    setModal("write");
  }
  function openPost(p: Post) {
    setPostId(p.post_id);
    go("community/post/" + encodeURIComponent(p.post_id));
    setPage("post");
  }
  function openCategory(kind: string) {
    location.hash = kind ? "recipes/" + encodeURIComponent(kind) : "recipes";
    setCatalogCategory(kind);
    setCatalogSearch("");
    setCatalogSubtype("");
    setPage("recipes");
    window.scrollTo({ top: 0, behavior: "instant" });
    setSelectedDbRecipe(null);
  }
  function finishCategorySwipe(dx: number, dy: number) {
    const next = swipeCategory(catalogCategory, ["", ...cuisines], dx, dy);
    if (next === catalogCategory) return;
    suppressCategoryClick.current = true;
    openCategory(next);
  }
  function endCategoryGesture(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "touch") return;
    const start = categoryGesture.current;
    categoryGesture.current = null;
    if (start && e.pointerId === start.id)
      finishCategorySwipe(e.clientX - start.x, e.clientY - start.y);
  }
  function startCategoryTouch(e: React.TouchEvent<HTMLElement>) {
    suppressCategoryClick.current = false;
    categoryTouch.current = null;
    if (
      e.touches.length !== 1 ||
      (e.target as HTMLElement).closest(
        "input,textarea,select,.app-cuisine-picker,.app-subcategory-tabs",
      )
    )
      return;
    const t = e.touches[0];
    categoryTouch.current = { id: t.identifier, x: t.clientX, y: t.clientY };
  }
  function endCategoryTouch(e: React.TouchEvent<HTMLElement>) {
    const start = categoryTouch.current;
    categoryTouch.current = null;
    if (!start || e.touches.length) return;
    const touch = Array.from(e.changedTouches).find(
      (t) => t.identifier === start.id,
    );
    if (touch)
      finishCategorySwipe(touch.clientX - start.x, touch.clientY - start.y);
  }
  function goBack() {
    if (page === "lensrecipe") {
      setPage(dbFrom);               // 푸드렌즈 추천 결과로 (화면 상태가 그대로 남아 있어요)
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    if (page === "camera" && lensStage === "result") {
      setLensBackTick((t) => t + 1);   // 재료 수정하기와 같은 동작
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (page === "camera" && lensStage === "review") {
      setLensKey((k) => k + 1);        // 첫 화면으로
      setLensStage("start");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (page === "recipe" && recipeOrigin === "camera") {
      if ((history.state?.myprepDepth || 0) > 0) history.back();   // 푸드렌즈 추천 결과로
      else go("camera");
      return;
    }
  
    if (page === "recipes") {
      go("home");
      return;
    }
    if ((history.state?.myprepDepth || 0) > 0) history.back();
    else go("home");
  }
  useEffect(() => {
    let depth = 0;
    history.replaceState({ ...history.state, myprepDepth: 0 }, "");
    const mark = () => {
      if (typeof history.state?.myprepDepth === "number")
        depth = history.state.myprepDepth;
      else history.replaceState({ ...history.state, myprepDepth: ++depth }, "");
    };
    window.addEventListener("hashchange", mark);
    return () => window.removeEventListener("hashchange", mark);
  }, []);
  function go(p: string) {
    if (accountMode) closeHeaderAccount();
    location.hash = p;
    setPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function localAction(b: any) {
    const n = structuredClone(data),
      now = new Date().toISOString();
    if (b.action === "inventory_create")
      n.inventory.unshift({
        inventory_id:
          globalThis.crypto?.randomUUID?.() ||
          "demo-" +
            Date.now().toString(36) +
            "-" +
            Math.random().toString(36).slice(2),
        recipe_id: b.recipe_id,
        food_name: b.food_name,
        made_date: b.made_date,
        initial_quantity: b.quantity,
        remaining_quantity: b.quantity,
        created_at: now,
      });
    if (["consume", "restore"].includes(b.action)) {
      const row = n.inventory.find((x) => x.inventory_id === b.id);
      if (row)
        row.remaining_quantity = Math.max(
          0,
          Math.min(
            row.initial_quantity,
            row.remaining_quantity + (b.action === "consume" ? -1 : 1),
          ),
        );
    }
    if (b.action === "hidden")
      n.hidden = b.saved
        ? [...new Set([...n.hidden, b.recipe_id])]
        : n.hidden.filter((x) => x !== b.recipe_id);
    if (b.action === "cooked")
      n.cooked = b.saved
        ? [...new Set([...n.cooked, b.recipe_id])]
        : n.cooked.filter((x) => x !== b.recipe_id);
    if (b.action === "cooked" && b.saved)
      n.favorites = n.favorites.filter((x) => x !== b.recipe_id);
    if (b.action === "favorite")
      n.favorites = b.saved
        ? [...new Set([...n.favorites, b.recipe_id])]
        : n.favorites.filter((x) => x !== b.recipe_id);
    if (b.action === "post")
      n.posts.unshift({
        post_id:
          globalThis.crypto?.randomUUID?.() ||
          "demo-" +
            Date.now().toString(36) +
            "-" +
            Math.random().toString(36).slice(2),
        author: "나 (체험)",
        mine: true,
        title: b.title,
        content: b.content,
        category: b.category,
        photo_id: b.photo_id,
        created_at: now,
      });
    if (b.action === "post_edit") {
      const p = n.posts.find((p) => p.post_id === b.post_id && p.mine);
      if (!p) throw Error("본인이 작성한 글만 수정할 수 있어요.");
      Object.assign(p, {
        title: b.title,
        content: b.content,
        category: b.category,
        photo_id: b.photo_id,
      });
    }
    if (b.action === "post_delete") {
      const p = n.posts.find((p) => p.post_id === b.post_id && p.mine);
      if (!p) throw Error("본인이 작성한 글만 삭제할 수 있어요.");
      n.posts = n.posts.filter((p) => p.post_id !== b.post_id);
      n.comments = n.comments.filter((c) => c.post_id !== b.post_id);
      n.likes = n.likes.filter((l) => l.post_id !== b.post_id);
      n.viewedPosts = n.viewedPosts?.filter((id) => id !== b.post_id);
    }
    if (b.action === "view" && !n.viewedPosts?.includes(b.post_id)) {
      const p = n.posts.find((p) => p.post_id === b.post_id);
      if (p) {
        p.view_count = (p.view_count || 0) + 1;
        n.viewedPosts = [...(n.viewedPosts || []), b.post_id];
      }
    }
    if (b.action === "comment")
      n.comments.push({
        comment_id:
          globalThis.crypto?.randomUUID?.() ||
          "demo-" +
            Date.now().toString(36) +
            "-" +
            Math.random().toString(36).slice(2),
        post_id: b.post_id,
        author: "나 (체험)",
        mine: true,
        content: b.content,
        created_at: now,
      });
    if (b.action === "comment_edit") {
      const c = n.comments.find((c) => c.comment_id === b.comment_id && c.mine);
      if (!c) throw Error("본인이 쓴 댓글만 수정할 수 있어요.");
      c.content = b.content;
    }
    if (b.action === "comment_delete") {
      const c = n.comments.find((c) => c.comment_id === b.comment_id && c.mine);
      if (!c) throw Error("본인이 쓴 댓글만 삭제할 수 있어요.");
      n.comments = n.comments.filter((c) => c.comment_id !== b.comment_id);
    }
    if (b.action === "like") {
      let row = n.likes.find((x) => x.post_id === b.post_id);
      if (!row) {
        row = { post_id: b.post_id, count: 0, mine: 0 };
        n.likes.push(row);
      }
      if (!!row.mine !== b.liked) {
        row.count += b.liked ? 1 : -1;
        row.mine = b.liked ? 1 : 0;
      }
    }
    localStorage.setItem("myprep-scenario-demo-v2", JSON.stringify(n));
    setData(n);
  }
  async function mutate(b: any, message: string) {
    if (lock.current || !loaded || error) return false;
    lock.current = true;
    setBusy(true);
    try {
      const communityRequest = communityActions.has(b.action);
      if (communityRequest && communityError) throw Error(communityError);
      if (communityRequest && b.action !== "view" && !data.user) {
        throw Error("로그인 후 이용할 수 있어요.");
      }
      if (communityRequest || data.user) {
        const r = await fetch(communityRequest ? "/api/mysql-community" : "/api/service", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(b),
        });
        const d = (await r.json()) as any;
        if (!r.ok) throw Error(d.error || "요청을 처리하지 못했어요.");
        if (communityRequest && d.success !== true) throw Error("처리 결과를 확인할 수 없어요.");
        await refresh();
      } else localAction(b);
      notify(message);
      return true;
    } catch (e: any) {
      notify(e.message || "저장하지 못했어요. 다시 시도해 주세요.");
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    if (
      page !== "post" ||
      !loaded ||
      busy ||
      error ||
      !!communityError ||
      !data.posts.some((p) => p.post_id === postId) ||
      countedPosts.current.has(postId)
    )
      return;
    countedPosts.current.add(postId);
    void mutate({ action: "view", post_id: postId }, "");
  }, [page, postId, loaded, busy, error, communityError]);
  const hideRecipe = (id: number, saved: boolean) =>
    mutate(
      { action: "hidden", recipe_id: id, saved },
      saved
        ? "추천에서 숨겼어요. 마이페이지에서 해제할 수 있어요."
        : "숨기기를 해제했어요.",
    );
  const markCooked = (id: number, saved: boolean) =>
    mutate(
      { action: "cooked", recipe_id: id, saved },
      saved
        ? "만들어본 레시피로 기록했어요."
        : "만들어본 기록을 삭제했어요. 보관 재고는 유지됩니다.",
    );
  const favorite = (id: number) =>
    mutate(
      {
        action: "favorite",
        recipe_id: id,
        saved: !data.favorites.includes(id),
      },
      data.favorites.includes(id)
        ? "찜을 해제했어요."
        : "나의 레시피에 담았어요.",
    );
  const openRecipe = (
    r: Recipe,
    entry: "ingredients" | "cooking" = "cooking",
  ) => {
    setRecentRecipes((previous) => {
      const next = [r.id, ...previous.filter((id) => id !== r.id)].slice(0, 30);
      try {
        localStorage.setItem("myprep-recent-recipes", JSON.stringify(next));
      } catch {}
      return next;
    });
    setRecipeOrigin(
      ["home", "camera", "favorites", "search"].includes(page)
        ? page
        : "recipes",
    );
    setRecipeEntry(entry);
    setActive(r);
    setMeals(3);
    setChecked([]);
    setPage("recipe");
    location.hash = "recipe/" + r.id;
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  function openFoodlensRecipe(id: number) {
    const row = dbRecipes.find((r) => Number(r.recipe_id) === Number(id));
    if (!row) {
      notify(
        dbRecipeStatus === "loading"
          ? "레시피를 불러오는 중이에요. 잠시 후 다시 눌러 주세요."
          : "이 레시피를 찾지 못했어요.",
      );
      return;
    }
    setDbFrom("camera");
    setLensRecipe(row);
    setPage("lensrecipe");               // go()를 쓰면 안 돼요 (아래 참고)
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function openHomeRecipe(r: Recipe) {
    const row = dbRecipes.find((x) => Number(x.recipe_id) === Number(r.id));
    if (!row) {
      notify("레시피를 불러오는 중이에요. 잠시 후 다시 눌러 주세요.");
      return;
    }
    setDbFrom("home");
    setLensRecipe(row);
    setPage("lensrecipe");
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  const allMenus = recipes.filter((r) => r.suitable && r.review === "검토완료");
  const recommendMenus = allMenus.filter((r) => !data.hidden.includes(r.id));
  const homeMenus = dbRecipes
    .filter((r) => r.image_url && !data.hidden.includes(Number(r.recipe_id)))
    .map((r) => ({
      id: Number(r.recipe_id),
      name: r.recipe_name,
      category: r.cuisine ?? "",
      time: r.total_time_min ?? 0,
      difficulty: 1,
      image: imgSrc(r.image_url),
      ingredients: [],
      suitable: true,
      review: "검토완료",
    })) as unknown as Recipe[];
  const results = allMenus.filter(
    (r) =>
      r.name.includes(catalogSearch) &&
      (!catalogCategory || r.category === catalogCategory) &&
      (!catalogSubtype || recipeSubcategory[r.id] === catalogSubtype),
  );
  const post = data.posts.find((p) => p.post_id === postId);
  function Card({ r }: { r: Recipe }) {
    return (
      <article className="recipe-card">
        <button
          className="recipe-cover"
          onClick={() => openRecipe(r)}
          aria-label={r.name + " 상세 보기"}
        >
          <img
            src={r.image}
            draggable={false}
            alt={r.name + " 밀프렙 연출 이미지"}
            loading="lazy"
          />
        </button>
        <div className="recipe-body">
          <div className="catalog-favorite-row">
            <div className="recipe-meta">
              <span>{r.category}</span>
              <i /> {level(r.difficulty)} <i /> <Clock size={12} />
              {r.time}분
            </div>
            <button
              className="catalog-favorite"
              aria-label={r.name + " 찜"}
              aria-pressed={data.favorites.includes(r.id)}
              disabled={busy || !loaded || !!error}
              onClick={() => favorite(r.id)}
            >
              <Heart
                size={22}
                fill={data.favorites.includes(r.id) ? "currentColor" : "none"}
              />
            </button>
          </div>
          <button className="recipe-name" onClick={() => openRecipe(r)}>
            {r.name}
          </button>
          <p className="menu-ingredients">
            {r.ingredients
              .slice(0, 3)
              .map((i) => i.name)
              .join(" · ")}
          </p>
          <button
            className="menu-open"
            onClick={() => openRecipe(r, "cooking")}
          >
            레시피 살펴보기
            <ArrowUpRight size={16} />
          </button>
        </div>
      </article>
    );
  }

  async function submitPost(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (postSubmitLock.current) return;
    postSubmitLock.current = true;
    try { await submitPostContent(e); }
    finally { postSubmitLock.current = false; }
  }
  async function submitPostContent(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!data.user) return notify("로그인 후 글을 작성할 수 있어요.");
    if (busy || lock.current) return;
    const f = new FormData(e.currentTarget);
    let title = String(f.get("title")).trim(),
      content = String(f.get("content")).trim();
    if (!title || !content) return notify("제목과 내용을 입력해 주세요.");
    let photo_id =
      editingPost && !removePhoto ? editingPost.photo_id || null : null;
    if (attachment) {
      if (attachment.size > 3000000)
        return notify("3MB 이하 사진을 선택해 주세요.");
      if (data.user) {
        setBusy(true);
        try {
          const fd = new FormData();
          fd.set("photo", attachment);
          let r = await fetch("/api/photo", { method: "POST", body: fd }),
            j = (await r.json()) as any;
          if (!r.ok) throw Error(j.error);
          photo_id = j.id;
        } catch (e: any) {
          setBusy(false);
          notify(e.message);
          return;
        }
        setBusy(false);
      } else {
        photo_id = await new Promise<string>((resolve, reject) => {
          const rd = new FileReader();
          rd.onload = () => resolve(String(rd.result));
          rd.onerror = reject;
          rd.readAsDataURL(attachment);
        });
      }
    }
    if (
      await mutate(
        {
          action: editingPost ? "post_edit" : "post",
          post_id: editingPost?.post_id,
          title,
          content,
          category: f.get("category"),
          photo_id,
        },
        editingPost ? "글을 수정했어요." : "이야기를 등록했어요.",
      )
    ) {
      setAttachment(null);
      setModal(null);
    }
  }
  const pageTitle: Record<string, string> = {
    recipes: "밀프렙 둘러보기",
    camera: "푸드렌즈",
    community: "프렙 이야기",
    favorites: "마이프렙",
    recipe: "나의 레시피북",
    post: "프렙 이야기",
    lensrecipe: "나의 레시피북",
  };
  return (
    <div className={"app-shell app-page-" + page}>
      <KitchenIntro />
      <header className="site-header">
        <div className="header-inner">
          {page === "home" ? (
            <a
              href="#home"
              className="logo"
              onClick={() => go("home")}
              aria-label="마이프렙 홈"
            >
              <Brand />
            </a>
          ) : (
            <div className="app-screen-title">
              {
                <button aria-label="이전 화면" onClick={goBack}>
                  <ArrowLeft size={21} />
                </button>
              }
              <b>{pageTitle[page] || "MyPrep"}</b>
            </div>
          )}
          {page === "home" && (
            <div className="app-header-tools">
              <button
                className="app-search-pill"
                aria-label="전체 레시피 검색"
                onClick={() => openSearch()}
              >
                <Search size={18} />
                <span>검색어를 입력하세요</span>
              </button>
              <button
                type="button"
                className="app-header-account"
                onClick={() => data.user ? go("favorites") : openHeaderAccount()}
                aria-label={data.user ? "마이프렙 열기" : "로그인"}
              >
                {data.user ? "마이프렙" : "로그인"}
              </button>
            </div>
          )}
        </div>
      </header>
      <main>
        {accountMode ? (
          <AccountEntry
            mode={accountMode}
            user={data.user}
            onClose={closeHeaderAccount}
            onSaved={async () => { await refresh(); go("favorites"); }}
          />
        ) : (<>
        {error && (
          <div className="error-banner">
            {error}
            <button onClick={() => refresh().catch((e) => setError(e.message))}>
              다시 불러오기
            </button>
          </div>
        )}
        {!loaded && (
          <div className="loading-banner">
            <LoaderCircle className="spin" size={16} /> 나의 프렙을 불러오는
            중이에요.
          </div>
        )}
        {page === "search" && (
          <MenuSearch
            recipes={allMenus}
            initialQuery={searchInitial}
            onBack={goBack}
            onOpen={openRecipe}
          />
        )}
        {page === "home" && (
          <HomeShowcase
            recipes={homeMenus}
            onOpen={openHomeRecipe}
            onCategory={openCategory}
          />
        )}
        {page === "recipes" && selectedDbRecipe && (
          <DbRecipeNotebook
            key={selectedDbRecipe.recipe_id}
            recipe={selectedDbRecipe}
            onBack={() => setSelectedDbRecipe(null)}
          />
        )}
        {page === "recipes" && !selectedDbRecipe && (
          <section
            className="mp-catalog"
            onTouchStart={startCategoryTouch}
            onTouchEnd={endCategoryTouch}
            onTouchCancel={() => {
              categoryTouch.current = null;
            }}
          >
            <nav
              ref={categoryIcons}
              className="app-cuisine-picker"
              aria-label="밀프렙 종류"
            >
              <button
                aria-pressed={!catalogCategory}
                onClick={() => openCategory("")}
              >
                <span className="app-cuisine-icon cuisine-all">
                  <Grid2X2 size={30} />
                </span>
                <b>전체</b>
              </button>
              {cuisines.map((kind) => (
                <button
                  key={kind}
                  aria-pressed={catalogCategory === kind}
                  onClick={() => openCategory(kind)}
                >
                  <span className={"app-cuisine-icon cuisine-" + kind}>
                    <CuisineIcon kind={kind} />
                  </span>
                  <b>{kind}</b>
                </button>
              ))}
            </nav>
            <nav
              key={catalogCategory}
              className="app-subcategory-tabs"
              aria-label="요리 소분류"
            >
              <button
                aria-pressed={!catalogSubtype}
                onClick={() => setCatalogSubtype("")}
              >
                전체
              </button>
              {getRecipeSubcategories(catalogCategory).map((kind) => (
                <button
                  key={kind}
                  aria-pressed={catalogSubtype === kind}
                  onClick={() => setCatalogSubtype(kind)}
                >
                  {kind}
                </button>
              ))}
            </nav>
            <div className="mp-catalog-toolbar">
              <span>모든 밀프렙 레시피를 한곳에서 만나보세요.</span>
              <div className="mp-catalog-search-block">
                <label>
                  <Search size={16} />
                  <input
                    aria-label="전체 밀프렙 메뉴 검색"
                    placeholder="메뉴 이름으로 찾아보기"
                    onFocus={() => openSearch(catalogSearch)}
                    readOnly
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                  />
                </label>
              </div>
            </div>
            <p className="app-category-swipe-hint">
              <span aria-hidden="true">↔</span> 옆으로 쓸어 다른 종류도
              만나보세요
            </p>
            <div
              className="app-category-pages"
              aria-label="카테고리별 메뉴 목록, 좌우로 쓸어 종류 변경"
              onPointerDown={(e) => {
                if (e.pointerType === "touch") return;
                suppressCategoryClick.current = false;
                if (!e.isPrimary || e.button !== 0) return;
                categoryGesture.current = {
                  x: e.clientX,
                  y: e.clientY,
                  id: e.pointerId,
                };
              }}
              onPointerUp={endCategoryGesture}
              onPointerCancel={(e) => {
                if (e.pointerType !== "touch") categoryGesture.current = null;
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === "mouse") categoryGesture.current = null;
              }}
              onClickCapture={(e) => {
                if (suppressCategoryClick.current) {
                  e.preventDefault();
                  e.stopPropagation();
                  suppressCategoryClick.current = false;
                }
              }}
            >
              <div key={catalogCategory} className="app-category-page">
                {dbRecipeStatus === "loading" && (
                  <p role="status">레시피를 불러오는 중이에요.</p>
                )}

                {dbRecipeStatus === "error" && (
                  <p role="alert">레시피를 불러오지 못했어요.</p>
                )}

                {dbRecipeStatus === "ready" && (() => {
                  const query = catalogSearch.trim().toLowerCase();
                  const visibleRecipes = dbRecipes.filter(
                    (recipe) =>
                      (!catalogCategory || recipe.cuisine === catalogCategory) &&
                      (!catalogSubtype || recipe.sub_cuisine === catalogSubtype) &&
                      recipe.recipe_name.toLowerCase().includes(query),
                  );

                  if (visibleRecipes.length === 0) {
                    return (
                      <p className="mp-no-menus">
                        이 조건에 맞는 레시피가 없어요.
                      </p>
                    );
                  }

                  return (
                    <ul
                      className="recipe-grid"
                      aria-label="밀프렙 레시피 목록"
                      style={{ listStyle: "none", margin: 0, padding: 0 }}
                    >
                      {visibleRecipes.slice(0, displayCount).map((recipe) => (
                        <li key={recipe.recipe_id} className="recipe-card">
                          <button
                            type="button"
                            className="recipe-cover"
                            aria-label={`${recipe.recipe_name} 상세 보기`}
                            onClick={() => setSelectedDbRecipe(recipe)}
                          >
                            <img
                              src={imgSrc(recipe.image_url) || "/recipe-placeholder.png"}
                              alt={recipe.image_url ? `${recipe.recipe_name} 이미지` : "레시피 이미지 준비 중"}
                              loading="lazy"
                              draggable={false}
                              style={{ objectFit: recipe.image_url ? "cover" : "contain" }}
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (!img.src.endsWith("/recipe-placeholder.png")) {
                                  img.src = "/recipe-placeholder.png";
                                  img.style.objectFit = "contain";
                                }
                              }}
                            />
                          </button>

                          <div className="recipe-body">
                            <div className="recipe-meta">
                                {recipe.cuisine && <span>{recipe.cuisine}</span>}

                                {recipe.total_time_min != null && (
                                <>
                                <Clock size={12} aria-hidden="true" />
                                <span>{recipe.total_time_min}분</span>
                                    </>
                                  )}

  <span>· 난이도 {recipe.difficulty?.trim() || "미정"}</span>
</div>

                            <button
                              type="button"
                              className="recipe-name"
                              onClick={() => setSelectedDbRecipe(recipe)}
                            >
                              {recipe.recipe_name}
                            </button>

                            <button
                              type="button"
                              className="menu-open"
                              onClick={() => setSelectedDbRecipe(recipe)}
                            >
                              레시피 살펴보기
                              <ArrowUpRight size={16} aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      ))}
                      {displayCount < visibleRecipes.length && (
                        <li
                          ref={loadMoreRef}
                          style={{
                            listStyle: "none",
                            height: "20px",
                            gridColumn: "1 / -1",
                          }}
                        />
                      )}
                    </ul>
                   
                  );
                })()}
              </div>
            </div>
          </section>
        )}
        <div className="app-camera-panel" hidden={page !== "camera"}>
          <IngredientCamera
            key={lensKey}
            onStageChange={setLensStage}
            backTick={lensBackTick}
            onOpenRecipe={openFoodlensRecipe}
            recipes={recommendMenus}
            onOpen={openRecipe}
            favorites={data.favorites}
            onFavorite={favorite}
            favoriteDisabled={busy || !loaded || !!error}
          />
        </div>
        {page === "favorites" && (
          <MyPrepPage
            onProfileSaved={refresh}
            ready={loaded && !error && !busy}
            data={data}
            recipes={recipes}
            recent={recentRecipes}
            onOpen={openRecipe}
            onPost={(id) => {
              const post = data.posts.find((p) => p.post_id === id);
              if (post) openPost(post);
            }}
            theme={theme}
            onTheme={changeTheme}
            onConsume={(id, action) => {
              void mutate(
                { action, id },
                action === "consume"
                  ? "한 끼를 기록했어요."
                  : "기록을 되돌렸어요.",
              );
            }}
          />
        )}

        {(page === "community" || page === "post") && communityError && (
          <div className="error-banner" role="alert">
            {communityError}
            <button onClick={() => refresh().catch((e) => setError(e.message))}>
              다시 불러오기
            </button>
          </div>
        )}
        {page === "community" && (
          <CommunityBoard
            initialCategory={communityCategory}
            posts={data.posts}
            comments={data.comments}
            ready={loaded && !error && !busy && !communityError}
            demo={false}
            onOpen={openPost}
            onWrite={openWrite}
          />
        )}
        {page === "post" && (
          <CommunityArticle
            key={postId}
            post={post}
            posts={data.posts}
            comments={data.comments}
            likes={data.likes}
            ready={loaded && !error && !communityError}
            busy={busy}
            authorName={data.user?.name || "나 (체험)"}
            onBack={goBack}
            onCategory={(c) => {
              setCommunityCategory(c);
              go("community");
            }}
            onOpen={openPost}
            onWrite={openWrite}
            onEdit={() => {
              if (!post?.mine) return;
              setEditingPost(post);
              setRemovePhoto(false);
              setAttachment(null);
              setModal("write");
            }}
            onDelete={async () => {
              if (!post?.mine) return false;
              const ok = await mutate(
                { action: "post_delete", post_id: postId },
                "글을 삭제했어요.",
              );
              if (ok) go("community");
              return ok;
            }}
            onLike={() =>
              mutate(
                {
                  action: "like",
                  post_id: postId,
                  liked: !data.likes.find((l) => l.post_id === postId)?.mine,
                },
                "좋아요를 반영했어요.",
              )
            }
            onCommentEdit={(id, content) =>
              mutate(
                { action: "comment_edit", comment_id: id, content },
                "댓글을 수정했어요.",
              )
            }
            onCommentDelete={(id) =>
              mutate(
                { action: "comment_delete", comment_id: id },
                "댓글을 삭제했어요.",
              )
            }
            onComment={(content) =>
              mutate(
                { action: "comment", post_id: postId, content },
                "댓글을 남겼어요.",
              )
            }
          />
        )}
        {page === "lensrecipe" && lensRecipe && (
          <DbRecipeNotebook
            key={lensRecipe.recipe_id}
            recipe={lensRecipe}
            onBack={goBack}
          />
        )}
        {page === "recipe" && (
          <RecipeNotebook
            key={active.id}
            initialTab={recipeEntry}
            recipe={active}
            meals={meals}
            onMeals={setMeals}
            checked={checked}
            onChecked={(id) =>
              setChecked((s) =>
                s.includes(id) ? s.filter((x) => x !== id) : [...s, id],
              )
            }
            ready={loaded && !error}
            busy={busy}
            saved={data.favorites.includes(active.id)}
            onFavorite={() => favorite(active.id)}
            cooked={data.cooked.includes(active.id)}
            onCooked={() => markCooked(active.id, true)}
            onBack={goBack}
          />
        )}
        </>)}
      </main>
      <nav className="mobile-nav" aria-label="모바일 메뉴">
        {[
          { p: "home", t: "홈", I: Home },
          { p: "camera", t: "푸드렌즈", I: Camera },
          { p: "community", t: "커뮤니티", I: MessageCircle },
          { p: "favorites", t: "마이프렙", I: UserRound },
        ].map(({ p, t, I }) => (
          <button
            key={p}
            data-camera={p === "camera"}
            className={
              page === p ||
              (p === "home" &&
                (page === "recipes" ||
                  (page === "recipe" && recipeOrigin === "home"))) ||
              (p === "community" && page === "post") ||
              (p === "camera" && page === "lensrecipe")
                ? "active"
                : ""
            }
            aria-current={
              page === p ||
              (p === "home" &&
                (page === "recipes" ||
                  (page === "recipe" && recipeOrigin === "home"))) ||
              (p === "community" && page === "post") ||
              (p === "camera" && page === "lensrecipe")
                ? "page"
                : undefined
            }
            onClick={() => go(p)}
          >
            <AppTabIcon kind={p} />
            <span>{t}</span>
          </button>
        ))}
      </nav>
      <dialog
        ref={dialog}
        className={modal === "recipe" ? "recipe-dialog" : "app-content-dialog"}
        onCancel={() => setModal(null)}
        onClick={(e) => {
          if (e.target === dialog.current) {
            const b = dialog.current.getBoundingClientRect();
            if (
              e.clientX < b.left ||
              e.clientX > b.right ||
              e.clientY < b.top ||
              e.clientY > b.bottom
            )
              setModal(null);
          }
        }}
      >
        <button
          className="close"
          aria-label="닫기"
          onClick={() => setModal(null)}
        >
          <X size={20} />
        </button>
        {modal === "write" && (
          <>
            <span className="eyebrow">MY PREP DIARY</span>
            <h2>{editingPost ? "이야기 수정하기" : "나의 밀프렙 이야기"}</h2>
            <form
              key={editingPost?.post_id || "new"}
              className="form"
              onSubmit={submitPost}
            >
              <label>
                분류
                <select
                  name="category"
                  defaultValue={
                    editingPost
                      ? boardCategory(editingPost.category)
                      : communityCategories[0]
                  }
                >
                  {communityCategories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                제목
                <input
                  name="title"
                  defaultValue={editingPost?.title || ""}
                  required
                  maxLength={200}
                  placeholder="오늘은 어떤 한 끼를 준비했나요?"
                />
              </label>
              <label>
                이야기
                <textarea
                  name="content"
                  defaultValue={editingPost?.content || ""}
                  required
                  maxLength={10000}
                  placeholder="함께 나누고 싶은 이야기를 적어 주세요."
                />
              </label>
              <label className="photo-upload">
                <Camera size={20} /> 사진 추가 · JPG / PNG, 최대 3MB
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (
                      f &&
                      (!["image/jpeg", "image/png"].includes(f.type) ||
                        f.size > 3000000)
                    ) {
                      notify("3MB 이하 JPG 또는 PNG를 선택해 주세요.");
                      e.target.value = "";
                      return;
                    }
                    setAttachment(f || null);
                  }}
                />
              </label>
              {!preview && editingPost?.photo_id && !removePhoto && (
                <div className="post-edit-photo">
                  <img
                    className="upload-preview"
                    src={
                      editingPost.photo_id.startsWith("data:")
                        ? editingPost.photo_id
                        : "/api/photo/" + editingPost.photo_id
                    }
                    alt="현재 첨부 사진"
                  />
                  <button
                    type="button"
                    className="btn outline"
                    onClick={() => setRemovePhoto(true)}
                  >
                    기존 사진 삭제
                  </button>
                </div>
              )}
              {preview && (
                <img
                  className="upload-preview"
                  src={preview}
                  alt="첨부 사진 미리보기"
                />
              )}
              <button className="btn primary" disabled={busy}>
                {busy
                  ? "저장 중…"
                  : editingPost
                    ? "수정 내용 저장"
                    : "이야기 등록하기"}{" "}
                <ArrowUpRight size={16} />
              </button>
            </form>
          </>
        )}

        {modal === "help" && (
          <>
            <span className="eyebrow">ABOUT MYPREP</span>
            <h2>있는 재료로, 든든한 여러 끼</h2>
            <p className="help-text">
              음식 종류별로 밀프렙을 둘러보고, 준비할 총 끼니 수에 맞춰 장보기를
              준비해요. 꺼내 놓은 식재료를 사진으로 담고, 확인한 재료에 맞는
              밀프렙을 찾아보세요. 현재 사진 자동 인식은 연결 전입니다.
            </p>
            <div className="notice">
              현재 레시피·가격·적합성 분류는 시연 자료입니다. 실제 공공 데이터와
              보관 적합성 검토는 아직 연결되지 않았습니다.
            </div>
            <button
              className="btn outline"
              onClick={() => {
                setModal(null);
                go("favorites");
              }}
            >
              <BookOpen size={16} /> 저장한 레시피 보기
            </button>
            <h3>{data.user ? "내 계정" : "로그인하고 나의 프렙 저장하기"}</h3>
            {data.user ? (
              <>
                <p>{data.user.name}</p>
                <p className="muted">{data.user.email}</p>
                <p className="muted">
                  찜·만들어본 기록·게시글은 서버에 저장됩니다. 이 사이트의 접근
                  권한은 기존 비공개 설정을 유지합니다.
                </p>
                <MyPrepLogoutButton className="btn outline" />
              </>
            ) : (
              <>
                <p className="muted">
                  이메일·비밀번호 또는 연결된 간편 로그인으로 이용합니다.
                  로그인 전 체험 기록은 계정으로 자동 이전되지 않습니다.
                </p>
                <a
                  href="/?account=login#favorites"
                  target="_top"
                  className="btn primary"
                >
                  MyPrep 로그인 <ArrowUpRight size={16} />
                </a>
              </>
            )}
            <p className="muted help-bottom">
              MBTI와 가구 유형은 수집하지 않습니다. 여러 레시피 통합 장보기·예산
              추천은 현재 범위에 포함하지 않았습니다.
            </p>
          </>
        )}
      </dialog>
      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast}
        </div>
      )}
    </div>
  );
}
