CREATE TABLE `pantry_item` (
	`item_id` text NOT NULL,
	`member_id` text NOT NULL,
	`name` text NOT NULL,
	`quantity` integer NOT NULL,
	`unit` text NOT NULL,
	`category` text NOT NULL,
	`location` text NOT NULL,
	`purchased_at` text NOT NULL,
	`source` text NOT NULL,
	`receipt_code` text,
	`created_at` text NOT NULL,
	PRIMARY KEY(`member_id`, `item_id`)
);
