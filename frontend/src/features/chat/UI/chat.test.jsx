import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../../app/routes.jsx';
import authReducer, { sessionReceived, sessionCleared } from '../../auth/State/auth.slice.js';
import chatReducer from '../State/chat.slice.js';
import { chatApi } from '../Hooks/chat.session.js';

vi.mock('../Hooks/chat.session.js', () => ({ chatApi: { conversations: vi.fn(), messages: vi.fn(), send: vi.fn() } }));
vi.mock('../../auth/Hooks/session.js', () => ({ initializeSession: vi.fn(), authApi: {} }));

function setup(path = '/chat', authenticated = true) {
  const store = configureStore({ reducer: { auth: authReducer, chat: chatReducer } });
  store.dispatch(authenticated ? sessionReceived({ accessToken: 'test-token', user: { id: 'user', name: 'Sam Patel', email: 'sam@example.com' } }) : sessionCleared());
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<Provider store={store}><RouterProvider router={router} /></Provider>);
  return { user: userEvent.setup(), store, router };
}

beforeEach(() => {
  vi.resetAllMocks();
  chatApi.conversations.mockResolvedValue([]);
  chatApi.messages.mockResolvedValue([]);
  window.localStorage.clear();
});

describe('chat workspace', () => {
  it('protects chat routes with the existing session gate', () => {
    setup('/chat', false);
    expect(screen.getByRole('heading', { name: 'Sign in to Zevyq' })).toBeVisible();
    expect(chatApi.conversations).not.toHaveBeenCalled();
  });

  it('keeps the theme control out of the chat header', () => {
    setup();
    expect(within(screen.getByRole('banner')).queryByRole('button', { name: /color theme/i })).not.toBeInTheDocument();
  });

  it('reserves the composer focus indicator for keyboard navigation', async () => {
    const { user } = setup();
    const input = screen.getByRole('textbox', { name: 'Message Zevyq' });
    const composer = screen.getByRole('form', { name: 'Message composer' });
    await user.click(input);
    expect(composer).not.toHaveClass('is-keyboard-focus');
    await user.keyboard('{Tab}');
    expect(composer).toHaveClass('is-keyboard-focus');
    await user.click(input);
    expect(composer).not.toHaveClass('is-keyboard-focus');
  });

  it('loads real history and selected messages, and copies code without rendering HTML', async () => {
    chatApi.conversations.mockResolvedValue([{ _id: 'saved', title: 'Saved conversation' }]);
    chatApi.messages.mockResolvedValue([{ _id: 'message', role: 'assistant', content: '## A useful answer\n\n```json\n{"safe": true}\n```\n\n<script>alert(1)</script>' }]);
    const { user } = setup('/chat/saved');
    expect(await screen.findByRole('heading', { name: 'A useful answer' })).toBeVisible();
    expect(screen.getByText('<script>alert(1)</script>')).toBeVisible();
    expect(document.querySelector('.chat-thread script')).toBeNull();
    expect(screen.getByRole('link', { name: 'Saved conversation' })).toHaveAttribute('aria-current', 'page');
    await user.click(screen.getByRole('button', { name: 'Copy json block' }));
    expect(await navigator.clipboard.readText()).toBe('{"safe": true}');
    expect(screen.getByRole('button', { name: 'Copy json block' })).toHaveTextContent('Copied');
  });

  it('sends multiline drafts, streams a response, and navigates to the persisted conversation', async () => {
    let finish;
    chatApi.send.mockImplementation(({ onConversation, onChunk }) => {
      onConversation({ id: 'saved', title: 'A real title' });
      onChunk('A streamed answer');
      return new Promise((resolve) => { finish = resolve; });
    });
    const { user, router } = setup();
    const input = screen.getByRole('textbox', { name: 'Message Zevyq' });
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await user.type(input, 'First line');
    await user.keyboard('{Shift>}{Enter}{/Shift}Second line');
    expect(chatApi.send).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(await screen.findByText('A streamed answer')).toBeVisible();
    expect(chatApi.send.mock.calls[0][0].content).toBe('First line\nSecond line');
    expect(router.state.location.pathname).toBe('/chat/saved');
    expect(screen.getByRole('button', { name: 'Stop' })).toBeVisible();
    finish();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeVisible());
    expect(chatApi.messages).not.toHaveBeenCalled();
  });

  it('stops the active stream and offers a persisted-history reload', async () => {
    chatApi.send.mockImplementation(({ signal, onConversation }) => {
      onConversation({ id: 'saved', title: 'A thought' });
      return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('Stopped', 'AbortError'))));
    });
    const { user } = setup();
    await user.type(screen.getByRole('textbox', { name: 'Message Zevyq' }), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await user.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(await screen.findByText('Reply stopped.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Reload saved messages' }));
    await waitFor(() => expect(chatApi.messages).toHaveBeenCalledWith('saved', expect.any(AbortSignal)));
  });

  it('shows recoverable history errors without inventing conversations', async () => {
    chatApi.conversations.mockRejectedValueOnce(new Error('History unavailable'));
    const { user } = setup();
    expect(await screen.findByRole('alert')).toHaveTextContent('History unavailable');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    const nav = screen.getByRole('navigation', { name: 'Previous chats' });
    expect(await within(nav).findByText('Your conversations will appear here.')).toBeVisible();
  });
});
