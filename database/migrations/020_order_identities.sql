CREATE TABLE order_identities(
  order_id BIGINT UNSIGNED PRIMARY KEY,
  cpf_cipher TEXT NOT NULL,
  CONSTRAINT fk_order_identity_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;
