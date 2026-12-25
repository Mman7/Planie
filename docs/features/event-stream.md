# Shared event stream reader

The `@repo/shared` package exports `readEventStream`, an async generator for
reading server-sent events (SSE) from a web `ReadableStream<Uint8Array>`.
It is used by the web Assistant client and by the Gemini streaming provider.

## API

```ts
import { readEventStream } from "@repo/shared";

for await (const { event, data } of readEventStream(response.body)) {
  // `event` is the SSE event name and `data` is its payload.
}
```

The function accepts a response body rather than a `Response`, so callers must
check that the response has a body before calling it. Each yielded value has
this shape:

```ts
{
  event: string;
  data: string;
}
```

## Supported wire format

An event is terminated by an empty line. Both LF and CRLF line endings are
accepted. The reader uses the `event` field as the event name and collects all
`data` fields in the frame, joining multiple fields with a newline.

```text
event: progress
data: {"tool":"list_tasks"}

```

If a frame has data but no event field, `event` is `"message"`. Frames without
any `data` field are ignored. The current reader intentionally does not expose
other SSE fields such as `id`, `retry`, or comments.

Chunks do not need to align with event boundaries. The reader buffers incomplete
frames and uses a streaming `TextDecoder`, so a UTF-8 character split across
network chunks is decoded correctly. A frame cannot grow beyond 256,000
characters without a delimiter; exceeding that limit throws an error.

When iteration ends or the consumer stops early, the reader cancels the stream
and releases its reader lock. This prevents the response body from remaining
owned by the generator.

## Consumer responsibilities

`readEventStream` parses framing only. It does not parse JSON, validate payloads,
or interpret event names. Consumers should validate each payload according to
the event type and handle a stream that ends before the expected event arrives.

The Assistant stream uses this pattern:

```ts
for await (const { event, data } of readEventStream(response.body)) {
  const value: unknown = JSON.parse(data);

  if (event === "progress") {
    // Validate the progress payload and update the UI.
  } else if (event === "complete") {
    // Validate the final message and return it.
  } else if (event === "failure") {
    // Convert the server error payload into a user-facing error.
  }
}
```

The Gemini provider uses the same reader for `text/event-stream` responses and
concatenates the JSON text extracted from each data frame. For non-streaming
Gemini responses, it uses the ordinary JSON response path instead.

## Source

- [Event stream implementation](../../packages/shared/src/event-stream.ts)
- [Assistant stream consumer](../../apps/web/src/components/planner/assistant/assistant-stream.ts)
- [Gemini stream consumer](../../apps/api/src/modules/ai/providers/gemini/gemini.provider.ts)
