CREATE TABLE loyalty_program (
 id TINYINT PRIMARY KEY,
 active TINYINT NOT NULL DEFAULT 0,
 cents_per_point INT UNSIGNED NULL,
 expiry_days INT UNSIGNED NULL
) ENGINE=InnoDB;
INSERT INTO loyalty_program(id,active) VALUES(1,0);

CREATE TABLE loyalty_accounts (
 customer_id BIGINT UNSIGNED PRIMARY KEY,
 enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_loyalty_account_customer FOREIGN KEY(customer_id) REFERENCES customers(id)
) ENGINE=InnoDB;

CREATE TABLE loyalty_rewards (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(120) NOT NULL,
 points INT UNSIGNED NOT NULL,
 active TINYINT NOT NULL DEFAULT 1,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE loyalty_credits (
 order_id BIGINT UNSIGNED PRIMARY KEY,
 customer_id BIGINT UNSIGNED NULL,
 points INT UNSIGNED NOT NULL,
 expires_at DATETIME NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_loyalty_credit_order FOREIGN KEY(order_id) REFERENCES orders(id),
 CONSTRAINT fk_loyalty_credit_account FOREIGN KEY(customer_id) REFERENCES loyalty_accounts(customer_id),
 INDEX idx_loyalty_credit_customer(customer_id,expires_at)
) ENGINE=InnoDB;

CREATE TABLE loyalty_redemptions (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 customer_id BIGINT UNSIGNED NOT NULL,
 reward_id BIGINT UNSIGNED NOT NULL,
 points INT UNSIGNED NOT NULL,
 request_key VARCHAR(80) NOT NULL UNIQUE,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_loyalty_redemption_account FOREIGN KEY(customer_id) REFERENCES loyalty_accounts(customer_id),
 CONSTRAINT fk_loyalty_redemption_reward FOREIGN KEY(reward_id) REFERENCES loyalty_rewards(id)
) ENGINE=InnoDB;

CREATE TABLE loyalty_allocations (
 redemption_id BIGINT UNSIGNED NOT NULL,
 order_id BIGINT UNSIGNED NOT NULL,
 points INT UNSIGNED NOT NULL,
 PRIMARY KEY(redemption_id,order_id),
 CONSTRAINT fk_loyalty_allocation_redemption FOREIGN KEY(redemption_id) REFERENCES loyalty_redemptions(id),
 CONSTRAINT fk_loyalty_allocation_credit FOREIGN KEY(order_id) REFERENCES loyalty_credits(order_id)
) ENGINE=InnoDB;
