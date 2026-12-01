CREATE TABLE `ai_inference_budgets` (
	`user_id` text PRIMARY KEY NOT NULL,
	`started_at` integer NOT NULL,
	`requests` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TRIGGER task_dependency_insert_integrity BEFORE INSERT ON task_dependencies
BEGIN
  SELECT RAISE(ABORT, 'task_dependency_self') WHERE NEW.task_id = NEW.depends_on_task_id;
  SELECT RAISE(ABORT, 'task_dependency_scope') WHERE NOT EXISTS (
    SELECT 1 FROM tasks AS dependent JOIN tasks AS prerequisite
      ON prerequisite.id = NEW.depends_on_task_id AND prerequisite.project_id = dependent.project_id
    WHERE dependent.id = NEW.task_id
  );
  SELECT RAISE(ABORT, 'task_dependency_cycle') WHERE EXISTS (
    WITH RECURSIVE ancestors(id) AS (
      SELECT NEW.depends_on_task_id
      UNION
      SELECT edge.depends_on_task_id FROM task_dependencies AS edge JOIN ancestors ON edge.task_id = ancestors.id
    )
    SELECT 1 FROM ancestors WHERE id = NEW.task_id
  );
END;
--> statement-breakpoint
CREATE TRIGGER task_dependency_update_integrity BEFORE UPDATE OF task_id, depends_on_task_id ON task_dependencies
WHEN NEW.task_id IS NOT OLD.task_id OR NEW.depends_on_task_id IS NOT OLD.depends_on_task_id
BEGIN
  SELECT RAISE(ABORT, 'task_dependency_self') WHERE NEW.task_id = NEW.depends_on_task_id;
  SELECT RAISE(ABORT, 'task_dependency_scope') WHERE NOT EXISTS (
    SELECT 1 FROM tasks AS dependent JOIN tasks AS prerequisite
      ON prerequisite.id = NEW.depends_on_task_id AND prerequisite.project_id = dependent.project_id
    WHERE dependent.id = NEW.task_id
  );
  SELECT RAISE(ABORT, 'task_dependency_cycle') WHERE EXISTS (
    WITH RECURSIVE ancestors(id) AS (
      SELECT NEW.depends_on_task_id
      UNION
      SELECT edge.depends_on_task_id FROM task_dependencies AS edge JOIN ancestors ON edge.task_id = ancestors.id
      WHERE edge.id <> OLD.id
    )
    SELECT 1 FROM ancestors WHERE id = NEW.task_id
  );
END;
