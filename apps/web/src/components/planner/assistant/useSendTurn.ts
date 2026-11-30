import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { assistantApi, type ChatInput } from "./assistant-api";

interface ChatQueryKeys {
  conversations: string[];
  history: (id: string) => string[];
}

export function useSendTurn(keys: ChatQueryKeys) {
  const client = useQueryClient();
  const [retryInput, setRetryInput] = useState<ChatInput>();
  const [tool, setTool] = useState("");
  const [pending, setPending] = useState<ChatInput>();

  async function sendTurn(id: string, input: ChatInput) {
    setPending(input);
    try {
      const reply = await assistantApi.send(id, input, setTool);
      if (reply.messageType === "ERROR") {
        throw new Error(reply.content);
      }
      setRetryInput(undefined);
    } catch (failure) {
      const messages = await assistantApi.messages(id).catch(() => []);
      const savedReply = messages.find(
        ({ requestId, role }) => requestId === input.requestId && role === "ASSISTANT",
      );
      if (savedReply && savedReply.messageType !== "ERROR") {
        setRetryInput(undefined);
        return;
      }
      if (savedReply) {
        // A saved error is terminal for its request ID. Trying again starts a new turn.
        setRetryInput({ ...input, requestId: crypto.randomUUID() });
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
      setPending(undefined);
      setTool("");
    }
  }

  return { sendTurn, retryInput, setRetryInput, tool, pending };
}
