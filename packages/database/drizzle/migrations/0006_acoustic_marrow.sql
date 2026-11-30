CREATE TABLE `project_ai_confirmation_guards` (
	`proposal_id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`project_id` text NOT NULL,
	`project_revision` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `assistant_turn_leases` (
	`message_id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`expires_at` integer NOT NULL,
	`project_id` text,
	`options` text NOT NULL,
	FOREIGN KEY (`message_id`) REFERENCES `assistant_messages`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `project_ai_proposals` ADD `project_revision` integer;
--> statement-breakpoint
CREATE TRIGGER project_ai_confirm_guard AFTER INSERT ON project_ai_confirmation_guards
BEGIN
  SELECT RAISE(ABORT, 'project_ai_proposal_missing') WHERE NOT EXISTS (
    SELECT 1 FROM project_ai_proposals
    WHERE id = NEW.proposal_id AND owner_id = NEW.owner_id AND project_id = NEW.project_id
  );
  SELECT RAISE(ABORT, 'project_ai_proposal_expired') WHERE EXISTS (
    SELECT 1 FROM project_ai_proposals
    WHERE id = NEW.proposal_id AND expires_at < unixepoch('subsec') * 1000
  );
  SELECT RAISE(ABORT, 'project_ai_project_missing') WHERE NOT EXISTS (
    SELECT 1 FROM projects WHERE id = NEW.project_id AND owner_id = NEW.owner_id
  );
  SELECT RAISE(ABORT, 'project_ai_proposal_stale') WHERE NOT EXISTS (
    SELECT 1 FROM projects
    JOIN project_ai_proposals ON project_ai_proposals.id = NEW.proposal_id
    WHERE projects.id = NEW.project_id AND projects.assistant_revision = NEW.project_revision
      AND (project_ai_proposals.project_revision IS NULL
        OR project_ai_proposals.project_revision = NEW.project_revision)
  );
  DELETE FROM project_ai_confirmation_guards WHERE proposal_id = NEW.proposal_id;
END;
