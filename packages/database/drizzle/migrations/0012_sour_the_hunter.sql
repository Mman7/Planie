CREATE TABLE `inbox_items` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`project_id` text,
	`task_id` text,
	`kind` text NOT NULL,
	`text` text NOT NULL,
	`dedupe_key` text,
	`read_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `inbox_items_user_idx` ON `inbox_items` (`user_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `inbox_items_dedupe_idx` ON `inbox_items` (`user_id`,`dedupe_key`);--> statement-breakpoint
CREATE TABLE `project_activity` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`text` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `project_activity_project_idx` ON `project_activity` (`project_id`,`created_at`);
--> statement-breakpoint
CREATE TRIGGER activity_task_insert AFTER INSERT ON tasks
BEGIN
  INSERT INTO project_activity (id, project_id, text, created_at)
  SELECT lower(hex(randomblob(16))), id, 'Added task: ' || NEW.title, round(unixepoch('subsec') * 1000)
  FROM projects WHERE id = NEW.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER activity_task_update AFTER UPDATE ON tasks
WHEN NEW.title IS NOT OLD.title OR NEW.description IS NOT OLD.description OR NEW.status IS NOT OLD.status OR NEW.due_date IS NOT OLD.due_date OR NEW.assignee_id IS NOT OLD.assignee_id OR NEW.phase_id IS NOT OLD.phase_id
BEGIN
  INSERT INTO project_activity (id, project_id, text, created_at)
  SELECT lower(hex(randomblob(16))), id, 'Updated task: ' || NEW.title, round(unixepoch('subsec') * 1000)
  FROM projects WHERE id = NEW.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER activity_task_delete AFTER DELETE ON tasks
BEGIN
  INSERT INTO project_activity (id, project_id, text, created_at)
  SELECT lower(hex(randomblob(16))), id, 'Removed task: ' || OLD.title, round(unixepoch('subsec') * 1000)
  FROM projects WHERE id = OLD.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER activity_phase_insert AFTER INSERT ON phases
BEGIN
  INSERT INTO project_activity (id, project_id, text, created_at)
  SELECT lower(hex(randomblob(16))), id, 'Added phase: ' || NEW.name, round(unixepoch('subsec') * 1000)
  FROM projects WHERE id = NEW.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER activity_phase_update AFTER UPDATE ON phases
WHEN NEW.name IS NOT OLD.name OR NEW.description IS NOT OLD.description OR NEW.end_date IS NOT OLD.end_date OR NEW.is_on_hold IS NOT OLD.is_on_hold
BEGIN
  INSERT INTO project_activity (id, project_id, text, created_at)
  SELECT lower(hex(randomblob(16))), id, 'Updated phase: ' || NEW.name, round(unixepoch('subsec') * 1000)
  FROM projects WHERE id = NEW.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER activity_phase_delete AFTER DELETE ON phases
BEGIN
  INSERT INTO project_activity (id, project_id, text, created_at)
  SELECT lower(hex(randomblob(16))), id, 'Removed phase: ' || OLD.name, round(unixepoch('subsec') * 1000)
  FROM projects WHERE id = OLD.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER activity_milestone_insert AFTER INSERT ON milestones
BEGIN
  INSERT INTO project_activity (id, project_id, text, created_at)
  SELECT lower(hex(randomblob(16))), id, 'Added milestone: ' || NEW.title, round(unixepoch('subsec') * 1000)
  FROM projects WHERE id = NEW.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER activity_milestone_update AFTER UPDATE ON milestones
WHEN NEW.title IS NOT OLD.title OR NEW.description IS NOT OLD.description OR NEW.status IS NOT OLD.status OR NEW.due_date IS NOT OLD.due_date
BEGIN
  INSERT INTO project_activity (id, project_id, text, created_at)
  SELECT lower(hex(randomblob(16))), id, 'Updated milestone: ' || NEW.title, round(unixepoch('subsec') * 1000)
  FROM projects WHERE id = NEW.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER activity_milestone_delete AFTER DELETE ON milestones
BEGIN
  INSERT INTO project_activity (id, project_id, text, created_at)
  SELECT lower(hex(randomblob(16))), id, 'Removed milestone: ' || OLD.title, round(unixepoch('subsec') * 1000)
  FROM projects WHERE id = OLD.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER activity_project_update AFTER UPDATE ON projects
WHEN NEW.name IS NOT OLD.name OR NEW.status IS NOT OLD.status OR NEW.owner_id IS NOT OLD.owner_id
BEGIN
  INSERT INTO project_activity (id, project_id, text, created_at)
  SELECT lower(hex(randomblob(16))), id, 'Updated project: ' || NEW.name, round(unixepoch('subsec') * 1000)
  FROM projects WHERE id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER inbox_task_assigned_insert AFTER INSERT ON tasks
WHEN NEW.assignee_id IS NOT NULL
BEGIN
  INSERT INTO inbox_items (id, user_id, project_id, task_id, kind, text, created_at)
  SELECT lower(hex(randomblob(16))), NEW.assignee_id, NEW.project_id, NEW.id, 'ASSIGNMENT', 'Assigned to you: ' || NEW.title, round(unixepoch('subsec') * 1000);
END;
--> statement-breakpoint
CREATE TRIGGER inbox_task_assigned_update AFTER UPDATE OF assignee_id ON tasks
WHEN NEW.assignee_id IS NOT NULL AND NEW.assignee_id IS NOT OLD.assignee_id
BEGIN
  INSERT INTO inbox_items (id, user_id, project_id, task_id, kind, text, created_at)
  SELECT lower(hex(randomblob(16))), NEW.assignee_id, NEW.project_id, NEW.id, 'ASSIGNMENT', 'Assigned to you: ' || NEW.title, round(unixepoch('subsec') * 1000);
END;
--> statement-breakpoint
CREATE TRIGGER inbox_comment_insert AFTER INSERT ON comments
BEGIN
  INSERT INTO inbox_items (id, user_id, project_id, task_id, kind, text, created_at)
  SELECT lower(hex(randomblob(16))), assignee_id, project_id, id, 'COMMENT', 'New comment on: ' || title, round(unixepoch('subsec') * 1000)
  FROM tasks WHERE id = NEW.task_id AND assignee_id IS NOT NULL AND assignee_id <> NEW.user_id;
END;
--> statement-breakpoint
CREATE TRIGGER inbox_invitation_accepted AFTER UPDATE OF used_at ON project_invitations
WHEN OLD.used_at IS NULL AND NEW.used_at IS NOT NULL
BEGIN
  INSERT INTO inbox_items (id, user_id, project_id, kind, text, created_at)
  SELECT lower(hex(randomblob(16))), owner_id, id, 'INVITATION', 'A member accepted an invitation to ' || name, round(unixepoch('subsec') * 1000)
  FROM projects WHERE id = NEW.project_id;
END;
