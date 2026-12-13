# MyPrep API

프론트엔드의 `/api/*`는 브라우저 진입점, Express의 `http://localhost:3001/api/*`는 실제 MySQL 처리 경로입니다. 두 계층을 혼동하지 않도록 표를 나눴습니다.

## 브라우저 API

| 메서드 | 경로 | 용도 | 인증/조건 |
|---|---|---|---|
| GET | `/api/mobile-backend/api/recipe` | 레시피 목록 | 공개, 명시적 표시 필드 |
| GET | `/api/mobile-backend/api/recipe/seasonal` | 제철 목록 | 공개 |
| GET | `/api/mobile-backend/api/recipe_step/:recipeId` | 레시피별 조리 단계 | 공개, 양의 ID 검증 |
| GET | `/api/mysql-preparation?recipe_id=ID&meals=3` | 끼니 수·보유 재료 비용 계산 | 공개, 읽기 전용·합성 가격 |
| POST | `/api/mobile-backend/api/foodlens/recommend` | 재료 이름으로 메뉴 조회 | 같은 Origin, JSON |
| POST | `/api/mysql-foodlens` | DB 후보 기반 정확한 재료 연결 조회 | 같은 Origin, JSON |
| POST | `/api/mobile-backend/api/recognize` | Gemini 사진 인식 | 같은 Origin, 크기 제한·서버 API 설정 |
| GET | `/api/auth/providers` | 사용 가능한 간편 로그인 | 공개 |
| GET | `/api/auth/session` | 내 로그인 상태 | 세션 쿠키; 미로그인은 user=null |
| POST | `/api/auth/register` | 가입 | 입력 검증·요청 제한·같은 Origin |
| POST | `/api/auth/login` | 로그인 | 자격 검증·요청 제한·같은 Origin |
| POST | `/api/auth/logout` | 로그아웃 | 같은 Origin |
| GET/POST | `/api/auth/:provider/start` | Google/Kakao 시작 | 제공자 설정, 연결 모드는 로그인 |
| GET | `/api/auth/:provider/callback` | OAuth 콜백 | state/nonce/PKCE 등 검증 |
| GET/POST | `/api/mysql-favorites` | 본인 찜 조회·추가·해제 | 세션 로그인, 변경 시 같은 Origin |
| GET/POST | `/api/mysql-community` | 목록 조회/게시글·댓글·공감 처리 | 조회는 공개, 변경은 로그인·작성자 검증 |
| GET/POST | `/api/profile` | 프로필 조회·변경 | 로그인; 변경 시 같은 Origin |
| GET/POST | `/api/mysql-mealprep` | 본인 조리 기록 조회·추가 | 로그인; 변경 시 같은 Origin |
| GET/POST | `/api/service` | D1 계정별 서비스 기록 | 로그인; 미로그인 조회는 빈 개인 상태 |
| DELETE | `/api/account` | 회원 탈퇴 요청 | 현재 409: MySQL 연계 삭제 미완료 |

`/api/mysql-favorites`의 POST는 본문에 `recipe_id`, `saved`를 전달하고, 서버가 상태에 따라 Express의 PUT/DELETE `/:recipeId` 경로로 변환합니다. 커뮤니티 변경은 `action`으로 `post`, `post_edit`, `post_delete`, `comment`, `comment_edit`, `comment_delete`, `like`, `view` 등을 구분합니다. 개인정보는 요청 본문의 회원 ID가 아니라 검증한 세션에서 가져옵니다.

## Express API

| 메서드 | 경로 | 응답/동작 | 접근 |
|---|---|---|---|
| GET | `/api/health` | 서버·MySQL 연결 상태 | 공개, 계정정보 반환 안 함 |
| GET | `/api/recipe` | 화면용 필드의 레시피 배열 | 공개 |
| GET | `/api/recipe/seasonal` | month, recipes | 공개 |
| GET | `/api/recipe/ingredient-candidates` | DB 식재료 후보 | 공개 |
| POST | `/api/recipe/by-ingredients` | results, unmatched | 공개, 이름·개수 검증 |
| GET | `/api/recipe/preparation/:recipeId` | SYNTHETIC 계산 결과 | 공개, 읽기 전용 |
| GET | `/api/recipe_step/:recipeId` | step_no, instruction, review_status | 공개, 공식 복구/명시적 샘플 단계 |
| GET | `/api/recipe_ingredient/:recipeId` | line_no, raw_text | 공개, 레시피별 조회 |
| POST | `/api/foodlens/recommend` | recipes, unknown | 공개, 식재료 입력 검증 |
| POST | `/api/recognize` | 인식 식재료 | 서버의 Gemini 설정 필요 |
| GET | `/api/member` | 본인 프로필만 | 서버 간 키 + 유효한 로그인 세션 |
| GET/PUT/DELETE | `/api/favorite[/recipeId]` | 본인 찜 | 검증한 프론트 서버의 키·회원 ID |
| GET/POST | `/api/mealprep_batch` | 본인 조리 기록 | 검증한 프론트 서버의 키·회원 ID |
| GET/POST | `/api/community` | 목록 / action 처리 | 서버 간 키, 변경 시 회원·소유권 |
| GET/POST | `/api/community/profile` | 프로필 | 서버 간 키·회원 ID |
| GET | `/api/community/attachment/:attachmentId` | 첨부 사진 연결 정보 | 서버 간 키 |
| GET/POST | `/api/auth/*` | MySQL 회원 인증 | 서버 간 키, 변경 시 Origin 검증 |

서버 간 키인 `APP_SERVER_SECRET`은 프론트 서버의 비공개 런타임 설정에서만 사용합니다. 브라우저 코드·README·샘플에 실제 값을 넣지 않습니다. API가 회원 ID 헤더를 신뢰할 수 있는 이유는 브라우저가 아닌 세션 검증을 마친 프론트 서버가 해당 헤더를 만들고, Express가 서버 키를 검사하기 때문입니다.

## 폐기한 개발용 API

24개 전체 테이블 조회 경로는 410을 반환하며 DB에 접근하지 않습니다. 목록은 `server/lib/retired-routes.js`가 기준입니다. `/api/recipe_step`과 `/api/recipe_ingredient`의 전체 조회는 404이며 `/:recipeId` 조회만 유지합니다. 공개 레시피 목록도 `SELECT *` 대신 명시한 필드를 사용합니다.

## 입력 예시

```json
{"ingredients":["당근","두부"]}
```

조리 기록 추가:

```json
{"recipe_id":"900001","total_meals":3,"storage_location":"freezer","cooked_on":"2026-12-03"}
```

인증 오류는 401, 권한/Origin 위반은 403, 입력 오류는 400, 상태 충돌은 409, 폐기된 경로는 410입니다. 연결 오류와 미설정은 계층에 따라 502/503, DB 처리 오류는 500으로 반환하며 SQL·비밀번호를 응답에 포함하지 않습니다.
