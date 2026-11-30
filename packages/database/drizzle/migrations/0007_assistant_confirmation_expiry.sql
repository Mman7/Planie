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
    JOIN projects AS project ON project.id = conversation.project_id AND project.owner_id = conversation.user_id
    WHERE proposal.id = json_extract(NEW.metadata, '$.proposalId')
      AND proposal.message_type = 'ACTION_PROPOSAL'
      AND proposal.conversation_id = NEW.conversation_id
      AND project.id = json_extract(proposal.metadata, '$.projectId')
      AND project.assistant_revision = json_extract(proposal.metadata, '$.revision')
  );
END;
