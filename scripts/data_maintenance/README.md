# MyPrep 데이터 정비 V2

기존 프로젝트 구조를 바꾸지 않는 DB 정비 도구입니다. 기존 식재료·레시피 ID, recipe_raw,
가격 원본, 회원/활동 데이터는 보존합니다. 문서의 연결값은 실행자가 직접 제공해야 하며 저장소에는 포함하지 않습니다.

## 실행

Python 3.14와 requirements.txt의 MySQL 드라이버를 사용합니다.

```text
python myprep_repair.py --host <HOST> --port <PORT> --database <DATABASE> --user <USER> --sources source_cache --output reports/<NEW_RUN>
```

비밀번호는 터미널 getpass로 한 번 입력합니다. 비밀번호 인자·환경변수·설정 파일·로그를 사용하지 않습니다.
다른 앱의 DB 쓰기를 중지한 후 실행하세요. GET_LOCK은 같은 정비 프로그램의 동시 실행만 막습니다.
공식 자료 캐시가 없으면 공개 식약처 API와 설명 페이지에서 ID/전체 제목이 일치하는 자료를 수집합니다.
캐시 및 백업/결과는 .gitignore로 제외되며 Git에 넣지 않습니다.

## 변경과 근거

- 이름 연결은 명시적 별칭·손질 상태·해당 레시피의 공식 조리 문맥으로만 판단하며 문자열 유사도는 사용하지 않습니다.
- 기존 행은 삭제하지 않습니다. 도구/제목/병합된 조각은 excluded_tool/source_heading/merged_fragment로 구분합니다.
- 공식 원본의 별도 보완 자료는 myprep_source_supplement에 출처와 해시를 기록하고 원본 JSON은 수정하지 않습니다.
- 알려진 주 수량의 g/mL/kg/mg/L/cc만 환산합니다. 개당 중량·밀도·암묵적 g은 만들지 않습니다.
- 신규 식재료의 가격은 SYNTHETIC 모델이며 관측값으로 표시하지 않습니다. 기존 가격은 UPDATE하지 않습니다.
- 금액은 Decimal 정밀도 50, 재료별 소수 8자리 HALF_UP, 합산 후 소수 2자리 HALF_UP으로 계산합니다.
- SQL에서도 동일한 재료별 정밀도/최종 반올림을 사용해 정확히 일치해야 커밋합니다.
- 일부 비용과 계산 불가(NULL)는 구분합니다. FULL_PARSED도 원문·조리법·실제 시세 검증 완료가 아닙니다.
- 제철 월은 근거 없이 추가하지 않습니다. 가공식품·연중 저장 식품과 미확인 신선 품목을 구분합니다.
- 보관 정보는 일반 공공 안전 기준만 출처 확인하며, 레시피별 기간/안전성을 검증값으로 승격하지 않습니다.

## 백업·트랜잭션·재실행

DDL 전 최소 백업 target_rows.json, restore_existing_rows.sql 및 검증 manifest를 만듭니다.
백업은 대상 기존 행/스키마와 append-only 가격의 시작 식별자를 담으며 Windows 사용자로 ACL을 제한합니다.
기존 행 복구 SQL은 자동 실행하지 않습니다. 신규 행 제거가 필요한 복구는 결과의 식별자와 FK 의존 순서를 별도 검토해야 합니다.
백업 해시를 검증하고 백업 이후 동시 변경을 감지하면 중단합니다.
새 감사 테이블 DDL은 암묵 커밋될 수 있지만 데이터 정비는 전체를 단일 트랜잭션으로 처리합니다.
오류 시 DML은 롤백하고 새 빈 테이블은 남을 수 있습니다. commit 응답 오류는 결과 미확정으로 구분합니다.
완료 버전/입력 해시가 같으면 재실행은 기존 결과 확인만 하고 중복 INSERT/UPDATE하지 않습니다.
공식 자료가 바뀌면 같은 완료 버전을 덮어쓰지 않고 새 검토/버전이 필요합니다.

## 서비스 조회

queries.sql의 %s는 mysql.connector 바인딩 변수입니다. 문자열 보간으로 사용자 입력을 넣지 마세요.
레시피 재료 조회는 제외 상태 3개를 필터링하고, 조리 단계는 원문의 step_no를 보존합니다.
합성 가격의 data_kind, 부분 비용의 costed_lines/parsed_lines, 원문/보관 검토 상태를 화면에 함께 표시해야 합니다.
기존 초기 생성 V1 프로그램을 V2 데이터 위에 다시 적재하지 마세요. V2 재실행 또는 조회 검증 모드를 사용합니다.

## 검사

```text
python -m unittest test_repair
```

배포에는 코드·스키마·SELECT 조회문·문서만 포함합니다. DB 계정/호스트/비밀번호, .env, 백업,
공식 원문 캐시, 회원 데이터 및 생성 가격 대용량 파일은 포함하지 않습니다.

## 공식 근거

- 식약처 COOKRCP01: https://www.foodsafetykorea.go.kr/api/openApiInfo.do?svc_no=COOKRCP01
- 조리 음식 냉각/보관: https://www.foodsafetykorea.go.kr/portal/board/boardDetail.do?bbs_no=bbs160617&menu_grp=MENU_NEW01&menu_no=4846&ntctxt_no=1096183
- 일반 보관표: https://www.foodsafety.gov/food-safety-charts/cold-food-storage-charts
- 재가열: https://ask.fsis.usda.gov/article/How-do-I-reheat-leftovers-safely

개별 레시피의 실제 가열 공정, 취급 상태 및 보관 시험이 없어 안전 기간은 NULL로 유지합니다.

## Query parameters

VERSION=`MYPREP_PIPELINE_V1`, SOURCE=`SYNTHETIC_MYPREP_PIPELINE_V1`.

| Query | Bound parameter order |
|---|---|
| recipe_header | price_date, VERSION, recipe_id |
| recipe_ingredients / recipe_steps / recipe_storage | recipe_id |
| ingredient_coverage | SOURCE, SOURCE, VERSION |
| price_dates | VERSION, SOURCE |
| price_drop_top5 | previous_date, current_date, VERSION, SOURCE |
| cost_recompute | price_date, VERSION, price_date, VERSION, SOURCE |
| price_quality | VERSION, SOURCE |
| unresolved / recipe_inventory | none |

Use the latest two available dates from price_dates. Run detail list queries separately
to avoid multiplying ingredient and step rows through joins.

## V2 application validation

686 ingredients, 5,230 ingredient lines, 2,464 steps, 250,390 SYNTHETIC prices
(686 ingredients x 365 days). Of 359 unresolved lines: 323 ingredient mappings,
12 tool/heading/merged-fragment classifications, 24 unresolved.
Costs: 49 full parsed-line calculations, 365 partial, 14 unavailable (NULL).
One recipe still lacks ingredients; none lack all steps; 12 have incomplete source steps.
37 foreign keys checked: zero orphans. SQL cost recomputation: zero mismatches.
188 existing season-month rows preserved. All 428 storage guides remain unverified
for individual recipe safety; no shelf life is fabricated.
