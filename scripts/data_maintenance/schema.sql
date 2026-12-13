-- Additive audit schema; no original table changes.

CREATE TABLE IF NOT EXISTS myprep_source_supplement (
 recipe_id BIGINT NOT NULL PRIMARY KEY, raw_id BIGINT NOT NULL,
 source_url TEXT NOT NULL, source_hash CHAR(64) NOT NULL, response_json JSON NOT NULL,
 evidence_status VARCHAR(50) NOT NULL,
 FOREIGN KEY (recipe_id) REFERENCES recipe(recipe_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY (raw_id) REFERENCES recipe_raw(raw_id) ON DELETE RESTRICT ON UPDATE RESTRICT
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS myprep_repair_state (
 version VARCHAR(50) NOT NULL PRIMARY KEY, input_hash CHAR(64) NOT NULL,
 completed_at DATETIME NOT NULL, result_json JSON NOT NULL
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
