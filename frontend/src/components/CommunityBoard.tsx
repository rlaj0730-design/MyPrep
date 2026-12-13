"use client";
import { useState } from "react";
import {
  Search,
  PenLine,
  Flame,
  MessageCircle,
  Eye,
  ChevronLeft,
  ChevronRight,
  Camera,
  MessagesSquare,
} from "lucide-react";
import {
  communityCategories,
  boardCategory,
  sortCommunity,
  type CommunityPost,
} from "../lib/community";
import "./community-board.css";

type Props = {
  initialCategory?: string;
  posts: CommunityPost[];
  comments: { post_id: string }[];
  ready: boolean;
  demo: boolean;
  onOpen: (post: CommunityPost) => void;
  onWrite: () => void;
};
const pageSize = 15;
export default function CommunityBoard({
  initialCategory = "전체글",
  posts,
  comments,
  ready,
  demo,
  onOpen,
  onWrite,
}: Props) {
  const [category, setCategory] = useState(initialCategory),
    [query, setQuery] = useState(""),
    [order, setOrder] = useState<"latest" | "views">("latest"),
    [page, setPage] = useState(1);
  const countComments = (id: string) =>
    comments.filter((c) => c.post_id === id).length;
  const filtered = sortCommunity(
    posts.filter(
      (p) =>
        (category === "전체글" || boardCategory(p.category) === category) &&
        (!query ||
          [p.title, p.content, p.author].some((v) =>
            v.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
          )),
    ),
    order,
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize)),
    current = Math.min(page, pages),
    rows = filtered.slice((current - 1) * pageSize, current * pageSize),
    hot = sortCommunity(posts, "views").slice(0, 3);
  return (
    <section className="mp-community">
      <section className="cb-hot" aria-labelledby="cb-hot-title">
        <div className="cb-hot-heading">
          <h2 id="cb-hot-title">
            <Flame size={19} /> HOT 커뮤니티
          </h2>
          <span>많이 읽은 이야기 TOP 3</span>
        </div>
        <div className="cb-hot-grid">
          {[0, 1, 2].map((i) => {
            const p = hot[i];
            return p ? (
              <button
                key={p.post_id}
                className="cb-hot-card"
                disabled={!ready}
                onClick={() => onOpen(p)}
              >
                <b className="cb-rank">{String(i + 1).padStart(2, "0")}</b>
                <div>
                  <span className="cb-category">
                    {boardCategory(p.category)}
                  </span>
                  <h3>{p.title}</h3>
                  <div className="cb-hot-meta">
                    <span>{p.author}</span>
                    <span>
                      <Eye size={12} />
                      {(p.view_count || 0).toLocaleString()}
                    </span>
                    <span>
                      <MessageCircle size={12} />
                      {countComments(p.post_id)}
                    </span>
                  </div>
                </div>
              </button>
            ) : (
              <div className="cb-hot-card cb-hot-empty" key={"empty-" + i}>
                <b className="cb-rank">{String(i + 1).padStart(2, "0")}</b>
                <div>
                  <span className="cb-category">다음 인기글을 기다려요</span>
                  <p>함께 나눌 이야기를 남겨주세요.</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      <div className="cb-layout">
        <aside className="cb-sidebar">
          <div className="cb-sidebar-title">
            <MessagesSquare size={18} />
            <b>우리의 게시판</b>
          </div>
          <nav aria-label="커뮤니티 카테고리">
            {["전체글", ...communityCategories].map((c) => (
              <button
                key={c}
                className={category === c ? "active" : ""}
                aria-pressed={category === c}
                onClick={() => {
                  setCategory(c);
                  setPage(1);
                }}
              >
                <span>{c}</span>
                <small>
                  {
                    posts.filter(
                      (p) => c === "전체글" || boardCategory(p.category) === c,
                    ).length
                  }
                </small>
              </button>
            ))}
          </nav>
          <p>
            소소한 식탁 이야기부터
            <br />
            나만의 준비 요령까지.
          </p>
        </aside>
        <div className="cb-board">
          <div className="cb-toolbar">
            <h2>
              {category}
              <small>{filtered.length.toLocaleString()}개의 글</small>
            </h2>
            <div className="cb-tools">
              <label className="cb-search">
                <Search size={15} />
                <input
                  aria-label="커뮤니티 글 검색"
                  placeholder="제목 · 내용 · 작성자 검색"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
              <select
                aria-label="게시글 정렬"
                value={order}
                onChange={(e) => {
                  setOrder(e.target.value as "latest" | "views");
                  setPage(1);
                }}
              >
                <option value="latest">최신순</option>
                <option value="views">조회순</option>
              </select>
            </div>
          </div>

          <table className="cb-table">
            <caption className="cb-sr-only">{category} 게시글 목록</caption>
            <thead>
              <tr>
                <th scope="col">제목</th>
                <th scope="col">작성자</th>
                <th scope="col">작성일</th>
                <th scope="col">조회</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.post_id}>
                  <td>
                    <div className="cb-row-main">
                      <div className="cb-title-cell">
                        <span className="cb-row-category">
                          {boardCategory(p.category)}
                        </span>
                        <button disabled={!ready} onClick={() => onOpen(p)}>
                          {p.title}
                        </button>
                        {p.photo_id && (
                          <Camera size={13} aria-label="사진 첨부" />
                        )}
                        {countComments(p.post_id) > 0 && (
                          <span
                            className="cb-comment-count"
                            aria-label={
                              "댓글 " + countComments(p.post_id) + "개"
                            }
                          >
                            [{countComments(p.post_id)}]
                          </span>
                        )}
                      </div>
                      <div className="cb-mobile-meta">
                        <b>{p.author}</b>
                        <span>
                          {p.created_at.slice(5, 10).replace("-", ".")}
                        </span>
                        <span>조회 {p.view_count || 0}</span>
                      </div>
                    </div>
                  </td>
                  <td>{p.author}</td>
                  <td>{p.created_at.slice(2, 10).replaceAll("-", ".")}</td>
                  <td>{(p.view_count || 0).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <div className="cb-empty">
              <MessageCircle size={25} />
              <strong>
                {query ? "검색 결과가 없어요." : "아직 등록된 글이 없어요."}
              </strong>
              <span>
                {query
                  ? "다른 검색어로 찾아보세요."
                  : "첫 번째 이야기를 남겨주세요."}
              </span>
            </div>
          )}
          <div className="cb-board-bottom">
            <div className="cb-pagination">
              <button
                aria-label="이전 게시글 페이지"
                disabled={current === 1}
                onClick={() => setPage(current - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <span>
                <b>{current}</b> / {pages}
              </span>
              <button
                aria-label="다음 게시글 페이지"
                disabled={current === pages}
                onClick={() => setPage(current + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
            <button
              className="btn primary cb-write-button"
              disabled={!ready}
              onClick={onWrite}
            >
              <PenLine size={17} />
              글쓰기
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
