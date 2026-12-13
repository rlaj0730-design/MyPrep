CREATE TABLE `cooked_recipe` (
	`member_id` text NOT NULL,
	`recipe_id` integer NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`member_id`, `recipe_id`)
);
--> statement-breakpoint
CREATE TABLE `hidden_recipe` (
	`member_id` text NOT NULL,
	`recipe_id` integer NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`member_id`, `recipe_id`)
);
