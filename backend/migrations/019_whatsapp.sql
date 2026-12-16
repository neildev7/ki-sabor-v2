ALTER TABLE orders ADD COLUMN entry_source ENUM('WHATSAPP') NULL;

CREATE TABLE whatsapp_sessions (
  id CHAR(43) PRIMARY KEY,
  state_cipher TEXT NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX (expires_at)
) ENGINE=InnoDB;

CREATE TABLE whatsapp_messages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event_hash CHAR(64) NOT NULL UNIQUE,
  contact_key CHAR(43) NOT NULL,
  payload_cipher TEXT NULL,
  reply_cipher TEXT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  available_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  INDEX (completed_at, available_at, id),
  INDEX (contact_key, completed_at, id),
  INDEX (created_at)
) ENGINE=InnoDB;
