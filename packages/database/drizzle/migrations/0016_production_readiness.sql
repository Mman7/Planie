ALTER TABLE `ai_inference_budgets` ADD `day_started_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `ai_inference_budgets` ADD `daily_requests` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE inbox_items
SET task_id = NULL
WHERE task_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM tasks WHERE tasks.id = inbox_items.task_id
);
--> statement-breakpoint
CREATE TRIGGER inbox_detach_deleted_task AFTER DELETE ON tasks
BEGIN
  UPDATE inbox_items SET task_id = NULL WHERE task_id = OLD.id;
END;
