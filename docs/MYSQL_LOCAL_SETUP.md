# MyPrep 로컬 실행

## 샘플 DB

공개용 데이터는 MySQL 8.0의 `safety_db_sample`을 사용합니다. 프로젝트 루트에서 [샘플 DB 안내](../database/sample/README.md)의 `schema.sql`과 `seed.sql`을 차례로 적용합니다. 회원과 게시글은 가상 예시이며, 로그인 실습에는 앱에서 만든 테스트 계정을 사용합니다.

## 서버와 프론트 연결

| 파일 | 로컬에서 입력할 값 |
| --- | --- |
| `server/.env` | [예시 파일](../server/.env.example)을 복사하고 `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=safety_db_sample`을 설정합니다. |
| `server/.env`와 `frontend/.dev.vars` | `APP_SERVER_SECRET`에 같은 임의의 값을 넣습니다. 이 값은 두 서버 사이의 인증에 쓰이므로 서버 전용 변수로 둡니다. |
| `server/.env`의 사진 인식 옵션 | `GEMINI_API_KEY`와 `GEMINI_MODEL`은 Gemini로 사진을 분석할 때 필요합니다. 직접 입력한 재료는 MySQL에서 조회합니다. |

설정을 바꾼 뒤에는 두 개발 서버를 재시작합니다. 기본 프론트 주소는 `http://localhost:5173`이고 `APP_PUBLIC_ORIGIN`도 이 주소를 사용합니다.

## 실행

Node.js 22.13 이상과 pnpm 11.25.0을 준비하고, 프로젝트 루트에서 터미널 두 개를 엽니다.

```sh
cd server
npm ci
npm start
```

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm run dev
```

| 확인할 곳 | 확인할 내용 |
| --- | --- |
| `http://localhost:3001/api/health` | Express에서 MySQL에 조회 요청을 보낸 결과 |
| `http://localhost:3001/api/recipe` | 샘플 레시피 목록 |
| `http://localhost:5173` | 홈, 푸드렌즈, 레시피 상세 화면 |

## 데이터 저장 위치

레시피·재료·조리 단계·찜은 MySQL에, 최근 본 레시피는 브라우저의 localStorage에 저장합니다. 일부 계정별 기록에는 Cloudflare D1을 사용하므로 해당 기능은 로컬 D1 설정과 마이그레이션이 따로 필요합니다.

원래 팀 개발 DB 이름은 `safety_db`였습니다. [기존 마이그레이션](../database/migrations/)은 당시 스키마 변경 기록이며, 공개 샘플 설치에는 [샘플 스키마](../database/sample/schema.sql)를 사용합니다.
