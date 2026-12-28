CREATE TABLE table_visits (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 table_id BIGINT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 closed_at DATETIME NULL,
 CONSTRAINT fk_table_visits_table FOREIGN KEY(table_id) REFERENCES tables(id),
 INDEX idx_table_visits_open(table_id,closed_at)
) ENGINE=InnoDB;

CREATE TABLE table_members (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 visit_id BIGINT UNSIGNED NOT NULL,
 name VARCHAR(60) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_table_members_visit FOREIGN KEY(visit_id) REFERENCES table_visits(id),
 INDEX idx_table_members_visit(visit_id)
) ENGINE=InnoDB;

ALTER TABLE orders
 ADD COLUMN table_member_id BIGINT UNSIGNED NULL,
 ADD CONSTRAINT fk_orders_table_member FOREIGN KEY(table_member_id) REFERENCES table_members(id);
