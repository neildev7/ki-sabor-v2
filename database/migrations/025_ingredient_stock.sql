CREATE TABLE stock_ingredients (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(100) NOT NULL UNIQUE,
 unit ENUM('G','ML','UN') NOT NULL,
 minimum_milli BIGINT NOT NULL DEFAULT 0,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE stock_recipes (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 product_id BIGINT UNSIGNED NOT NULL,
 size_code VARCHAR(30) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_stock_recipe_product FOREIGN KEY(product_id) REFERENCES products(id),
 INDEX idx_stock_recipe_version(product_id,size_code,id)
) ENGINE=InnoDB;

CREATE TABLE stock_recipe_lines (
 recipe_id BIGINT UNSIGNED NOT NULL,
 ingredient_id BIGINT UNSIGNED NOT NULL,
 quantity_milli BIGINT NOT NULL,
 PRIMARY KEY(recipe_id,ingredient_id),
 CONSTRAINT fk_stock_line_recipe FOREIGN KEY(recipe_id) REFERENCES stock_recipes(id),
 CONSTRAINT fk_stock_line_ingredient FOREIGN KEY(ingredient_id) REFERENCES stock_ingredients(id)
) ENGINE=InnoDB;

CREATE TABLE order_stock_plans (
 order_id BIGINT UNSIGNED PRIMARY KEY,
 missing_recipes INT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_stock_plan_order FOREIGN KEY(order_id) REFERENCES orders(id)
) ENGINE=InnoDB;

CREATE TABLE order_stock_usage (
 order_id BIGINT UNSIGNED NOT NULL,
 ingredient_id BIGINT UNSIGNED NOT NULL,
 quantity_milli BIGINT NOT NULL,
 PRIMARY KEY(order_id,ingredient_id),
 CONSTRAINT fk_stock_usage_order FOREIGN KEY(order_id) REFERENCES orders(id),
 CONSTRAINT fk_stock_usage_ingredient FOREIGN KEY(ingredient_id) REFERENCES stock_ingredients(id)
) ENGINE=InnoDB;

CREATE TABLE stock_movements (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 ingredient_id BIGINT UNSIGNED NOT NULL,
 order_id BIGINT UNSIGNED NULL,
 quantity_milli BIGINT NOT NULL,
 kind ENUM('ENTRY','ADJUSTMENT','CONSUMPTION') NOT NULL,
 reason VARCHAR(200) NOT NULL,
 request_key VARCHAR(80) NULL UNIQUE,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_stock_order_ingredient(order_id,ingredient_id),
 CONSTRAINT fk_stock_move_ingredient FOREIGN KEY(ingredient_id) REFERENCES stock_ingredients(id),
 CONSTRAINT fk_stock_move_order FOREIGN KEY(order_id) REFERENCES orders(id),
 INDEX idx_stock_move_ingredient(ingredient_id,created_at)
) ENGINE=InnoDB;
