CREATE TABLE `community_attachment` (
	`attachment_id` text PRIMARY KEY NOT NULL,
	`member_id` text NOT NULL,
	`file_name` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `community_comment` (
	`comment_id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`member_id` text NOT NULL,
	`author` text NOT NULL,
	`content` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `favorite` (
	`member_id` text NOT NULL,
	`recipe_id` integer NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`member_id`, `recipe_id`)
);
--> statement-breakpoint
CREATE TABLE `mealprep_inventory` (
	`inventory_id` text PRIMARY KEY NOT NULL,
	`member_id` text NOT NULL,
	`recipe_id` integer,
	`food_name` text NOT NULL,
	`made_date` text NOT NULL,
	`initial_quantity` integer NOT NULL,
	`remaining_quantity` integer NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `community_like` (
	`member_id` text NOT NULL,
	`post_id` text NOT NULL,
	PRIMARY KEY(`member_id`, `post_id`)
);
--> statement-breakpoint
CREATE TABLE `member` (
	`member_id` text PRIMARY KEY NOT NULL,
	`member_name` text NOT NULL,
	`email` text,
	`phone` text,
	`joined_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `community` (
	`post_id` text PRIMARY KEY NOT NULL,
	`member_id` text NOT NULL,
	`author` text NOT NULL,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`category` text NOT NULL,
	`photo_id` text,
	`created_at` text NOT NULL
);
