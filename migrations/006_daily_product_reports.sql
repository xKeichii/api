CREATE TABLE product_additions (
  product_id BIGINT UNSIGNED NOT NULL,
  added_at TIMESTAMP NOT NULL,
  PRIMARY KEY (product_id),
  KEY product_additions_added_at_idx (added_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO product_additions (product_id, added_at)
SELECT id, added_at FROM products;

CREATE TABLE daily_product_reports (
  report_date DATE NOT NULL,
  total_products BIGINT UNSIGNED NOT NULL,
  generated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (report_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
