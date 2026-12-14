
-- Run once after `npx prisma migrate dev --name init`.
-- Requires MySQL 8.0.16+ (enforces CHECK constraints).
ALTER TABLE `availability`
  ADD CONSTRAINT `availability_exactly_one_parent`
  CHECK (
    (`reservation_id` IS NOT NULL AND `blocked_id` IS NULL AND `status` = 'RESERVED')
    OR
    (`reservation_id` IS NULL AND `blocked_id` IS NOT NULL AND `status` = 'BLOCKED')
  );
