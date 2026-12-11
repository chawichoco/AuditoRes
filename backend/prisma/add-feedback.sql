-- Run this once against the existing AuditoRes MySQL database if you already
-- created the original schema and are adding feedback afterward.
CREATE TABLE IF NOT EXISTS `feedback` (
  `feedback_id` INT NOT NULL AUTO_INCREMENT,
  `reservation_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `rating` INT NOT NULL,
  `comment` TEXT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`feedback_id`),
  UNIQUE KEY `feedback_reservation_id_key` (`reservation_id`),
  KEY `feedback_user_id_created_at_idx` (`user_id`, `created_at`),
  CONSTRAINT `feedback_reservation_id_fkey` FOREIGN KEY (`reservation_id`) REFERENCES `reservations` (`reservation_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `feedback_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `feedback_rating_check` CHECK (`rating` >= 1 AND `rating` <= 5)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
