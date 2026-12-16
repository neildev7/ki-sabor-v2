CREATE TABLE table_admissions (
 table_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 pass_hash CHAR(64) NOT NULL UNIQUE,
 code_hash CHAR(64) NOT NULL,
 attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
 issued_by BIGINT UNSIGNED NOT NULL,
 expires_at DATETIME NOT NULL,
 CONSTRAINT fk_admission_table FOREIGN KEY(table_id) REFERENCES tables(id),
 CONSTRAINT fk_admission_operator FOREIGN KEY(issued_by) REFERENCES users(id)
) ENGINE=InnoDB;
