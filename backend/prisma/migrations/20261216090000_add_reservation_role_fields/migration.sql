ALTER TABLE `reservations`
ADD COLUMN `requester_role` VARCHAR(50)
NOT NULL DEFAULT 'Staff',
ADD COLUMN `organization` VARCHAR(150) NULL;