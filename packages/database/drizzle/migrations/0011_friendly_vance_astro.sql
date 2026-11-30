CREATE TABLE `project_invitations` (
	`token` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`role` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`used_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`used_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `project_invitations_project_idx` ON `project_invitations` (`project_id`);--> statement-breakpoint
CREATE TABLE `project_members` (
	`project_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`joined_at` integer NOT NULL,
	PRIMARY KEY(`project_id`, `user_id`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `project_members_user_idx` ON `project_members` (`user_id`);
--> statement-breakpoint
DROP TRIGGER project_ai_confirm_guard;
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
    SELECT 1 FROM projects WHERE id = NEW.project_id AND status <> 'ARCHIVED'
      AND (owner_id = NEW.owner_id OR EXISTS (
        SELECT 1 FROM project_members
        WHERE project_id = NEW.project_id AND user_id = NEW.owner_id AND role = 'EDITOR'
      ))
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
--> statement-breakpoint
DROP TRIGGER assistant_confirm_revision;
--> statement-breakpoint
CREATE TRIGGER assistant_confirm_revision BEFORE INSERT ON assistant_messages
WHEN NEW.role = 'TOOL' AND NEW.message_type = 'TOOL_RESULT'
 AND json_extract(NEW.metadata, '$.decision') = 'confirm'
BEGIN
  SELECT RAISE(ABORT, 'assistant_expired_proposal') WHERE EXISTS (
    SELECT 1 FROM assistant_messages AS proposal
    WHERE proposal.id = json_extract(NEW.metadata, '$.proposalId')
      AND proposal.message_type = 'ACTION_PROPOSAL'
      AND proposal.conversation_id = NEW.conversation_id
      AND json_extract(proposal.metadata, '$.expiresAt') <= ROUND(unixepoch('subsec') * 1000)
  );
  SELECT RAISE(ABORT, 'assistant_stale_proposal') WHERE NOT EXISTS (
    SELECT 1
    FROM assistant_messages AS proposal
    JOIN assistant_conversations AS conversation ON conversation.id = proposal.conversation_id
    JOIN projects AS project ON project.id = conversation.project_id
    WHERE proposal.id = json_extract(NEW.metadata, '$.proposalId')
      AND proposal.message_type = 'ACTION_PROPOSAL'
      AND proposal.conversation_id = NEW.conversation_id
      AND project.id = json_extract(proposal.metadata, '$.projectId')
      AND project.status <> 'ARCHIVED'
      AND (project.owner_id = conversation.user_id OR EXISTS (
        SELECT 1 FROM project_members
        WHERE project_id = project.id AND user_id = conversation.user_id AND role = 'EDITOR'
      ))
      AND project.assistant_revision = json_extract(proposal.metadata, '$.revision')
  );
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_members_insert AFTER INSERT ON project_members
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1
  WHERE id = NEW.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_members_update AFTER UPDATE ON project_members
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1
  WHERE id = NEW.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER assistant_revision_members_delete AFTER DELETE ON project_members
BEGIN
  UPDATE projects SET assistant_revision = assistant_revision + 1
  WHERE id = OLD.project_id;
END;
