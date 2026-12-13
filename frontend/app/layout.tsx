import type { ReactNode } from "react";
import "./globals.css";
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f8f7f2",
};
export const metadata = {
  title: "MyPrep 마이프렙 | 준비는 한 번, 여유는 여러 끼",
  description:
    "입맛과 식재료에 맞는 밀프렙 추천부터 끼니별 재료 준비와 레시피까지.",
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
