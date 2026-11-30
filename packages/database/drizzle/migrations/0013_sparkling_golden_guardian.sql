CREATE TABLE `planning_write_guards` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`actor_id` text NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER planning_write_access_check AFTER INSERT ON planning_write_guards
BEGIN
  SELECT RAISE(ABORT, 'planning_write_access_changed') WHERE NOT EXISTS (
    SELECT 1 FROM projects WHERE id = NEW.project_id AND status <> 'ARCHIVED'
      AND (owner_id = NEW.actor_id OR EXISTS (
        SELECT 1 FROM project_members
        WHERE project_id = NEW.project_id AND user_id = NEW.actor_id AND role = 'EDITOR'
      ))
  );
  DELETE FROM planning_write_guards WHERE id = NEW.id;
END;
