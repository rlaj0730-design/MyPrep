# MyPrep 프론트 코드 안내

## 처음 볼 파일

[app/page.tsx](../app/page.tsx)에서 현재 열려 있는 화면과 화면 전환을 관리합니다.
홈, 레시피 상세, 커뮤니티 같은 개별 화면은 `components/`에서 불러옵니다.

## 기능별 수정 위치

| 수정하려는 부분 | 먼저 열 파일 |
|---|---|
| 홈 추천 메뉴와 카테고리 | [HomeShowcase.tsx](components/HomeShowcase.tsx) |
| 밀프렙 목록, 카드, 카테고리 필터 | [app/page.tsx](../app/page.tsx)에서 `mp-catalog` 검색 |
| 레시피 상세와 끼니 수 | [RecipeNotebook.tsx](components/RecipeNotebook.tsx) |
| 메뉴 검색 | [MenuSearch.tsx](components/MenuSearch.tsx), [menu-search.ts](lib/menu-search.ts) |
| 푸드렌즈 | [IngredientCamera.tsx](components/IngredientCamera.tsx) |
| 커뮤니티 | [CommunityBoard.tsx](components/CommunityBoard.tsx), [CommunityArticle.tsx](components/CommunityArticle.tsx) |
| 마이페이지 | [MyPrepPage.tsx](components/MyPrepPage.tsx) |
| 공통 화면 스타일 | [globals.css](../app/globals.css) |

`components/ui/`에는 버튼과 다이얼로그 같은 공용 부품이 있습니다.
특정 화면의 문구나 배치를 바꿀 때는 위 표의 화면 파일부터 확인하세요.
검색·추천·레시피 분류 로직은 `lib/`, 재사용하는 React 훅은 `hooks/`에 있습니다.

## 레시피 데이터가 화면에 나오는 흐름

밀프렙 목록은 `app/page.tsx`에서 `allMenus`에 담긴 데모 레시피를
카테고리와 소분류로 필터링해 `results`에 담고, 그 결과를 카드로 표시합니다.

같은 화면에서 Express의 `GET /api/recipe`를 호출해 MySQL 레시피도 조회합니다.
화면에 표시되는 ‘DB 레시피 N개 조회 성공’은 API 연결을 확인하는 문구입니다.
DB 응답을 목록 카드에 연결하는 작업은 아직 남아 있습니다.

설치와 실행 방법은 [프론트 실행 안내](../README.md)를 참고하세요.