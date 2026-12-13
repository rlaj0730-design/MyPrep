"use client";
import { useState } from "react";
import {
  MessageCircle,
  ArrowLeft,
  ChevronRight,
  Heart,
  PenLine,
  Trash2,
} from "lucide-react";
import {
  boardCategory,
  communityCategories,
  type CommunityPost,
} from "../lib/community";
import "./community-article.css";
type Comment = {
  comment_id: string;
  post_id: string;
  author: string;
  content: string;
  created_at?: string;
  mine?: boolean | number;
};
type Props = {
  post: CommunityPost | undefined;
  posts: CommunityPost[];
  comments: Comment[];
  likes: { post_id: string; count: number; mine: number }[];
  ready: boolean;
  busy: boolean;
  authorName: string;
  onBack: () => void;
  onCategory: (category: string) => void;
  onOpen: (p: CommunityPost) => void;
  onWrite: () => void;
  onEdit?: () => void;
  onDelete?: () => Promise<boolean>;
  onLike: () => Promise<boolean>;
  onCommentEdit?: (id: string, text: string) => Promise<boolean>;
  onCommentDelete?: (id: string) => Promise<boolean>;
  onComment: (text: string) => Promise<boolean>;
};
export default function CommunityArticle({
  post,
  posts,
  comments,
  likes,
  ready,
  busy,
  authorName,
  onBack,
  onCategory,
  onOpen,
  onWrite,
  onEdit,
  onDelete,
  onLike,
  onCommentEdit,
  onCommentDelete,
  onComment,
}: Props) {
  const [draft, setDraft] = useState(""),
    [confirmDelete, setConfirmDelete] = useState(false);
  if (!post)
    return (
      <section className="ca-missing">
        <h1>
          {ready ? "게시글을 찾을 수 없어요." : "이야기를 불러오고 있어요."}
        </h1>
        <button className="btn outline" onClick={onBack}>
          게시판 목록으로
        </button>
      </section>
    );
  const replies = comments.filter((c) => c.post_id === post.post_id),
    like = likes.find((l) => l.post_id === post.post_id),
    others = [...posts]
      .filter((p) => p.post_id !== post.post_id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 4);
  return (
    <div className="ca-page">
      <aside className="ca-sidebar">
        <b>프렙 이야기</b>
        <p>우리 집 식탁 이야기</p>
        <nav aria-label="게시판 이동">
          <button onClick={onBack}>
            <ArrowLeft size={14} />
            전체글 보기
          </button>
          {communityCategories.map((c) => (
            <button
              key={c}
              className={boardCategory(post.category) === c ? "active" : ""}
              onClick={() => onCategory(c)}
            >
              {c}
            </button>
          ))}
        </nav>
        <button
          className="btn primary"
          onClick={onWrite}
          disabled={!ready || busy}
        >
          <PenLine size={15} />
          글쓰기
        </button>
      </aside>
      <div className="ca-main">
        <div className="ca-breadcrumb">
          <button onClick={onBack}>프렙 이야기</button>
          <ChevronRight size={13} />
          <span>{boardCategory(post.category)}</span>
        </div>
        <article className="ca-article">
          <header className="ca-article-head">
            <h1>{post.title}</h1>
            <div className="ca-author">
              <span className="ca-avatar" aria-hidden="true">
                {post.author.slice(0, 1)}
              </span>
              <div>
                <b>{post.author}</b>
                <p>
                  <time dateTime={post.created_at}>
                    {post.created_at.slice(0, 10).replaceAll("-", ".")}{" "}
                    {post.created_at.length > 10
                      ? new Intl.DateTimeFormat("ko-KR", {
                          timeZone: "Asia/Seoul",
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                        }).format(new Date(post.created_at))
                      : ""}
                  </time>
                  <span>조회 {(post.view_count || 0).toLocaleString()}</span>
                </p>
              </div>
              {!!post.mine && (
                <div className="ca-title-tools ca-reply-total">
                  <button disabled={!ready || busy} onClick={onEdit}>
                    <PenLine size={13} />
                    수정
                  </button>
                  <button
                    disabled={!ready || busy}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={13} />
                    삭제
                  </button>
                </div>
              )}
            </div>
          </header>
          {confirmDelete && !!post.mine && (
            <div className="ca-delete-confirm" role="alert">
              <div>
                <b>이 글을 삭제할까요?</b>
                <p>
                  본문과 댓글·좋아요가 함께 삭제돼요. 삭제한 글은 되돌릴 수
                  없어요.
                </p>
              </div>
              <div>
                <button disabled={busy} onClick={() => setConfirmDelete(false)}>
                  취소
                </button>
                <button
                  className="ca-confirm-delete"
                  disabled={!ready || busy}
                  onClick={async () => {
                    if (await onDelete?.()) setConfirmDelete(false);
                  }}
                >
                  {busy ? "삭제 중…" : "삭제하기"}
                </button>
              </div>
            </div>
          )}
          <div className="ca-body">
            {post.photo_id && (
              <img
                src={
                  post.photo_id.startsWith("data:")
                    ? post.photo_id
                    : "/api/photo/" + post.photo_id
                }
                alt="작성자가 첨부한 사진"
              />
            )}
            <p>{post.content}</p>
          </div>
          <div className="ca-reactions">
            <button
              aria-pressed={!!like?.mine}
              disabled={!ready || busy}
              onClick={onLike}
            >
              <Heart size={18} fill={like?.mine ? "currentColor" : "none"} />
              좋아요 <b>{like?.count || 0}</b>
            </button>
            <span>
              <MessageCircle size={17} />
              댓글 <b>{replies.length}</b>
            </span>
          </div>
          <section className="ca-comments" aria-label="댓글">
            {!replies.length && (
              <p className="ca-no-comments">
                아직 댓글이 없어요. 첫 이야기를 남겨주세요.
              </p>
            )}
            {replies.map((c) => (
              <EditableComment
                key={c.comment_id}
                comment={c}
                ready={ready}
                busy={busy}
                onSave={(text) =>
                  onCommentEdit?.(c.comment_id, text) || Promise.resolve(false)
                }
                onDelete={() =>
                  onCommentDelete?.(c.comment_id) || Promise.resolve(false)
                }
              />
            ))}
            <form
              className="ca-comment-editor"
              onSubmit={async (e) => {
                e.preventDefault();
                const value = draft.trim();
                if (value && (await onComment(value))) setDraft("");
              }}
            >
              <label htmlFor="ca-comment-text">{authorName}</label>
              <textarea
                id="ca-comment-text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                required
                maxLength={1000}
                placeholder="만들어 본 후기나 궁금한 점을 남겨주세요."
              />
              <div>
                <span>{draft.length} / 1,000</span>
                <button
                  className="btn primary"
                  disabled={!ready || busy || !draft.trim()}
                >
                  {busy ? "저장 중…" : "댓글 등록"}
                </button>
              </div>
            </form>
          </section>
        </article>
        <div className="ca-bottom-actions">
          <button className="btn outline" onClick={onBack}>
            <ArrowLeft size={15} />
            목록으로
          </button>
        </div>
        {others.length > 0 && (
          <section className="ca-other-posts">
            <h2>다른 이야기</h2>
            {others.map((p) => (
              <button key={p.post_id} onClick={() => onOpen(p)}>
                <span>{boardCategory(p.category)}</span>
                <b>{p.title}</b>
                <small>{p.author}</small>
              </button>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}

function EditableComment({
  comment: c,
  ready,
  busy,
  onSave,
  onDelete,
}: {
  comment: Comment;
  ready: boolean;
  busy: boolean;
  onSave: (text: string) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false),
    [value, setValue] = useState(c.content),
    [confirming, setConfirming] = useState(false);
  return (
    <div className="ca-comment">
      <span className="ca-avatar" aria-hidden="true">
        {c.author.slice(0, 1)}
      </span>
      <div>
        <div className="ca-comment-heading">
          <b>{c.author}</b>
          {!!c.mine && !editing && !confirming && (
            <div>
              <button
                disabled={!ready || busy}
                onClick={() => {
                  setValue(c.content);
                  setEditing(true);
                }}
              >
                수정
              </button>
              <button
                disabled={!ready || busy}
                onClick={() => setConfirming(true)}
              >
                삭제
              </button>
            </div>
          )}
        </div>
        {editing ? (
          <form
            className="ca-inline-edit"
            onSubmit={async (e) => {
              e.preventDefault();
              if (value.trim() && (await onSave(value.trim())))
                setEditing(false);
            }}
          >
            <textarea
              autoFocus
              aria-label="댓글 수정 내용"
              maxLength={1000}
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            <div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditing(false)}
              >
                취소
              </button>
              <button disabled={!ready || busy || !value.trim()}>
                {busy ? "저장 중…" : "수정 저장"}
              </button>
            </div>
          </form>
        ) : (
          <p>{c.content}</p>
        )}
        {c.created_at && (
          <time dateTime={c.created_at}>
            {c.created_at.slice(0, 10).replaceAll("-", ".")}
          </time>
        )}
        {confirming && (
          <div className="ca-comment-delete" role="alert">
            <span>댓글을 삭제할까요?</span>
            <button disabled={busy} onClick={() => setConfirming(false)}>
              취소
            </button>
            <button
              disabled={!ready || busy}
              onClick={async () => {
                if (await onDelete()) setConfirming(false);
              }}
            >
              삭제하기
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
