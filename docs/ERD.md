# 핵심 데이터 모델

앱의 SQL, `frontend/db/schema.ts`, 저장된 마이그레이션을 기준으로 작성했습니다. 현재 운영 DB에 접속해 추출한 전체 ERD는 아닙니다. MySQL 핵심 연결은 샘플 스키마에도 FK로 선언돼 있으며, D1은 별도 저장소이므로 MySQL과 물리적 FK를 공유하지 않습니다.

## 레시피와 재료 (MySQL)

```mermaid
erDiagram
    direction TB
    RECIPE_RAW ||--o| RECIPE : normalized
    RECIPE ||--o{ RECIPE_INGREDIENT : contains
    INGREDIENT o|--o{ RECIPE_INGREDIENT : mapped
    RECIPE ||--o{ RECIPE_STEP : describes
    RECIPE_RAW {
        bigint raw_id PK
        string source_recipe_id UK
        json raw_json
    }
    RECIPE {
        bigint recipe_id PK
        bigint raw_id FK
        string recipe_name
        int servings
    }
    INGREDIENT {
        bigint ingredient_id PK
        string ingredient_name
    }
    RECIPE_INGREDIENT {
        bigint recipe_id PK,FK
        int line_no PK
        bigint ingredient_id FK
        string raw_text
        decimal quantity
        string unit
        string review_status
    }
    RECIPE_STEP {
        bigint recipe_id PK,FK
        int step_no PK
        string instruction
        string review_status
    }
```

`recipe_ingredient.ingredient_id`는 미확인 재료에서 NULL일 수 있습니다. 원문을 지우거나 임의의 재료 ID를 만들지 않습니다.

## 회원별 기록 (MySQL)

```mermaid
erDiagram
    direction TB
    MEMBER ||--o{ FAVORITE : saves
    RECIPE ||--o{ FAVORITE : saved
    MEMBER ||--o{ MEALPREP_BATCH : prepares
    RECIPE ||--o{ MEALPREP_BATCH : prepared
    MEMBER ||--o{ COMMUNITY : writes
    MEMBER {
        string member_id PK
        string password_hash
        string nickname UK
    }
    RECIPE {
        bigint recipe_id PK
    }
    FAVORITE {
        bigint favorite_id PK
        string member_id FK
        bigint recipe_id FK
    }
    MEALPREP_BATCH {
        bigint batch_id PK
        string member_id FK
        bigint recipe_id FK
        int total_meals
        int eaten_meals
        int discarded_meals
        int remaining_meals
    }
    COMMUNITY {
        bigint post_id PK
        string member_id FK
        bigint recipe_id FK
        string title
    }
```

`favorite`는 회원·레시피 조합이 유일합니다. `mealprep_batch.remaining_meals`는 총 끼니에서 섭취·폐기 수를 뺀 생성 열입니다. 게시글의 `recipe_id`는 일반 글 작성을 위해 NULL을 허용합니다.

## 인증·가격·댓글의 연결

| 테이블 | 연결 | 용도 |
|---|---|---|
| myprep_auth_session | member_id → member | 만료가 있는 세션, 토큰 원문 대신 해시 |
| myprep_auth_identity | member_id → member | 제공자·사용자 조합과 회원별 제공자 연결 |
| myprep_auth_flow | 일회성 흐름/연결 세션 해시 | OAuth 상태 검증; 운영 DB의 FK 보장으로 간주하지 않음 |
| community_comment | post_id → community, member_id → member | 작성자별 댓글 |
| community_like | post_id → community, member_id → member | 회원별 공감 |
| community_attachment | post_id → community | 사진 연결 |
| ingredient_price | mapping_id → price_item_mapping | 일자·규격별 가격 |
| myprep_price_provenance | price_id, mapping_id, ingredient_id | 가격 출처와 SYNTHETIC 구분 |
| ingredient_purchase_unit | ingredient_id → ingredient | 구매 규격 가정 |

## D1과의 구분

D1에는 계정별 숨김·조리·재고 기록, 일부 커뮤니티·첨부 기록 등이 있습니다. `frontend/db/schema.ts`의 관계는 회원 ID와 게시글 ID를 이용한 논리적 연결이며 모든 열에 `.references()` FK가 선언된 것은 아닙니다. MySQL 샘플을 가져오는 것만으로 D1 테이블은 생성되지 않습니다.

샘플용 DDL은 [database/sample/schema.sql](../database/sample/schema.sql), 데이터 출처와 실행법은 [샘플 안내](../database/sample/README.md)를 참고하세요.
