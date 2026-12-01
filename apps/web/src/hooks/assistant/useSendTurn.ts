import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { assistantApi, type ChatInput } from "@/components/planner/assistant/assistant-api";

interface ChatQueryKeys {
  conversations: string[];
  history: (id: string) => string[];
}

export function useSendTurn(keys: ChatQueryKeys, conversationId: string) {
  const client = useQueryClient();
  const [retry, setRetry] = useState<{ id: string; input: ChatInput }>();
  const [tool, setTool] = useState("");
  const [sending, setSending] = useState<{ id: string; input: ChatInput }>();

  function setRetryInput(input: ChatInput, id: string) {
    setRetry({ id, input });
  }

  async function sendTurn(id: string, input: ChatInput) {
    setRetryInput(input, id);
    setSending({ id, input });
    try {
      const reply = await assistantApi.send(id, input, setTool);
      if (reply.messageType === "ERROR") {
        throw new Error(reply.content);
      }
      setRetry(undefined);
    } catch (failure) {
      const messages = await assistantApi.messages(id).catch(() => []);
      const savedReply = messages.find(
        ({ requestId, role }) => requestId === input.requestId && role === "ASSISTANT",
      );
      if (savedReply && savedReply.messageType !== "ERROR") {
        setRetry(undefined);
        return;
      }
      if (savedReply) {
        // A saved error is terminal for its request ID. Trying again starts a new turn.
        setRetryInput({ ...input, requestId: crypto.randomUUID() }, id);
      }
      throw failure;
    } finally {
      // A new conversation can start fetching history before this turn is saved.
      // Cancel that request so invalidation fetches the saved messages.
      await client.cancelQueries({ queryKey: keys.history(id) });
      await Promise.all([
        client.invalidateQueries({ queryKey: keys.history(id) }),
        client.invalidateQueries({ queryKey: keys.conversations }),
      ]);
      setSending(undefined);
      setTool("");
    }
  }

  const isCurrent = sending?.id === conversationId;
  return {
    sendTurn,
    retryInput: retry?.id === conversationId ? retry.input : undefined,
    setRetryInput,
    tool: isCurrent ? tool : "",
    pending: isCurrent ? sending.input : undefined,
  };
}
