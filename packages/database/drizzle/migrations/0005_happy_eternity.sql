ALTER TABLE `projects` ADD `assistant_revision` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_project AFTER UPDATE OF owner_id, name, description, color, icon, status, priority, start_date, due_date, archived_at ON projects
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1 WHERE id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_phases_insert AFTER INSERT ON phases
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1 WHERE id IN (NEW.project_id);
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_phases_update AFTER UPDATE ON phases
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1 WHERE id IN (OLD.project_id, NEW.project_id);
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_phases_delete AFTER DELETE ON phases
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1 WHERE id IN (OLD.project_id);
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_tasks_insert AFTER INSERT ON tasks
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1 WHERE id IN (NEW.project_id);
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_tasks_update AFTER UPDATE ON tasks
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1 WHERE id IN (OLD.project_id, NEW.project_id);
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_tasks_delete AFTER DELETE ON tasks
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1 WHERE id IN (OLD.project_id);
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_milestones_insert AFTER INSERT ON milestones
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1 WHERE id IN (NEW.project_id);
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_milestones_update AFTER UPDATE ON milestones
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1 WHERE id IN (OLD.project_id, NEW.project_id);
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_milestones_delete AFTER DELETE ON milestones
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1 WHERE id IN (OLD.project_id);
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_task_dependencies_insert AFTER INSERT ON task_dependencies
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1 WHERE id IN (SELECT project_id FROM tasks WHERE id IN (NEW.task_id));
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_task_dependencies_update AFTER UPDATE ON task_dependencies
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1 WHERE id IN (SELECT project_id FROM tasks WHERE id IN (OLD.task_id, NEW.task_id));
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_task_dependencies_delete AFTER DELETE ON task_dependencies
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1 WHERE id IN (SELECT project_id FROM tasks WHERE id IN (OLD.task_id));
END;
--> statement-breakpoint
CREATE TRIGGER assistant_confirm_revision BEFORE INSERT ON assistant_messages
WHEN NEW.role = 'TOOL' AND NEW.message_type = 'TOOL_RESULT'
 AND json_extract(NEW.metadata, '$.decision') = 'confirm'
BEGIN
  SELECT RAISE(ABORT, 'assistant_stale_proposal') WHERE NOT EXISTS (
    SELECT 1
    FROM assistant_messages AS proposal
    JOIN assistant_conversations AS conversation ON conversation.id = proposal.conversation_id
    JOIN projects AS project ON project.id = conversation.project_id AND project.owner_id = conversation.user_id
    WHERE proposal.id = json_extract(NEW.metadata, '$.proposalId')
      AND proposal.message_type = 'ACTION_PROPOSAL'
      AND proposal.conversation_id = NEW.conversation_id
      AND project.id = json_extract(proposal.metadata, '$.projectId')
      AND project.assistant_revision = json_extract(proposal.metadata, '$.revision')
      AND json_extract(proposal.metadata, '$.expiresAt') > unixepoch('now') * 1000
  );
END;
