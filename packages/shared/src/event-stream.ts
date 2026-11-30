interface ServerEvent {
  event: string;
  data: string;
}

function readFrame(frame: string): ServerEvent | undefined {
  const lines = frame.split(/\r?\n/);
  const data = lines
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).replace(/^ /, ""));
  if (!data.length) {
    return undefined;
  }
  const name = lines
    .find((line) => line.startsWith("event:"))
    ?.slice(6)
    .trim();
  return { event: name?.length ? name : "message", data: data.join("\n") };
}

export async function* readEventStream(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) {
        break;
      }
      buffer += decoder.decode(chunk.value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() ?? "";
      yield* frames.map(readFrame).filter((event) => event !== undefined);
      if (buffer.length > 256_000) {
        throw new Error("Event stream frame exceeds size limit");
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
