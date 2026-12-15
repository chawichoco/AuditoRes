ALTER TABLE `feedback`
ADD CONSTRAINT `feedback_rating_check`
CHECK (`rating` BETWEEN 1 AND 5);