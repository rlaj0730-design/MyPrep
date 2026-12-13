# MyPrep 재현용 샘플

10개 레시피와 16개 식재료를 기존 `frontend/src/lib/recipes.ts`의 시연 데이터에서 가져왔습니다. 원본 파일과 원본 시연 ID는 `recipes.json` 및 `recipe_raw.raw_json`에 보존합니다. 레시피 ID는 900001부터, 재료 ID는 900000+원본 시연 ID를 사용합니다.

- 전부 `SAMPLE_ONLY` 자료이며 가격은 `SYNTHETIC`입니다. 실제 시세가 아닙니다.
- 분량·조리 시간·순서는 원래 시연 예시를 재사용했습니다. 공식 출처 조리법이나 안전성 검증 자료로 바꾸지 않았습니다.
- 샘플 조리 단계는 `sample_fixture` 상태로 반환합니다. 공식 복구 상태와 구분합니다.
- 사진은 음식 사진이 아닌 `SAMPLE` 도식입니다.
- 마지막 레시피에만 수량 미확인 샘플 양념 1개를 추가해 부분 비용 표시를 재현합니다.
- 회원 1명과 게시글 1개는 명시적인 가상 예시입니다. 이메일·전화번호·비밀번호·세션·API 키는 없습니다. 샘플 작성자로 로그인할 수 없습니다.

## 적용 범위와 복구

`schema.sql`과 `seed.sql`은 항상 **새 DB `safety_db_sample`**을 선택합니다. 운영 DB `safety_db`를 변경하지 않습니다. DDL은 자동 커밋되며, 데이터 INSERT는 트랜잭션과 `INSERT IGNORE`를 사용합니다. 같은 DB에 다시 넣어도 기존 행을 덮어쓰지 않지만 데이터가 이미 달라졌다면 동일 상태를 보장하지 않습니다.

`schema.sql`은 앱 조회 코드와 저장된 마이그레이션을 바탕으로 작성한 샘플용 최소 스키마입니다. 운영 DB 전체 스키마의 백업은 아닙니다. 기존 샘플 DB를 초기화하려면 먼저 별도 백업 후 샘플 전용 DB인지 확인해야 하며, 이 저장소는 자동 DROP을 실행하지 않습니다.

## 실행 (프로젝트 루트의 PowerShell)

MySQL 8.0의 `mysql` 클라이언트가 PATH에 등록된 환경에서 각각 실행합니다. `-p` 뒤에는 비밀번호를 적지 않고 프롬프트에 입력합니다.

```powershell
mysql --default-character-set=utf8mb4 -u root -p -e "source database/sample/schema.sql"
mysql --default-character-set=utf8mb4 -u root -p -e "source database/sample/seed.sql"
```

`server/.env`의 `DB_NAME`을 `safety_db_sample`로 설정한 뒤 서버를 실행합니다. 운영 `.env`를 덮어쓰지 말고, 실제 비밀값을 Git에 올리지 않습니다.

```powershell
cd server
npm ci
npm start
```

서버 확인:

```powershell
Invoke-RestMethod http://localhost:3001/api/health
Invoke-RestMethod http://localhost:3001/api/recipe
Invoke-RestMethod http://localhost:3001/api/recipe_step/900001
Invoke-RestMethod "http://localhost:3001/api/recipe/preparation/900001?meals=3"
```

회원 기능은 앱에서 새 테스트 계정을 만들어 확인합니다. 사진 인식은 별도 Gemini 설정이 필요합니다. Cloudflare D1을 쓰는 계정별 기록은 별도 로컬 D1 마이그레이션이 필요하며 이 MySQL 파일로 생성되지 않습니다. 11월의 별도 검토 제철 목록은 실제 DB의 ID와 이름을 확인하므로 샘플에서 비어 있을 수 있습니다.

## 재생성과 검증

```powershell
python scripts/sample/generate_seed.py
cd server
npm test
```

생성 스크립트는 로컬 JSON에서 SQL만 만들며 DB에 접속하지 않습니다. SQL을 한글로 읽을 때는 UTF-8을 사용하세요. 현재 자동 검증은 샘플 원본 일치·ID 참조·수량/비용 계산·SQL 생성 재현성과 HTTP 접근 제어를 확인합니다. MySQL이 없는 실행 환경에서는 실제 DDL/INSERT 실행 검증을 별도로 명시합니다.
