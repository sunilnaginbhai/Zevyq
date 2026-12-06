import { useCallback, useEffect, useRef } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { chatApi } from './chat.session.js';
import { getApiError } from '../../auth/API/auth.api.js';
import {
  listRequested, listReceived, listFailed, messagesRequested, messagesReceived, messagesFailed,
  projectsRequested, projectsReceived, projectsFailed, projectCreated, projectUpdated, projectDeleted,
  conversationProjectChanged, projectOperationFailed,
  streamStarted, conversationCreated, chunkReceived, streamFinished, newChatStarted,
} from '../State/chat.slice.js';

const noMessages = [];
const referenceId = (value) => typeof value === 'string' ? value : value?.id || value?._id || null;
const normalize = (item) => ({
  ...item,
  id: item.id || item._id,
  projectId: item.projectId || referenceId(item.project),
});
function errorMessage(error) {
  if (error.isAxiosError) return getApiError(error).message;
  if (error instanceof SyntaxError) return 'The reply was interrupted. Please reload this chat.';
  if (error instanceof TypeError) return 'Unable to reach Zevyq. Check your connection and try again.';
  return error.message || 'Unable to reach Zevyq. Please try again.';
}

export function useChat() {
  const { conversationId } = useParams();
  const id = conversationId || 'new';
  const chat = useSelector((state) => state.chat);
  const dispatch = useDispatch();
  const store = useStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedProjectId = searchParams.get('projectId');
  const streamController = useRef(null);
  const messageController = useRef(null);
  const selectedId = useRef(id);
  useEffect(() => { selectedId.current = id; }, [id]);

  const loadConversations = useCallback(async (signal) => {
    const requestId = crypto.randomUUID();
    dispatch(listRequested(requestId));
    try {
      const conversations = (await chatApi.conversations(signal)).map(normalize)
        .sort((a, b) => new Date(b.lastMessage || b.lastUpdate || b.createdAt) - new Date(a.lastMessage || a.lastUpdate || a.createdAt));
      dispatch(listReceived({ requestId, conversations }));
    } catch (error) {
      if (!signal?.aborted) dispatch(listFailed({ requestId, error: errorMessage(error) }));
    }
  }, [dispatch]);

  const loadProjects = useCallback(async (signal) => {
    const requestId = crypto.randomUUID();
    dispatch(projectsRequested(requestId));
    try {
      const projects = (await chatApi.projects(signal)).map(normalize);
      dispatch(projectsReceived({ requestId, projects }));
    } catch (error) {
      if (!signal?.aborted) dispatch(projectsFailed({ requestId, error: errorMessage(error) }));
    }
  }, [dispatch]);

  const loadMessages = useCallback(async (targetId) => {
    if (targetId === 'new') return;
    messageController.current?.abort();
    const controller = new AbortController();
    messageController.current = controller;
    const requestId = crypto.randomUUID();
    dispatch(messagesRequested({ id: targetId, requestId }));
    try {
      const messages = (await chatApi.messages(targetId, controller.signal)).map(normalize)
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      dispatch(messagesReceived({ id: targetId, requestId, messages }));
    } catch (error) {
      if (!controller.signal.aborted) dispatch(messagesFailed({ id: targetId, requestId, error: errorMessage(error) }));
    }
  }, [dispatch]);

  useEffect(() => {
    const controller = new AbortController();
    void loadConversations(controller.signal);
    void loadProjects(controller.signal);
    return () => { controller.abort(); messageController.current?.abort(); streamController.current?.abort(); };
  }, [loadConversations, loadProjects]);

  useEffect(() => {
    const state = store.getState().chat;
    if (id !== 'new' && !state.messages[id] && state.stream?.id !== id) void loadMessages(id);
  }, [id, loadMessages, store]);

  function send(content) {
    const state = store.getState().chat;
    if (!content.trim() || streamController.current || state.stream?.status === 'streaming') return false;
    const requestId = crypto.randomUUID();
    const controller = new AbortController();
    streamController.current = controller;
    dispatch(streamStarted({ requestId, id, content: content.trim() }));
    void chatApi.send({
      content: content.trim(), conversation: conversationId, projectId: requestedProjectId, signal: controller.signal,
      onConversation: (conversation) => {
        if (store.getState().chat.stream?.requestId !== requestId) return;
        dispatch(conversationCreated({ requestId, conversation: { ...normalize(conversation), lastMessage: new Date().toISOString() } }));
        if (!conversationId && selectedId.current === 'new') navigate(`/chat/${conversation.id}`, { replace: true });
      },
      onChunk: (chunk) => dispatch(chunkReceived({ requestId, chunk })),
    }).then(() => dispatch(streamFinished({ requestId })))
      .catch((error) => dispatch(streamFinished({
        requestId, stopped: controller.signal.aborted,
        error: controller.signal.aborted ? null : `${errorMessage(error)} Your message may have been saved. Reload the chat before sending again.`,
      })))
      .finally(() => { if (streamController.current === controller) streamController.current = null; });
    return true;
  }

  function newChat(projectId = null) {
    if (store.getState().chat.stream?.status === 'streaming') return;
    dispatch(newChatStarted());
    navigate(projectId ? `/chat?projectId=${encodeURIComponent(projectId)}` : '/chat');
  }

  async function createProject(name) {
    const ownerId = store.getState().auth.user?.id;
    try {
      const project = normalize(await chatApi.createProject(name));
      dispatch(projectCreated({ ownerId, project }));
      return true;
    } catch (error) {
      dispatch(projectOperationFailed({ ownerId, error: errorMessage(error) }));
      return false;
    }
  }

  async function renameProject(projectId, name) {
    const ownerId = store.getState().auth.user?.id;
    try {
      dispatch(projectUpdated({ ownerId, project: normalize(await chatApi.renameProject(projectId, name)) }));
      return true;
    } catch (error) {
      dispatch(projectOperationFailed({ ownerId, error: errorMessage(error) }));
      return false;
    }
  }

  async function deleteProject(projectId) {
    const ownerId = store.getState().auth.user?.id;
    try {
      await chatApi.deleteProject(projectId);
      dispatch(projectDeleted({ id: projectId, ownerId }));
      return true;
    } catch (error) {
      dispatch(projectOperationFailed({ ownerId, error: errorMessage(error) }));
      return false;
    }
  }

  async function moveConversation(conversationId, projectId) {
    const ownerId = store.getState().auth.user?.id;
    try {
      await chatApi.moveConversation(conversationId, projectId || null);
      dispatch(conversationProjectChanged({ id: conversationId, projectId: projectId || null, ownerId }));
      return true;
    } catch (error) {
      dispatch(projectOperationFailed({ ownerId, error: errorMessage(error) }));
      return false;
    }
  }

  return {
    id, ...chat, currentMessages: chat.messages[id] || noMessages,
    title: chat.conversations.find((conversation) => conversation.id === id)?.title || 'New chat',
    loading: Boolean(chat.requests[id]), messageError: chat.errors[id],
    streaming: chat.stream?.status === 'streaming', currentStream: chat.stream?.id === id ? chat.stream : null,
    send, stop: () => streamController.current?.abort(), newChat,
    createProject, renameProject, deleteProject, moveConversation,
    retryProjects: () => { void loadProjects(); },
    reload: () => { void loadMessages(id); void loadConversations(); },
    retryList: () => { void loadConversations(); },
  };
}
