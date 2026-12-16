-- Um recebimento pode reunir vários pedidos da mesma mesa.
CREATE TABLE receipt_documents(
 receipt_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 reference_code CHAR(36) NOT NULL UNIQUE,
 sale_json JSON NOT NULL,
 environment VARCHAR(16) NOT NULL,
 issuer VARCHAR(14) NULL,
 state VARCHAR(24) NOT NULL DEFAULT 'NEW',
 request_json JSON NULL,
 response_json JSON NULL,
 updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 CONSTRAINT fk_document_receipt FOREIGN KEY(receipt_id) REFERENCES receipts(id)
) ENGINE=InnoDB;
