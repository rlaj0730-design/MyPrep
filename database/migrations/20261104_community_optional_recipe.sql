-- 일반 게시글은 연결 레시피 없이 저장할 수 있도록 변경한다.
-- 적용 전 community 테이블의 구조와 데이터를 백업한다.
-- 기존 게시글과 연결된 recipe_id 값은 유지한다.
-- 복구 시 recipe_id가 NULL인 글의 처리 방침을 먼저 정한 후
-- NOT NULL로 변경해야 한다. 임의의 레시피 ID를 채우지 않는다.
-- ALTER TABLE은 일반적인 ROLLBACK으로 되돌릴 수 없다.

ALTER TABLE safety_db.community
    MODIFY COLUMN recipe_id BIGINT NULL
    COMMENT '연결 레시피 아이디; 일반 게시글은 NULL';

SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'safety_db'
  AND TABLE_NAME = 'community'
  AND COLUMN_NAME = 'recipe_id';