-- 사용자별 조리·보관 기록 테이블 추가
-- 기존 테이블과 데이터는 변경하지 않는다.
-- 적용 전 DB 백업을 권장한다.
-- 되돌리기: 새 테이블에 기록이 없는지 확인한 뒤 삭제한다.
-- 기록이 있다면 먼저 별도로 내보내야 한다.

CREATE TABLE safety_db.mealprep_batch (
    batch_id BIGINT NOT NULL AUTO_INCREMENT,
    member_id VARCHAR(50) NOT NULL,
    recipe_id BIGINT NOT NULL,

    total_meals SMALLINT UNSIGNED NOT NULL
        COMMENT '실제로 만든 끼니 수: 1~99',
    eaten_meals SMALLINT UNSIGNED NOT NULL DEFAULT 0
        COMMENT '먹은 끼니 수',
    discarded_meals SMALLINT UNSIGNED NOT NULL DEFAULT 0
        COMMENT '폐기한 끼니 수',
    remaining_meals SMALLINT
        GENERATED ALWAYS AS (
            CAST(total_meals AS SIGNED)
            - CAST(eaten_meals AS SIGNED)
            - CAST(discarded_meals AS SIGNED)
        ) STORED,

    storage_location VARCHAR(10) NOT NULL
        COMMENT 'fridge 또는 freezer',
    cooked_on DATE NOT NULL COMMENT '사용자가 입력한 조리 날짜',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (batch_id),
    KEY IX_mealprep_batch_member_created (member_id, created_at),
    KEY IX_mealprep_batch_recipe (recipe_id),

    CONSTRAINT FK_mealprep_batch_member
        FOREIGN KEY (member_id)
        REFERENCES safety_db.member (member_id)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT FK_mealprep_batch_recipe
        FOREIGN KEY (recipe_id)
        REFERENCES safety_db.recipe (recipe_id)
        ON DELETE RESTRICT ON UPDATE RESTRICT,

    CONSTRAINT CK_mealprep_batch_total
        CHECK (total_meals BETWEEN 1 AND 99),
    CONSTRAINT CK_mealprep_batch_used
        CHECK (eaten_meals + discarded_meals <= total_meals),
    CONSTRAINT CK_mealprep_batch_location
        CHECK (storage_location IN ('fridge', 'freezer'))
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci
  COMMENT='사용자별 밀프렙 조리 및 잔여 끼니 기록';

SHOW COLUMNS FROM safety_db.mealprep_batch;