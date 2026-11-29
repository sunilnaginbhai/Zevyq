import { describe, expect, it } from 'vitest';
import reducer, { chunkReceived, conversationCreated, streamStarted, streamFinished, messagesRequested, messagesReceived, listRequested, listReceived } from './chat.slice.js';
import { sessionCleared, sessionReceived } from '../../auth/State/auth.slice.js';

describe('chat session isolation', () => {
  it('moves an optimistic conversation to its persisted ID and accumulates chunks', () => {
    let state = reducer(undefined, streamStarted({ id: 'new', requestId: 'send', content: 'A question' }));
    state = reducer(state, conversationCreated({ requestId: 'send', conversation: { id: 'saved', title: 'A thought' } }));
    state = reducer(state, chunkReceived({ requestId: 'send', chunk: 'An answer' }));
    expect(state.messages.new).toBeUndefined();
    expect(state.messages.saved[1].content).toBe('An answer');
    expect(state.conversations[0].id).toBe('saved');
  });

  it('ignores responses arriving after logout or from another account', () => {
    let state = reducer(undefined, sessionReceived({ user: { id: 'first' } }));
    state = reducer(state, listRequested('list'));
    state = reducer(state, streamStarted({ id: 'new', requestId: 'send', content: 'Private question' }));
    state = reducer(state, sessionReceived({ user: { id: 'second' } }));
    expect(state.messages).toEqual({});
    state = reducer(state, sessionCleared());
    state = reducer(state, chunkReceived({ requestId: 'send', chunk: 'Private answer' }));
    state = reducer(state, listReceived({ requestId: 'list', conversations: [{ id: 'private' }] }));
    expect(state.messages).toEqual({});
    expect(state.conversations).toEqual([]);
  });

  it('prevents an older history request from replacing a live reply, then allows recovery', () => {
    let state = reducer(undefined, messagesRequested({ id: 'saved', requestId: 'old' }));
    state = reducer(state, streamStarted({ id: 'saved', requestId: 'send', content: 'Question' }));
    state = reducer(state, messagesReceived({ id: 'saved', requestId: 'old', messages: [] }));
    expect(state.messages.saved).toHaveLength(2);
    state = reducer(state, streamFinished({ requestId: 'send', error: 'Interrupted' }));
    state = reducer(state, messagesRequested({ id: 'saved', requestId: 'reload' }));
    state = reducer(state, messagesReceived({ id: 'saved', requestId: 'reload', messages: [{ id: 'real', content: 'Saved response' }] }));
    expect(state.stream).toBeNull();
    expect(state.messages.saved[0].id).toBe('real');
  });
});
