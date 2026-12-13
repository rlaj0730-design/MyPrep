export type CommunityPost = {
  post_id: string;
  title: string;
  content: string;
  category: string;
  author: string;
  photo_id?: string | null;
  created_at: string;
  view_count?: number;
  mine?: boolean | number;
};
export const communityCategories = [
  "밀프렙 후기",
  "레시피 공유",
  "보관 팁",
  "자유게시판",
] as const;
export function boardCategory(value: string) {
  return value === "후기"
    ? "밀프렙 후기"
    : value === "정보"
      ? "보관 팁"
      : value;
}
export function sortCommunity(
  posts: CommunityPost[],
  order: "latest" | "views" = "latest",
) {
  return [...posts].sort(
    (a, b) =>
      (order === "views" ? (b.view_count || 0) - (a.view_count || 0) : 0) ||
      b.created_at.localeCompare(a.created_at) ||
      a.post_id.localeCompare(b.post_id),
  );
}
