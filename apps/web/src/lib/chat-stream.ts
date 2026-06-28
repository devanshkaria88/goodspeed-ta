import { apiBaseUrl, getAccessToken } from './api';
import type { MessageDto, ProviderId } from './api-types';

export interface StreamHandlers {
  onDelta: (delta: string) => void;
  onDone: (payload: { userMessage: MessageDto; assistantMessage: MessageDto }) => void;
  onError: (message: string) => void;
}

/** Optional mid-chat provider/model switch sent alongside the message. */
export interface StreamOverride {
  providerId?: ProviderId;
  model?: string;
}

/**
 * Streams an assistant reply over Server-Sent Events. openapi-fetch cannot stream,
 * so this is a thin transport; the payload types are still the generated contract
 * types (MessageDto), keeping the frontend honest about API shapes.
 */
export async function streamMessage(
  conversationId: string,
  content: string,
  handlers: StreamHandlers,
  override?: StreamOverride,
): Promise<void> {
  const token = await getAccessToken();
  const response = await fetch(
    `${apiBaseUrl}/conversations/${conversationId}/messages/stream`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ content, ...override }),
    },
  );

  if (!response.ok || !response.body) {
    handlers.onError('The assistant could not respond. Check your provider key.');
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  // SSE frames are separated by a blank line.
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let separator = buffer.indexOf('\n\n');
    while (separator !== -1) {
      const frame = buffer.slice(0, separator);
      buffer = buffer.slice(separator + 2);
      dispatchFrame(frame, handlers);
      separator = buffer.indexOf('\n\n');
    }
  }
}

function dispatchFrame(frame: string, handlers: StreamHandlers): void {
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of frame.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
  }
  if (dataLines.length === 0) return;

  const payload = JSON.parse(dataLines.join('\n'));
  if (event === 'delta') handlers.onDelta(payload.delta ?? '');
  else if (event === 'done') handlers.onDone(payload);
  else if (event === 'error') handlers.onError(payload.message ?? 'Streaming failed');
}
