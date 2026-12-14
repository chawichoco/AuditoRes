-- AlterTable
ALTER TABLE `users` ADD COLUMN `account_status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    MODIFY `is_active` BOOLEAN NOT NULL DEFAULT false;
