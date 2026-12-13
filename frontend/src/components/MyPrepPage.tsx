"use client";
import { useState, useEffect, useRef } from "react";
import {
  UserRound,
  Package,
  BookOpen,
  Heart,
  ChefHat,
  MessageCircle,
  ThumbsUp,
  ChevronRight,
  ArrowLeft,
  X,
  LogOut,
  ShieldAlert,
} from "lucide-react";
import MyPrepLogoutButton from "./MyPrepLogoutButton";
import MyPrepSocialConnections from "./MyPrepSocialConnections";
import type { Recipe } from "../lib/recipes";
import DbFavoritesPanel from "./DbFavoritesPanel";
import DbFavoriteCount from "./DbFavoriteCount";
import DbRecentRecipes, { DbRecentCount } from "./DbRecentRecipes";

export default function MyPrepPage({
  data,
  recipes,
  recent,
  onOpen,
  onPost,
  theme,
  onTheme,
  onConsume,
  ready,
  onProfileSaved,
}: {
  data: any;
  recipes: Recipe[];
  recent: number[];
  onOpen: (r: Recipe) => void;
  onPost: (id: string) => void;
  theme: string;
  onTheme: (s: string) => void;
  onConsume: (id: string, action: string) => void;
  ready: boolean;
  onProfileSaved: () => Promise<void>;
}) {
  const [view, setView] = useState(""),
    [name, setName] = useState(""),
    [editing, setEditing] = useState(false),
    [draft, setDraft] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const profileLock = useRef(false);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data.user || profileLock.current || !ready) return;
    const n = draft.trim();
    if (!n || n.length > 20) {
      setProfileError("이름은 1~20자로 입력해 주세요.");
      return;
    }
    profileLock.current = true;
    setProfileSaving(true);
    setProfileError("");
    let savedToAccount = false;
    try {
      if (data.user) {
        const response = await fetch("/api/profile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: n }),
        });
        const result = await response.json() as { ok?: boolean; name?: string; error?: string };
        if (!response.ok || result.ok !== true || result.name !== n) {
          throw Error(result.error || "이름을 저장하지 못했어요.");
        }
        savedToAccount = true;
        try { localStorage.removeItem("myprep-display-name"); } catch {}
        await onProfileSaved();
      } else {
        try { localStorage.setItem("myprep-display-name", n); } catch {}
      }
      setName(n);
      setEditing(false);
    } catch (error) {
      setProfileError(savedToAccount
        ? "이름은 저장됐어요. 화면을 새로고침해 주세요."
        : error instanceof Error ? error.message : "이름을 저장하지 못했어요.");
    } finally {
      profileLock.current = false;
      setProfileSaving(false);
    }
  }

  const withdrawDialog = useRef<HTMLDialogElement>(null);
  const [confirmation, setConfirmation] = useState(""),
    [deleting, setDeleting] = useState(false),
    [accountError, setAccountError] = useState("");

  function clearAccountDevice() {
  const keys = [
    "myprep-display-name",
    "myprep-recent-recipes",
    "myprep-mysql-recent-v1",
    "myprep-scenario-demo-v2",
  ];

  for (const key of keys) {
    try {
      localStorage.removeItem(key);
    } catch {
      // 브라우저에서 저장소 접근을 허용하지 않으면 건너뛰어요.
    }
  }
}
  async function withdraw(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (deleting || confirmation !== "회원 탈퇴" || !data.user || !ready)
      return;
    setDeleting(true);
    setAccountError("");
    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw Error(result.error || "탈퇴하지 못했어요.");
      clearAccountDevice();
      window.location.assign("/");
    } catch (error) {
      setAccountError(
        error instanceof Error ? error.message : "다시 시도해 주세요.",
      );
      setDeleting(false);
    }
  }
  useEffect(() => {
    if (data.user) {
      setName(data.user.name || "");
      return;
    }
    try { setName(localStorage.getItem("myprep-display-name") || ""); }
    catch { setName(""); }
  }, [data.user?.id, data.user?.name]);
  useEffect(() => {
    const sync = () =>
      setView(
        ["recent", "favorites", "comments", "likes", "posts"].includes(
          location.hash.split("/")[1],
        )
          ? location.hash.split("/")[1]
          : "",
      );
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const labels: Record<string, string> = {
    recent: "최근 본 레시피",
    favorites: "찜한 레시피",
    cooked: "만들어본 요리",
    posts: "내가 쓴 게시글",
    comments: "내 댓글",
    likes: "공감한 게시글",
    prep: "내 밀프렙",
  };
  const ids =
    view === "recent"
      ? recent
      : view === "favorites"
        ? data.favorites
        : data.cooked;
  const menus =
    view === "recent"
      ? (recent
          .map((id) => recipes.find((r) => r.id === id))
          .filter(Boolean) as Recipe[])
      : recipes.filter((r) => ids.includes(r.id));
  const posts =
    view === "posts"
      ? data.posts.filter((p: any) => p.mine)
      : data.posts.filter((p: any) =>
          data.likes.some((l: any) => l.post_id === p.post_id && l.mine),
        );
  function row(key: string, Icon: any, count: React.ReactNode) {
    return (
      <button
        onClick={() => {
          location.hash = "favorites/" + key;
          setView(key);
        }}
      >
        <i>
          <Icon size={22} />
        </i>
        <span>{labels[key]}</span>
        <small>{count}</small>
        <ChevronRight size={18} />
      </button>
    );
  }
  if (view === "recent") {
  return (
    <DbRecentRecipes
      onBack={() => {
        location.hash = "favorites";
        setView("");
      }}
    />
  );
}

  if (view === "favorites") {
  return (
    <DbFavoritesPanel
      onBack={() => {
        location.hash = "favorites";
        setView("");
      }}
    />
  );
}

  if (view)
    return (
      <section className="my-detail">
        <h2>{labels[view]}</h2>
        {["recent", "favorites", "cooked"].includes(view) ? (
          <div className="my-menu-grid">
            {menus.map((r) => (
              <button key={r.id} onClick={() => onOpen(r)}>
                <img src={r.image} alt={r.name} />
                <b>{r.name}</b>
                <small>
                  {r.time}분 · {r.category}
                </small>
              </button>
            ))}
            {!menus.length && <p>아직 기록이 없어요.</p>}
          </div>
        ) : view === "prep" ? (
          <div className="my-prep-list">
            {data.inventory.map((item: any) => (
              <article key={item.inventory_id}>
                <Package size={25} />
                <div>
                  <h3>{item.food_name}</h3>
                  <small>{item.made_date} 준비</small>
                  <p>
                    남은 {item.remaining_quantity}끼 / {item.initial_quantity}끼
                  </p>
                  <button
                    disabled={!item.remaining_quantity}
                    onClick={() => onConsume(item.inventory_id, "consume")}
                  >
                    한 끼 먹었어요
                  </button>
                  <button
                    disabled={item.remaining_quantity >= item.initial_quantity}
                    onClick={() => onConsume(item.inventory_id, "restore")}
                  >
                    되돌리기
                  </button>
                </div>
              </article>
            ))}
            {!data.inventory.length && <p>보관 중인 밀프렙이 없어요.</p>}
          </div>
        ) : view === "comments" ? (
          <div className="my-post-list">
            {data.comments
              .filter((c: any) => c.mine)
              .map((c: any) => (
                <button key={c.comment_id} onClick={() => onPost(c.post_id)}>
                  <b>{c.content}</b>
                  <small>
                    {data.posts.find((p: any) => p.post_id === c.post_id)
                      ?.title || "게시글 보기"}
                  </small>
                </button>
              ))}
            {!data.comments.some((c: any) => c.mine) && (
              <p>아직 작성한 댓글이 없어요.</p>
            )}
          </div>
        ) : (
          <div className="my-post-list">
            {posts.map((p: any) => (
              <button key={p.post_id} onClick={() => onPost(p.post_id)}>
                <b>{p.title}</b>
                <small>{p.category}</small>
              </button>
            ))}
            {!posts.length && (
              <p>
                {view === "posts"
                  ? "아직 작성한 게시글이 없어요."
                  : "아직 공감한 게시글이 없어요."}
              </p>
            )}
          </div>
        )}
      </section>
    );
  return (
    <div className="my-dashboard">
      <section className="my-profile">
        <i>
          <UserRound size={34} />
        </i>
        <div>
          <b>{data.user ? `${name || data.user.name || "회원"}님` : "비회원"}</b>
        </div>
        {data.user && (
      <button
        disabled={profileSaving || !ready}
        onClick={() => {
          setDraft(name || data.user.name || "");
          setProfileError("");
          setEditing(true);
        }}
  >
    프로필 수정
    <ChevronRight size={16} />
  </button>
)}
      </section>
      {data.user && editing && (
        <form
          className="my-profile-form"
          onSubmit={saveProfile}
        >
          <label htmlFor="my-name">
            프로필·커뮤니티에 표시할 이름
          </label>
          <input
            id="my-name"
            value={draft}
            maxLength={20}
            disabled={profileSaving}
            onChange={(e) => setDraft(e.target.value)}
            required
          />
          <button type="submit" hidden={!data.user} disabled={!data.user || profileSaving || !ready}>
            {profileSaving ? "저장 중…" : "저장"}
          </button>
          <button
            type="button"
            disabled={profileSaving}
            onClick={() => setEditing(false)}
            aria-label="수정 취소"
          >
            <X size={17} />
          </button>
          {profileError && <p role="alert">{profileError}</p>}
        </form>
      )}
      <section className="app-theme-settings" aria-label="화면 테마">
        <h2>화면 모드</h2>
        <div role="group" aria-label="화면 모드 선택">
          <button
            aria-pressed={theme === "light"}
            onClick={() => onTheme("light")}
          >
            ☀ 라이트
          </button>
          <button
            aria-pressed={theme === "dark"}
            onClick={() => onTheme("dark")}
          >
            ☾ 다크
          </button>
        </div>
      </section>

      <section className="my-group">
        <h2>나의 레시피</h2>
        <div className="my-link-list">
          {row("recent", BookOpen, <DbRecentCount />)}
          {row(
            "favorites",
              Heart,
              <DbFavoriteCount key={data.user?.id || "guest"} />
          )}
        </div>
      </section>
      <section className="my-group">
        <h2>나의 커뮤니티</h2>
        <div className="my-link-list">
          {row("posts", BookOpen, data.posts.filter((p: any) => p.mine).length)}
          {row(
            "comments",
            MessageCircle,
            data.comments.filter((c: any) => c.mine).length,
          )}
          {row("likes", ThumbsUp, posts.length)}
        </div>
      </section>

      {data.user && (
        <section className="my-account-actions" aria-label="계정 관리">
          <>
            <MyPrepLogoutButton className="my-logout-button" onCleared={clearAccountDevice} />
            <MyPrepSocialConnections />
            <button
              className="my-withdraw-link"
              title="새 회원 인증과 연결된 전체 기록 삭제 처리를 준비 중이에요."
              disabled={true}
              onClick={() => {
                setConfirmation("");
                setAccountError("");
                withdrawDialog.current?.showModal();
              }}
            >
              회원 탈퇴 준비 중
            </button>
          </>
        </section>
      )}
      <dialog
        className="my-withdraw-dialog"
        ref={withdrawDialog}
        aria-labelledby="withdraw-title"
        onCancel={(e) => {
          if (deleting) e.preventDefault();
        }}
      >
        <form onSubmit={withdraw}>
          <div className="my-withdraw-heading">
            <span>
              <ShieldAlert size={25} />
            </span>
            <button
              type="button"
              aria-label="탈퇴 창 닫기"
              disabled={deleting}
              onClick={() => withdrawDialog.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          <h2 id="withdraw-title">마이프렙을 탈퇴하시겠어요?</h2>
          <p>탈퇴하면 아래 정보가 삭제되며 되돌릴 수 없어요.</p>
          <ul>
            <li>회원 정보, 찜·숨김·조리·보관 기록</li>
            <li>내가 작성한 글·댓글과 업로드 사진</li>
            <li>내 글에 달린 댓글·공감·조회 기록</li>
            <li>이 브라우저에 저장한 이름과 최근 본 레시피</li>
          </ul>
          <p className="my-withdraw-note">
            ChatGPT 계정은 유지돼요. 이후 다시 로그인하면 새로 가입됩니다.
          </p>
          <label htmlFor="withdraw-confirmation">
            확인을 위해 ‘회원 탈퇴’를 입력해 주세요.
          </label>
          <input
            id="withdraw-confirmation"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder="회원 탈퇴"
            autoComplete="off"
            disabled={deleting}
            required
          />
          {accountError && (
            <p role="alert" className="my-account-error">
              {accountError}
            </p>
          )}
          <div className="my-withdraw-buttons">
            <button
              type="button"
              disabled={deleting}
              onClick={() => withdrawDialog.current?.close()}
            >
              계속 이용할게요
            </button>
            <button
              type="submit"
              disabled={deleting || confirmation !== "회원 탈퇴" || !ready}
            >
              {deleting ? "탈퇴 처리 중…" : "탈퇴하고 정보 삭제"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
