-- 재현 전용 신규 DB. safety_db 및 기존 회원/레시피에는 쓰지 않는다.
-- DDL은 자동 커밋된다. 이 DB가 이미 있다면 샘플 전용인지 먼저 확인한다.
CREATE DATABASE IF NOT EXISTS safety_db_sample CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE safety_db_sample;
CREATE TABLE IF NOT EXISTS recipe_raw (
 raw_id BIGINT PRIMARY KEY, source_recipe_id VARCHAR(100) NOT NULL UNIQUE,
 raw_json JSON NOT NULL, classification_status VARCHAR(30) NOT NULL DEFAULT 'SAMPLE_ONLY'
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS recipe (
 recipe_id BIGINT PRIMARY KEY, raw_id BIGINT NOT NULL UNIQUE, recipe_name VARCHAR(100) NOT NULL,
 category VARCHAR(50) NOT NULL, servings TINYINT NOT NULL DEFAULT 1,
 total_time_min SMALLINT NULL, difficulty TINYINT NULL, description TEXT,
 image_url VARCHAR(500), video_url VARCHAR(500), cuisine VARCHAR(30), sub_cuisine VARCHAR(30), brief TEXT,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY(raw_id) REFERENCES recipe_raw(raw_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS ingredient (
 ingredient_id BIGINT PRIMARY KEY, ingredient_name VARCHAR(100) NOT NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS recipe_ingredient (
 recipe_id BIGINT NOT NULL, line_no INT NOT NULL, ingredient_id BIGINT NULL,
 raw_name VARCHAR(100), candidate_name VARCHAR(100), raw_text VARCHAR(500) NOT NULL,
 quantity DECIMAL(20,8) NULL, unit VARCHAR(30), base_quantity DECIMAL(20,8) NULL,
 base_unit VARCHAR(30), flags JSON NOT NULL, review_status VARCHAR(50) NOT NULL,
 PRIMARY KEY(recipe_id,line_no), FOREIGN KEY(recipe_id) REFERENCES recipe(recipe_id),
 FOREIGN KEY(ingredient_id) REFERENCES ingredient(ingredient_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS recipe_step (
 recipe_id BIGINT NOT NULL, step_no INT NOT NULL, instruction TEXT NOT NULL,
 review_status VARCHAR(50) NOT NULL, PRIMARY KEY(recipe_id,step_no),
 FOREIGN KEY(recipe_id) REFERENCES recipe(recipe_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS ingredient_season (
 ingredient_id BIGINT NOT NULL, ingredient_name VARCHAR(100), season_month TINYINT NOT NULL,
 PRIMARY KEY(ingredient_id,season_month), FOREIGN KEY(ingredient_id) REFERENCES ingredient(ingredient_id),
 CHECK(season_month BETWEEN 1 AND 12)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS recipe_data_quality (
 recipe_id BIGINT PRIMARY KEY, servings_status VARCHAR(50), FOREIGN KEY(recipe_id) REFERENCES recipe(recipe_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS myprep_recipe_estimate (
 recipe_id BIGINT PRIMARY KEY, servings_from_text INT NULL, FOREIGN KEY(recipe_id) REFERENCES recipe(recipe_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS price_item_mapping (
 mapping_id BIGINT PRIMARY KEY, ingredient_id BIGINT NOT NULL, FOREIGN KEY(ingredient_id) REFERENCES ingredient(ingredient_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS ingredient_price (
 price_id BIGINT PRIMARY KEY, mapping_id BIGINT NOT NULL, price_date DATE NOT NULL,
 price_krw DECIMAL(20,8) NOT NULL, unit_quantity DECIMAL(20,8) NOT NULL,
 unit_name VARCHAR(30) NOT NULL, source_name VARCHAR(100) NOT NULL,
 FOREIGN KEY(mapping_id) REFERENCES price_item_mapping(mapping_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS myprep_price_provenance (
 price_id BIGINT PRIMARY KEY, mapping_id BIGINT NOT NULL, ingredient_id BIGINT NOT NULL,
 price_date DATE NOT NULL, source_version VARCHAR(100) NOT NULL, data_kind VARCHAR(20) NOT NULL,
 FOREIGN KEY(price_id) REFERENCES ingredient_price(price_id),
 FOREIGN KEY(mapping_id) REFERENCES price_item_mapping(mapping_id), FOREIGN KEY(ingredient_id) REFERENCES ingredient(ingredient_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS ingredient_purchase_unit (
 purchase_unit_id BIGINT PRIMARY KEY, ingredient_id BIGINT NOT NULL,
 unit_name VARCHAR(30) NOT NULL, unit_quantity DECIMAL(20,8) NOT NULL,
 quantity_unit VARCHAR(30) NOT NULL, is_default TINYINT NOT NULL, source_note VARCHAR(100),
 FOREIGN KEY(ingredient_id) REFERENCES ingredient(ingredient_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS member (
 member_id VARCHAR(50) PRIMARY KEY, member_name VARCHAR(50) NOT NULL,
 nickname VARCHAR(100) NOT NULL UNIQUE, email VARCHAR(255) NULL UNIQUE,
 phone VARCHAR(30) NULL, password_hash VARCHAR(255) NULL,
 joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS favorite (
 favorite_id BIGINT PRIMARY KEY AUTO_INCREMENT, member_id VARCHAR(50) NOT NULL,
 recipe_id BIGINT NOT NULL, favorited_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY(member_id,recipe_id), FOREIGN KEY(member_id) REFERENCES member(member_id),
 FOREIGN KEY(recipe_id) REFERENCES recipe(recipe_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS community (
 post_id BIGINT PRIMARY KEY AUTO_INCREMENT, member_id VARCHAR(50) NOT NULL, recipe_id BIGINT NULL,
 category VARCHAR(30) NOT NULL, title VARCHAR(200) NOT NULL, content TEXT NOT NULL, view_count INT NOT NULL DEFAULT 0,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY(member_id) REFERENCES member(member_id), FOREIGN KEY(recipe_id) REFERENCES recipe(recipe_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS community_comment (
 comment_id BIGINT PRIMARY KEY AUTO_INCREMENT, post_id BIGINT NOT NULL, member_id VARCHAR(50) NOT NULL,
 content TEXT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(post_id) REFERENCES community(post_id), FOREIGN KEY(member_id) REFERENCES member(member_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS community_like (
 post_id BIGINT NOT NULL, member_id VARCHAR(50) NOT NULL, liked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(post_id,member_id), FOREIGN KEY(post_id) REFERENCES community(post_id), FOREIGN KEY(member_id) REFERENCES member(member_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS community_attachment (
 attachment_id BIGINT PRIMARY KEY AUTO_INCREMENT, post_id BIGINT NOT NULL, file_url VARCHAR(500) NOT NULL,
 sort_order INT NOT NULL DEFAULT 0, FOREIGN KEY(post_id) REFERENCES community(post_id)
) ENGINE=InnoDB;

-- safety_db.member 구조/기존 데이터는 바꾸지 않는다.
-- 신규 세션/소셜 연결/일회용 로그인 흐름 테이블 3개만 추가한다.
USE safety_db_sample;
CREATE TABLE IF NOT EXISTS myprep_auth_session (
  token_hash char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  member_id varchar(50) COLLATE utf8mb4_0900_ai_ci NOT NULL,
  created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at datetime NOT NULL,
  PRIMARY KEY (token_hash), KEY idx_auth_session_member (member_id),
  KEY idx_auth_session_expiry (expires_at),
  CONSTRAINT fk_auth_session_member FOREIGN KEY (member_id) REFERENCES member(member_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS myprep_auth_identity (
  provider varchar(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  provider_subject varchar(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  member_id varchar(50) COLLATE utf8mb4_0900_ai_ci NOT NULL,
  created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (provider,provider_subject),
  UNIQUE KEY uk_auth_identity_member (member_id,provider),
  CONSTRAINT fk_auth_identity_member FOREIGN KEY (member_id) REFERENCES member(member_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS myprep_auth_flow (
  state_hash char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  provider varchar(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  browser_hash char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  nonce varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  verifier varchar(128) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  link_member_id varchar(50) COLLATE utf8mb4_0900_ai_ci DEFAULT NULL,
  link_session_hash char(64) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  expires_at datetime NOT NULL,
  PRIMARY KEY (state_hash), KEY idx_auth_flow_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;


-- 사용자별 조리·보관 기록 테이블 추가
-- 기존 테이블과 데이터는 변경하지 않는다.
-- 적용 전 DB 백업을 권장한다.
-- 되돌리기: 새 테이블에 기록이 없는지 확인한 뒤 삭제한다.
-- 기록이 있다면 먼저 별도로 내보내야 한다.

CREATE TABLE IF NOT EXISTS safety_db_sample.mealprep_batch (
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
        REFERENCES safety_db_sample.member (member_id)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT FK_mealprep_batch_recipe
        FOREIGN KEY (recipe_id)
        REFERENCES safety_db_sample.recipe (recipe_id)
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

SHOW COLUMNS FROM safety_db_sample.mealprep_batch;
