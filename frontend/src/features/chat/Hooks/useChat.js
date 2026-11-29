import { useCallback, useEffect, useRef } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { useNavigate, useParams } from 'react-router';
import { chatApi } from './chat.session.js';
import { getApiError } from '../../auth/API/auth.api.js';
import {
  listRequested, listReceived, listFailed, messagesRequested, messagesReceived, messagesFailed,
  streamStarted, conversationCreated, chunkReceived, streamFinished, newChatStarted,
} from '../State/chat.slice.js';

const noMessages = [];
const normalize = (item) => ({ ...item, id: item.id || item._id });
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
    return () => { controller.abort(); messageController.current?.abort(); streamController.current?.abort(); };
  }, [loadConversations]);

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
      content: content.trim(), conversation: conversationId, signal: controller.signal,
      onConversation: (conversation) => {
        if (store.getState().chat.stream?.requestId !== requestId) return;
        dispatch(conversationCreated({ requestId, conversation: { ...conversation, lastMessage: new Date().toISOString() } }));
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

  function newChat() {
    if (store.getState().chat.stream?.status === 'streaming') return;
    dispatch(newChatStarted()); navigate('/chat');
  }

  return {
    id, ...chat, currentMessages: chat.messages[id] || noMessages,
    title: chat.conversations.find((conversation) => conversation.id === id)?.title || 'New chat',
    loading: Boolean(chat.requests[id]), messageError: chat.errors[id],
    streaming: chat.stream?.status === 'streaming', currentStream: chat.stream?.id === id ? chat.stream : null,
    send, stop: () => streamController.current?.abort(), newChat,
    reload: () => { void loadMessages(id); void loadConversations(); },
    retryList: () => { void loadConversations(); },
  };
}
