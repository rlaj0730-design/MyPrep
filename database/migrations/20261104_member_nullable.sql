-- 목적: 외부 인증 계정은 자체 비밀번호·전화번호·이메일이 없을 수 있음.
-- 적용 전: member 테이블의 구조와 데이터를 별도로 백업할 것.
-- 영향: 아래 3개 열의 NULL을 허용함. 기존 행은 삭제하지 않음.
-- 복구: NULL 행을 확인하고 필요한 값을 채운 뒤 NOT NULL로 변경할 것.
-- 주의: MySQL ALTER TABLE은 일반적인 ROLLBACK으로 되돌릴 수 없음.

ALTER TABLE safety_db.member
    MODIFY COLUMN password_hash VARCHAR(255) NULL,
    MODIFY COLUMN phone VARCHAR(20) NULL,
    MODIFY COLUMN email VARCHAR(255) NULL;

-- 적용 확인
SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'safety_db'
  AND TABLE_NAME = 'member'
  AND COLUMN_NAME IN ('password_hash', 'phone', 'email');