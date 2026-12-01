import { z } from "zod";
import { readEventStream } from "@repo/shared";
import { API_URL, reportSessionExpired } from "@/lib/auth";
import type { ChatInput } from "./assistant-api";

const messageSchema = z.object({
  id: z.string(),
  requestId: z.string(),
  content: z.string(),
  metadata: z.unknown(),
  role: z.enum(["USER", "ASSISTANT", "TOOL"]),
  messageType: z.enum(["TEXT", "ACTION_PROPOSAL", "TOOL_RESULT", "ERROR"]),
});
const errorSchema = z.object({ error: z.object({ message: z.string() }) });
const progressSchema = z.object({ tool: z.string() });

function failWith(payload: unknown): never {
  const parsed = errorSchema.safeParse(payload);
  throw new Error(
    parsed.success ? parsed.data.error.message : "The Assistant could not complete your request.",
  );
}

export async function sendStreaming(
  path: string,
  input: ChatInput,
  onProgress: (tool: string) => void,
) {
  const response = await fetch(API_URL + path, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    reportSessionExpired(response);
    failWith(await response.json().catch(() => null));
  }
  if (!response.body) {
    throw new Error("The connection ended before the Assistant replied.");
  }
  for await (const { event, data } of readEventStream(response.body)) {
    const value: unknown = JSON.parse(data);
    if (event === "complete") {
      return messageSchema.parse(value);
    }
    if (event === "failure") {
      failWith(value);
    }
    if (event === "progress") {
      onProgress(progressSchema.parse(value).tool);
    }
  }
  throw new Error("The connection ended before the Assistant replied.");
}
