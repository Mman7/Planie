CREATE TABLE `assistant_conversation_summaries` (
	`conversation_id` text NOT NULL,
	`project_scope` text NOT NULL,
	`through_id` text NOT NULL,
	`through_at` integer NOT NULL,
	`content` text NOT NULL,
	PRIMARY KEY(`conversation_id`, `project_scope`),
	FOREIGN KEY (`conversation_id`) REFERENCES `assistant_conversations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `assistant_tool_calls` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`message_id` text NOT NULL,
	`name` text NOT NULL,
	`arguments` text NOT NULL,
	`result` text NOT NULL,
	FOREIGN KEY (`message_id`) REFERENCES `assistant_messages`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `assistant_tool_calls_message_idx` ON `assistant_tool_calls` (`message_id`,`id`);