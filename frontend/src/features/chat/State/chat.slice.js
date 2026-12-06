import { createSlice } from '@reduxjs/toolkit';
import { sessionCleared, sessionReceived } from '../../auth/State/auth.slice.js';

const initialState = {
  owner: null, conversations: [], messages: {}, requests: {}, errors: {},
  projects: [], projectStatus: 'idle', projectRequest: null, projectError: null,
  listStatus: 'idle', listRequest: null, listError: null, stream: null,
};

const chatSlice = createSlice({
  name: 'chat', initialState,
  reducers: {
    listRequested(state, { payload }) {
      state.listRequest = payload; state.listStatus = 'loading'; state.listError = null;
    },
    listReceived(state, { payload }) {
      if (state.listRequest !== payload.requestId) return;
      const current = state.conversations.find(({ id }) => id === state.stream?.id);
      state.conversations = current && !payload.conversations.some(({ id }) => id === current.id)
        ? [current, ...payload.conversations] : payload.conversations;
      state.listStatus = 'ready';
    },
    listFailed(state, { payload }) {
      if (state.listRequest !== payload.requestId) return;
      state.listStatus = 'error'; state.listError = payload.error;
    },
    projectsRequested(state, { payload }) {
      state.projectRequest = payload; state.projectStatus = 'loading'; state.projectError = null;
    },
    projectsReceived(state, { payload }) {
      if (state.projectRequest !== payload.requestId) return;
      state.projects = payload.projects;
      state.projectStatus = 'ready';
    },
    projectsFailed(state, { payload }) {
      if (state.projectRequest !== payload.requestId) return;
      state.projectStatus = 'error'; state.projectError = payload.error;
    },
    projectCreated(state, { payload }) {
      if (state.owner !== payload.ownerId) return;
      state.projects = [...state.projects.filter(({ id }) => id !== payload.project.id), payload.project];
      state.projectError = null;
    },
    projectUpdated(state, { payload }) {
      if (state.owner !== payload.ownerId) return;
      state.projects = state.projects.map((project) => project.id === payload.project.id ? payload.project : project);
      state.projectError = null;
    },
    projectDeleted(state, { payload }) {
      if (state.owner !== payload.ownerId) return;
      state.projects = state.projects.filter(({ id }) => id !== payload.id);
      state.conversations = state.conversations.map((conversation) =>
        conversation.projectId === payload.id ? { ...conversation, projectId: null } : conversation);
      state.projectError = null;
    },
    conversationProjectChanged(state, { payload }) {
      if (state.owner !== payload.ownerId) return;
      state.conversations = state.conversations.map((conversation) =>
        conversation.id === payload.id ? { ...conversation, projectId: payload.projectId } : conversation);
      state.projectError = null;
    },
    projectOperationFailed(state, { payload }) {
      if (state.owner !== payload.ownerId) return;
      state.projectError = payload.error;
    },
    messagesRequested(state, { payload }) {
      state.requests[payload.id] = payload.requestId; delete state.errors[payload.id];
    },
    messagesReceived(state, { payload }) {
      if (state.requests[payload.id] !== payload.requestId) return;
      if (state.stream?.id !== payload.id || state.stream.status !== 'streaming') {
        state.messages[payload.id] = payload.messages;
        if (state.stream?.id === payload.id) state.stream = null;
      }
      delete state.requests[payload.id];
    },
    messagesFailed(state, { payload }) {
      if (state.requests[payload.id] !== payload.requestId) return;
      state.errors[payload.id] = payload.error; delete state.requests[payload.id];
    },
    streamStarted(state, { payload }) {
      state.stream = { requestId: payload.requestId, id: payload.id, status: 'streaming', error: null };
      delete state.requests[payload.id];
      delete state.errors[payload.id];
      const messages = state.messages[payload.id] ||= [];
      messages.push({ id: `${payload.requestId}-user`, role: 'user', content: payload.content });
      messages.push({ id: `${payload.requestId}-assistant`, role: 'assistant', content: '' });
    },
    conversationCreated(state, { payload }) {
      if (state.stream?.requestId !== payload.requestId) return;
      const previousId = state.stream.id;
      if (previousId !== payload.conversation.id) {
        state.messages[payload.conversation.id] = state.messages[previousId];
        delete state.messages[previousId];
      }
      state.stream.id = payload.conversation.id;
      state.conversations = [payload.conversation, ...state.conversations.filter(({ id }) => id !== payload.conversation.id)];
    },
    chunkReceived(state, { payload }) {
      if (state.stream?.requestId !== payload.requestId) return;
      const messages = state.messages[state.stream.id];
      messages[messages.length - 1].content += payload.chunk;
    },
    streamFinished(state, { payload }) {
      if (state.stream?.requestId !== payload.requestId) return;
      state.stream.status = payload.stopped ? 'stopped' : payload.error ? 'error' : 'complete';
      state.stream.error = payload.error || null;
    },
    newChatStarted(state) {
      if (state.stream?.status === 'streaming') return;
      delete state.messages.new;
      state.stream = null;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(sessionCleared, () => initialState);
    builder.addCase(sessionReceived, (state, { payload }) => {
      if (state.owner && state.owner !== payload.user.id) return { ...initialState, owner: payload.user.id };
      state.owner = payload.user.id;
    });
  },
});

export const {
  listRequested, listReceived, listFailed, messagesRequested, messagesReceived, messagesFailed,
  projectsRequested, projectsReceived, projectsFailed, projectCreated, projectUpdated, projectDeleted,
  conversationProjectChanged, projectOperationFailed,
  streamStarted, conversationCreated, chunkReceived, streamFinished, newChatStarted,
} = chatSlice.actions;
export default chatSlice.reducer;
