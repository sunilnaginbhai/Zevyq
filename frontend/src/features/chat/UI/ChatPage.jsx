import { Menu, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router';
import { useAuth } from '../../auth/Hooks/useAuth.js';
import { ThemeControl } from '../../auth/UI/components/PageShell.jsx';
import { ErrorMessage, Spinner } from '../../auth/UI/components/Feedback.jsx';
import { useChat } from '../Hooks/useChat.js';
import { MessageContent } from './MessageContent.jsx';
import './chat.css';

function ChatSidebar({ chat, user, onNavigate, closeButton }) {
  const name = user.name || user.email?.split('@')[0] || 'Your account';
  return (
    <>
      <div className="chat-sidebar-brand"><Link to="/chat" onClick={onNavigate}>Zevyq</Link>{closeButton}</div>
      <button type="button" className="chat-new" disabled={chat.streaming} onClick={() => { chat.newChat(); onNavigate?.(); }}>
        <Plus size={18} aria-hidden="true" /> New chat
      </button>
      <nav className="chat-history" aria-label="Previous chats">
        <h2>Previous chats</h2>
        {chat.listStatus === 'loading' && !chat.conversations.length && <p role="status" className="chat-sidebar-status"><Spinner /> Loading chats…</p>}
        {chat.listError && <div className="chat-sidebar-status" role="alert"><p>{chat.listError}</p><button className="text-link" onClick={chat.retryList}>Try again</button></div>}
        {chat.listStatus === 'ready' && !chat.conversations.length && <p className="chat-sidebar-status">Your conversations will appear here.</p>}
        <ul>
          {chat.conversations.map(({ id, title }) => <li key={id}>
            <NavLink to={`/chat/${id}`} onClick={onNavigate} className={({ isActive }) => isActive ? 'is-active' : ''} title={title}>{title}</NavLink>
          </li>)}
        </ul>
      </nav>
      <footer className="chat-profile">
        <Link to="/account" aria-label="Open your account" onClick={onNavigate}>
          <span className="chat-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
          <span className="chat-profile-text"><span>{name}</span><span>{user.email}</span></span>
        </Link>
      </footer>
    </>
  );
}

function Composer({ onSend, onStop, streaming, disabled }) {
  const [draft, setDraft] = useState('');
  const inputRef = useRef(null);
  useEffect(() => {
    const input = inputRef.current;
    if (input) { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 160)}px`; }
  }, [draft]);
  function submit(event) {
    event.preventDefault();
    if (!streaming && !disabled && onSend(draft)) setDraft('');
  }
  return (
    <div className="chat-composer-dock">
      <form className="chat-composer" onSubmit={submit} aria-label="Message composer">
        <label htmlFor="chat-message" className="sr-only">Message Zevyq</label>
        <textarea id="chat-message" ref={inputRef} rows={1} value={draft} maxLength={3000}
          placeholder={streaming ? 'Zevyq is thinking…' : 'Message Zevyq…'}
          className={streaming ? 'is-thinking' : ''} disabled={disabled || streaming}
          aria-describedby="chat-input-hint" onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
          }} />
        <div className="chat-composer-actions">
          <span id="chat-input-hint" className="sr-only">Enter to send. Shift and Enter for a new line. Maximum 3000 characters.</span>
          {draft.length > 2700 && <span className="chat-character-count">{draft.length}/3000</span>}
          {streaming ? <button type="button" className="chat-stop" onClick={onStop}>Stop</button>
            : <button type="submit" className="chat-send" disabled={!draft.trim() || disabled}>Send</button>}
        </div>
      </form>
      <p className="chat-accuracy">Zevyq can make mistakes. Check important details.</p>
    </div>
  );
}

export function ChatPage() {
  const chat = useChat();
  const { user } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef(null);
  const menuRef = useRef(null);
  const viewportRef = useRef(null);
  const followRef = useRef(true);

  useEffect(() => {
    document.title = `${chat.title} · Zevyq`;
    return () => { document.title = 'Zevyq'; };
  }, [chat.title]);
  useEffect(() => { followRef.current = true; }, [chat.id]);
  useEffect(() => {
    const viewport = viewportRef.current;
    if (viewport && followRef.current) viewport.scrollTop = viewport.scrollHeight;
  }, [chat.currentMessages, chat.id]);
  useEffect(() => {
    if (drawerOpen) drawerRef.current?.showModal();
    else if (drawerRef.current?.open) drawerRef.current.close();
  }, [drawerOpen]);
  useEffect(() => {
    const media = window.matchMedia?.('(min-width: 768px)');
    const closeOnDesktop = () => { if (media.matches) setDrawerOpen(false); };
    media?.addEventListener('change', closeOnDesktop);
    return () => media?.removeEventListener('change', closeOnDesktop);
  }, []);

  const closeDrawer = () => setDrawerOpen(false);
  const currentStreaming = chat.currentStream?.status === 'streaming';
  return (
    <div className="chat-shell">
      <a className="chat-skip sr-only focus:not-sr-only" href="#chat-main">Skip to conversation</a>
      <aside className="chat-sidebar chat-sidebar-desktop" aria-label="Chat sidebar"><ChatSidebar chat={chat} user={user} /></aside>
      <dialog ref={drawerRef} className="chat-drawer" aria-label="Chat navigation" onCancel={closeDrawer}
        onClose={() => { setDrawerOpen(false); menuRef.current?.focus(); }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (event.clientX > bounds.right || event.clientX < bounds.left) closeDrawer();
        }}>
        <div className="chat-sidebar">
          {drawerOpen && <ChatSidebar chat={chat} user={user} onNavigate={closeDrawer}
            closeButton={<button type="button" className="chat-icon-button" aria-label="Close sidebar" onClick={closeDrawer}><X size={20} /></button>} />}
        </div>
      </dialog>
      <main className="chat-workspace" id="chat-main">
        <header className="chat-header">
          <button ref={menuRef} type="button" className="chat-icon-button chat-menu-toggle" aria-label="Open sidebar" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}><Menu size={20} /></button>
          <h1 title={chat.title}><span className="chat-desktop-title">{chat.title}</span><span className="chat-mobile-title">Zevyq</span></h1>
          <ThemeControl compact />
        </header>
        <div className="chat-viewport" ref={viewportRef} onScroll={(event) => {
          const viewport = event.currentTarget;
          followRef.current = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 80;
        }}>
          <div className="chat-thread">
            {chat.loading && <p className="chat-loading" role="status"><Spinner /> Loading conversation…</p>}
            {chat.messageError && <><ErrorMessage>{chat.messageError}</ErrorMessage><button type="button" className="text-link" onClick={chat.reload}>Reload chat</button></>}
            {!chat.loading && !chat.messageError && !chat.currentMessages.length && <section className="chat-empty">
              <span className="chat-assistant-name"><span aria-hidden="true" /> Zevyq</span>
              <h2>A fresh perspective starts here.</h2>
              <p>Ask a question, work through an idea, or make something your own.</p>
            </section>}
            <ol className="chat-messages" aria-label="Conversation messages">
              {chat.currentMessages.map((message) => <li key={message.id} className={`chat-message chat-message-${message.role}`}>
                {message.role === 'user' ? <div className="chat-user-bubble"><span className="sr-only">You: </span>{message.content}</div>
                  : <article aria-label={message.role === 'assistant' ? 'Zevyq response' : 'Tool response'}>
                    <div className="chat-assistant-name"><span aria-hidden="true" />{message.role === 'assistant' ? 'Zevyq' : 'Tool'}</div>
                    {message.content ? <MessageContent content={message.content} /> : currentStreaming ? <p className="chat-thinking"><Spinner /> Thinking…</p> : <p className="text-muted">No response received.</p>}
                  </article>}
              </li>)}
            </ol>
            {chat.currentStream?.error && <div className="chat-stream-notice"><ErrorMessage>{chat.currentStream.error}</ErrorMessage>
              <button className="text-link" onClick={chat.id === 'new' ? chat.newChat : chat.reload}>{chat.id === 'new' ? 'Start a new chat' : 'Reload chat'}</button></div>}
            {chat.currentStream?.status === 'stopped' && <p role="status" className="chat-stream-notice">Reply stopped. <button className="text-link" onClick={chat.id === 'new' ? chat.retryList : chat.reload}>{chat.id === 'new' ? 'Refresh history' : 'Reload saved messages'}</button></p>}
          </div>
        </div>
        <span className="sr-only" role="status">{chat.streaming ? 'Zevyq is responding.' : chat.currentStream?.status === 'complete' ? 'Reply complete.' : ''}</span>
        <Composer key={chat.id} onSend={chat.send} onStop={chat.stop} streaming={chat.streaming}
          disabled={chat.loading || Boolean(chat.messageError) || chat.currentStream?.status === 'error'} />
      </main>
    </div>
  );
}
