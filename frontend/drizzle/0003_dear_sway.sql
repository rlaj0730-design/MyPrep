CREATE TABLE `community_view` (
	`post_id` text NOT NULL,
	`member_id` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`post_id`, `member_id`)
);
