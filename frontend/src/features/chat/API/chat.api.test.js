import { describe, expect, it, vi } from 'vitest';
import { createChatApi } from './chat.api.js';

function response(parts, headers = { 'content-type': 'text/event-stream' }) {
  const encoder = new TextEncoder();
  return new Response(new ReadableStream({
    start(controller) { parts.forEach((part) => controller.enqueue(typeof part === 'string' ? encoder.encode(part) : part)); controller.close(); },
  }), { headers });
}

function setup(fetchImpl) {
  const dependencies = {
    client: { get: vi.fn() }, getAccessToken: vi.fn(() => 'current-token'),
    refreshSession: vi.fn(), onExpired: vi.fn(), fetchImpl,
  };
  return { api: createChatApi(dependencies), ...dependencies };
}

describe('chat API', () => {
  it('decodes split SSE events, CRLF boundaries, Unicode, and structured text chunks', async () => {
    const bytes = new TextEncoder().encode('data: {"conversationId":"one","title":"A thought"}\r\n\r\ndata: {"chunk":"Hello 🌍"}\n\ndata: {"chunk":[{"type":"text","text":"!"}]}\n\n');
    const fetchImpl = vi.fn().mockResolvedValue(response(Array.from(bytes, (byte) => new Uint8Array([byte]))));
    const { api } = setup(fetchImpl);
    const onConversation = vi.fn();
    const onChunk = vi.fn();
    await api.send({ content: 'Hi', onConversation, onChunk });
    expect(onConversation).toHaveBeenCalledWith({ id: 'one', title: 'A thought' });
    expect(onChunk.mock.calls.map(([chunk]) => chunk).join('')).toBe('Hello 🌍!');
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({ content: 'Hi' });
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe('Bearer current-token');
  });

  it('refreshes once on 401 before retrying with the new token and existing conversation', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(new Response('', { status: 401 }))
      .mockResolvedValueOnce(response(['data: {"chunk":"Done"}\n\n']));
    const { api, refreshSession, getAccessToken } = setup(fetchImpl);
    refreshSession.mockImplementation(() => { getAccessToken.mockReturnValue('refreshed-token'); });
    await api.send({ content: 'Next', conversation: 'one', onChunk: vi.fn(), onConversation: vi.fn() });
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[1][1].headers.Authorization).toBe('Bearer refreshed-token');
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body).conversation).toBe('one');
  });

  it('clears an expired session without retrying a failed refresh', async () => {
    const { api, refreshSession, onExpired, fetchImpl } = setup(vi.fn().mockResolvedValue(new Response('', { status: 401 })));
    refreshSession.mockRejectedValue({ response: { status: 401 } });
    await expect(api.send({ content: 'Hello' })).rejects.toEqual({ response: { status: 401 } });
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('rejects malformed and empty streams rather than reporting a completed reply', async () => {
    const { api } = setup(vi.fn().mockResolvedValueOnce(response(['data: {"chunk":']))
      .mockResolvedValueOnce(response([': heartbeat\n\n'])));
    await expect(api.send({ content: 'Hi' })).rejects.toThrow();
    await expect(api.send({ content: 'Hi' })).rejects.toThrow('No reply was received');
  });

  it('surfaces API errors and does not automatically retry messages', async () => {
    const { api, fetchImpl } = setup(vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'Conversation not found' }), { status: 404 })));
    await expect(api.send({ content: 'Hi' })).rejects.toThrow('Conversation not found');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('passes cancellation through and never retries an aborted send', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Stopped', 'AbortError')));
    }));
    const { api } = setup(fetchImpl);
    const pending = api.send({ content: 'Hi', signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toHaveProperty('name', 'AbortError');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
