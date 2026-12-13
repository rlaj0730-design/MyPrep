export const API_ORIGIN = "/api/mobile-backend";

export const imgSrc = (u?: string | null) => {
  if (!u) return "";
  if (/^https?:\/\//.test(u)) return u;
  return API_ORIGIN + (u.startsWith("/") ? u : "/" + u);
};