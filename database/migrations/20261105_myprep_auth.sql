-- safety_db.member 구조/기존 데이터는 바꾸지 않는다.
-- 신규 세션/소셜 연결/일회용 로그인 흐름 테이블 3개만 추가한다.
USE safety_db;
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
