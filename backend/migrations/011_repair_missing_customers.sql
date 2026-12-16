-- Repara bancos cujo historico registra 009_customers.sql, mas a tabela nao existe.
-- CREATE TABLE IF NOT EXISTS nao altera registros existentes.
-- Se havia clientes perdidos, somente um backup permite recupera-los.
CREATE TABLE IF NOT EXISTS customers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(13) NOT NULL UNIQUE,
  profile_cipher TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX(name)
) ENGINE=InnoDB;
