ALTER TABLE users
  ADD COLUMN last_activity_at DATETIME NULL,
  ADD KEY users_last_activity_at_idx (last_activity_at);

UPDATE users
SET last_activity_at = UTC_TIMESTAMP()
WHERE last_activity_at IS NULL;

ALTER TABLE users
  MODIFY COLUMN last_activity_at DATETIME NOT NULL;
