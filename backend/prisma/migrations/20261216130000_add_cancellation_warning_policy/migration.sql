-- Persistent cancellation warnings and five-month booking restriction.
-- Existing users receive zero warnings and no active booking ban.
ALTER TABLE `users`
  ADD COLUMN `cancellation_warnings` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `booking_ban_until` DATETIME(3) NULL;
