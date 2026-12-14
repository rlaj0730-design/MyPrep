# MyPrep · 마이프렙

냉장고에 남은 재료를 사진으로 찍거나 이름을 입력하면 그 재료로 만들 수 있는 요리를 찾을 수 있습니다. 메뉴를 고르고 끼니 수를 바꾸면 필요한 재료량과 예상 비용이 함께 바뀝니다.

## 시연

[전체 영상 다운로드 (MP4 · 43초)](https://raw.githubusercontent.com/rlaj0730-design/MyPrep/main/docs/demo/app-demo.mp4) · [푸드렌즈 화면](docs/screenshots/foodlens.jpg) · [직접 입력 화면](docs/screenshots/foodlens-manual.jpg) · [로컬 실행](#로컬-실행)

![홈에서 재료를 사진으로 찾고 추천 메뉴를 고르는 발표 시연](docs/screenshots/app-demo.gif)

## 팀에서 맡은 일

**김지용 · 떡잎마을방범대 팀장.** 팀 일정을 관리하고 기획서, 요구사항 정의서와 발표 자료를 정리했습니다. 초기 DB 모델링에서는 회원과 레시피 테이블을 설계하는 데 참여했습니다. 각 기능을 합친 뒤에는 DB 조회, 로그인과 커뮤니티, 사진 입력과 Gemini 응답을 점검했습니다.

팀은 **2026 동아 MX SCHOOL 5기 핵심역량 프로젝트 우수상**을 받았습니다. 이 저장소는 팀의 허락을 받아 준비한 공개용 사본입니다.

## 사진 한 장에서 끼니 준비까지

1. **재료 찾기.** 푸드렌즈에 사진을 넣으면 Express가 외부 Gemini API에 재료 인식을 요청합니다. 사용자는 인식한 재료를 고치거나 이름을 직접 입력할 수 있습니다. [사진 인식 라우터](server/routes/recognize.js)
2. **메뉴 고르기.** 입력한 이름을 DB의 식재료와 연결한 뒤 일치 재료 수, 일치 비율, 조리 시간 순으로 최대 20개 메뉴를 고릅니다. 사진을 읽는 단계와 달리 이 순위는 SQL로 계산합니다. [추천 쿼리](server/routes/foodlens.js)
3. **끼니 수 바꾸기.** 필요한 분량과 비용을 다시 계산하고 집에 있는 재료는 추가 비용에서 뺍니다. 가격이나 수량을 모르는 재료는 계산 가능한 합계와 구분합니다. [계산 코드](server/lib/recipe-preparation.js) · [분량과 비용 테스트](server/tests/sample-data.test.cjs)

`frontend/`는 React·TypeScript 화면과 API 중계를, `server/`는 Express와 MySQL 조회를 맡습니다. `database/sample/`에는 재현용 레시피 10개와 식재료 16개가 들어 있습니다. 샘플 가격은 기능 확인용으로 만든 값입니다. 음식 사진은 위의 발표 영상과 스크린샷에서 볼 수 있습니다. 로컬 실행에서는 원본 사진을 참조하는 메뉴의 썸네일이 비어 있을 수 있습니다.

## 로컬 실행

Node.js 22.13 이상, pnpm 11.25.0, MySQL 8.0을 사용합니다. 아래 명령은 프로젝트 루트를 기준으로 합니다.

1. [샘플 DB 안내](database/sample/README.md)의 두 SQL 파일을 순서대로 적용합니다. 샘플 DB 이름은 `safety_db_sample`입니다.
2. [서버 환경 변수 예시](server/.env.example)를 `server/.env`로 복사하고 로컬 MySQL 접속 값을 입력합니다. `APP_SERVER_SECRET`에는 직접 생성한 값을 넣고 `frontend/.dev.vars`에도 같은 값을 설정합니다. [프론트·서버 연동 안내](docs/MYSQL_LOCAL_SETUP.md)
3. 터미널 두 개를 열어 각각 실행합니다.

**Express 서버**

```sh
cd server
npm ci
npm start
```

**프론트엔드**

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm run dev
```

앱은 `http://localhost:5173`, DB 연결 상태는 `http://localhost:3001/api/health`에서 볼 수 있습니다. 사진 인식에는 `GEMINI_API_KEY`와 `GEMINI_MODEL`이 필요합니다. 재료 직접 입력은 키 없이 사용할 수 있습니다. Cloudflare D1에 저장하는 계정별 기능에는 별도 D1 설정이 필요합니다.

[API 목록](docs/API.md) · [DB 구조](docs/ERD.md)
