import { ArrowDown, ArrowUp, Check, Copy, Menu, MoreVertical, PanelLeftClose, PanelLeftOpen, Plus, Square, X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { NavLink } from 'react-router';
import { useAuth } from '../../auth/Hooks/useAuth.js';
import { AccountControls } from '../../auth/UI/components/AccountControls.jsx';
import { ErrorMessage, Spinner } from '../../auth/UI/components/Feedback.jsx';
import { useChat } from '../Hooks/useChat.js';
import { MessageContent } from './MessageContent.jsx';
import './chat.css';

const suggestions = [
  ['Think through an idea', 'Help me think through an idea. Ask me a few questions to get started.'],
  ['Make a plan', 'Help me make a practical plan. Ask me about my goal and the time I have.'],
  ['Learn something new', 'Help me understand a new topic. Ask what I want to learn and what I already know.'],
];

function ProjectNameForm({ project, onSave, onCancel }) {
  const inputId = useId();
  const [name, setName] = useState(project?.name || '');
  const [saving, setSaving] = useState(false);
  return <form className="chat-project-form" onSubmit={async (event) => {
    event.preventDefault();
    setSaving(true);
    if (await onSave(name)) onCancel();
    else setSaving(false);
  }}>
    <label className="sr-only" htmlFor={inputId}>{project ? 'Project name' : 'New project name'}</label>
    <input id={inputId} autoFocus maxLength={80} value={name} onChange={(event) => setName(event.target.value)}
      placeholder="Project name" required />
    <button type="submit" disabled={saving || !name.trim()}>{saving ? 'Saving…' : project ? 'Save' : 'Create'}</button>
    <button type="button" className="text-link" onClick={onCancel} disabled={saving}>Cancel</button>
  </form>;
}

function ConversationLink({ conversation, projects, onNavigate, onMove }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [opensAbove, setOpensAbove] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const menuId = useId();
  const actionsRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const dismissOutside = (event) => {
      if (!actionsRef.current?.contains(event.target)) setMenuOpen(false);
    };
    const dismiss = () => setMenuOpen(false);
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!copyStatus) return;
    const timeout = setTimeout(() => setCopyStatus(''), 2500);
    return () => clearTimeout(timeout);
  }, [copyStatus]);

  async function copyLink() {
    try {
      const url = new URL('/chat/' + encodeURIComponent(conversation.id), window.location.origin);
      await navigator.clipboard.writeText(url.href);
      setCopyStatus('Copied');
      setMenuOpen(false);
    } catch {
      setCopyStatus('Copy failed. Copy the URL from the address bar.');
      setMenuOpen(true);
    }
  }

  async function moveConversation(event) {
    if (await onMove(conversation.id, event.target.value)) setMenuOpen(false);
  }

  function toggleMenu(event) {
    if (!menuOpen) {
      const triggerBounds = event.currentTarget.getBoundingClientRect();
      const historyBounds = event.currentTarget.closest('.chat-history')?.getBoundingClientRect();
      setOpensAbove(Boolean(historyBounds && historyBounds.bottom - triggerBounds.bottom < 160));
    }
    setMenuOpen((open) => !open);
  }

  return <li className="chat-conversation-row">
    <NavLink to={'/chat/' + conversation.id} onClick={onNavigate} className={({ isActive }) => isActive ? 'is-active' : ''} title={conversation.title}>
      {conversation.title}
    </NavLink>
    <div ref={actionsRef} className={'chat-conversation-actions' + (opensAbove ? ' opens-above' : '')}>
      <button ref={triggerRef} type="button" className="chat-conversation-more" aria-label={`Conversation options for ${conversation.title}`}
        aria-expanded={menuOpen} aria-controls={menuId} title={copyStatus === 'Copied' ? 'Link copied' : 'Conversation options'}
        onClick={toggleMenu}>
        {copyStatus === 'Copied' ? <Check size={18} aria-hidden="true" /> : <MoreVertical size={18} aria-hidden="true" />}
      </button>
      {menuOpen && <div id={menuId} role="group" aria-label={`Conversation actions for ${conversation.title}`} className="chat-conversation-menu">
        <button type="button" onClick={copyLink}><Copy size={16} aria-hidden="true" />Copy link</button>
        {projects.length > 0 && <label className="chat-conversation-move">
          Move to
          <select aria-label={`Move ${conversation.title} to project`} value={conversation.projectId || ''} onChange={moveConversation}>
            <option value="">Regular chats</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </label>}
        {copyStatus.startsWith('Copy failed') && <p role="alert" className="chat-conversation-copy-error">{copyStatus}</p>}
      </div>}
      {copyStatus === 'Copied' && <span role="status" className="sr-only">Conversation link copied</span>}
    </div>
  </li>;
}

function ChatSidebar({ chat, onNew, onNavigate, onNewProjectChat, collapsed = false, toggleButton }) {
  const [projectForm, setProjectForm] = useState(undefined);
  const [editingProject, setEditingProject] = useState(null);
  async function saveProject(name) {
    return projectForm?.id
      ? chat.renameProject(projectForm.id, name.trim())
      : chat.createProject(name.trim());
  }
  function deleteProject(project) {
    if (window.confirm(`Delete “${project.name}”? Its conversations will stay in regular chat history.`)) {
      void chat.deleteProject(project.id);
    }
  }
  return <>
    <div className="chat-sidebar-brand">{!collapsed && <button type="button" onClick={onNew} disabled={chat.streaming} aria-label="Zevyq, new chat">Zevyq<span aria-hidden="true">.</span></button>}{toggleButton}</div>
    <button type="button" className="chat-new" title="New chat" aria-label="New chat" disabled={chat.streaming} onClick={onNew}>
      <Plus size={18} aria-hidden="true" />{!collapsed && 'New chat'}
    </button>
    {!collapsed && <nav className="chat-history" aria-label="Previous chats">
      <div className="chat-section-heading">
        <h2>Projects</h2>
        <button type="button" className="chat-project-add" aria-label="Create project" onClick={() => { setProjectForm({}); setEditingProject(null); }}>
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>
      {chat.projectError && <div className="chat-sidebar-status" role="alert">
        <p>{chat.projectError}</p>{chat.projectStatus === 'error' && <button className="text-link" onClick={chat.retryProjects}>Try again</button>}
      </div>}
      {projectForm !== undefined && !projectForm.id && <ProjectNameForm key="new-project" project={null}
        onSave={saveProject} onCancel={() => setProjectForm(undefined)} />}
      {chat.projectStatus === 'loading' && !chat.projects.length && <p role="status" className="chat-sidebar-status"><Spinner /> Loading projects…</p>}
      <ul className="chat-project-list">{chat.projects.map((project) => {
        const conversations = chat.conversations.filter((conversation) => conversation.projectId === project.id);
        return <li className="chat-project-item" key={project.id}>
          <details open>
            <summary title={project.name}>{project.name}</summary>
            <div className="chat-project-actions">
              <button type="button" onClick={() => onNewProjectChat(project.id)} disabled={chat.streaming}>New chat</button>
              <button type="button" onClick={() => { setProjectForm(project); setEditingProject(project.id); }}>Rename</button>
              <button type="button" onClick={() => deleteProject(project)}>Delete</button>
            </div>
            {editingProject === project.id && <ProjectNameForm project={project} onSave={saveProject}
              onCancel={() => { setProjectForm(undefined); setEditingProject(null); }} />}
            {conversations.length
              ? <ul>{conversations.map((conversation) => <ConversationLink key={conversation.id} conversation={conversation} projects={chat.projects}
                onNavigate={onNavigate} onMove={chat.moveConversation} />)}</ul>
              : <p className="chat-sidebar-status">No chats in this project yet.</p>}
          </details>
        </li>;
      })}</ul>
      <div className="chat-section-heading"><h2>Previous chats</h2></div>
      {chat.listStatus === 'loading' && !chat.conversations.length && <p role="status" className="chat-sidebar-status"><Spinner /> Loading chats…</p>}
      {chat.listError && <div className="chat-sidebar-status" role="alert"><p>{chat.listError}</p><button className="text-link" onClick={chat.retryList}>Try again</button></div>}
      {chat.listStatus === 'ready' && !chat.conversations.filter(({ projectId }) => !projectId).length
        && <p className="chat-sidebar-status">{chat.conversations.length ? 'No regular chats yet.' : 'Your conversations will appear here.'}</p>}
      <ul>{chat.conversations.filter(({ projectId }) => !projectId).map((conversation) => <ConversationLink key={conversation.id}
        conversation={conversation} projects={chat.projects} onNavigate={onNavigate} onMove={chat.moveConversation} />)}</ul>
    </nav>}
    <AccountControls compact={collapsed} />
  </>;
}

function CopyMessage({ content, label }) {
  const [status, setStatus] = useState('');
  useEffect(() => {
    if (!status) return;
    const timeout = setTimeout(() => setStatus(''), 2500);
    return () => clearTimeout(timeout);
  }, [status]);
  return <div className="chat-message-actions"><button className="chat-icon-button" aria-label={label} title={status || label}
    onClick={async () => {
      try { await navigator.clipboard.writeText(content); setStatus('Copied'); }
      catch { setStatus('Copy failed. Select the text to copy it.'); }
    }}>{status === 'Copied' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}</button>
    <span role="status" className={status.startsWith('Copy failed') ? 'chat-copy-error' : 'sr-only'}>{status}</span></div>;
}

function Composer({ onSend, onStop, onJumpToLatest, streaming, disabled, empty, showLatest, name, resetVersion }) {
  const [draft, setDraft] = useState('');
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const inputRef = useRef(null);
  // Only explicit navigation resets a draft. Stream metadata must not remount the input.
  const [lastReset, setLastReset] = useState(resetVersion);
  if (lastReset !== resetVersion) { setLastReset(resetVersion); setDraft(''); }
  useEffect(() => {
    const handlePointerDown = () => setKeyboardFocus(false);
    const handleKeyDown = (event) => {
      if (event.key === 'Tab') setKeyboardFocus(true);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);
  useLayoutEffect(() => {
    const input = inputRef.current;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 180) + 'px';
  }, [draft]);
  useEffect(() => { if (resetVersion) inputRef.current?.focus(); }, [resetVersion]);
  function submit(event) {
    event.preventDefault();
    if (!streaming && !disabled && onSend(draft)) { setDraft(''); inputRef.current?.focus(); }
  }
  return <div className={'chat-composer-dock' + (empty ? ' is-centered' : '')}>
    {showLatest && !empty && <button className="chat-jump chat-icon-button" aria-label="Jump to latest message" onClick={onJumpToLatest}><ArrowDown size={18} aria-hidden="true" /></button>}
    <section className="chat-welcome" aria-hidden={!empty} inert={!empty}>
      <p className="chat-welcome-brand">A little clarity, with Zevyq</p>
      <h2>{name ? name + ', what’s on your mind?' : 'What’s on your mind?'}</h2>
      <p>A question, a rough idea, a place to start.</p>
    </section>
    <form className={'chat-composer' + (keyboardFocus ? ' is-keyboard-focus' : '')} onSubmit={submit} aria-label="Message composer">
      <label htmlFor="chat-message" className="sr-only">Message Zevyq</label>
      <textarea id="chat-message" ref={inputRef} rows={1} value={draft} maxLength={3000}
        placeholder="Message Zevyq…" disabled={disabled}
        onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
        }} />
      <div className="chat-composer-actions">
        {draft.length > 2700 && <span className="chat-character-count">{draft.length}/3000</span>}
        {streaming ? <button type="button" className="chat-stop" onClick={onStop} aria-label="Stop" title="Stop response"><Square size={16} fill="currentColor" aria-hidden="true" /></button>
          : <button type="submit" className="chat-send" aria-label="Send" title="Send message" disabled={!draft.trim() || disabled}><ArrowUp size={20} aria-hidden="true" /></button>}
      </div>
    </form>
    <p className="chat-accuracy">Zevyq can make mistakes. Check important details.</p>
    <div className="chat-suggestions" aria-label="Suggested prompts" aria-hidden={!empty} inert={!empty}>
      {suggestions.map(([label, prompt]) => <button key={label} type="button" onClick={() => { setDraft(prompt); inputRef.current?.focus(); }}>{label}</button>)}
    </div>
  </div>;
}

function storedCollapse() {
  try { return localStorage.getItem('zevyq-sidebar-collapsed') === 'true'; } catch { return false; }
}

export function ChatPage() {
  const chat = useChat();
  const { user } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(storedCollapse);
  const [resetVersion, setResetVersion] = useState(0);
  const [showLatest, setShowLatest] = useState(false);
  const drawerRef = useRef(null);
  const menuRef = useRef(null);
  const viewportRef = useRef(null);
  const followRef = useRef(true);
  const empty = chat.id === 'new' && !chat.currentMessages.length;

  useEffect(() => { document.title = chat.title + ' · Zevyq'; return () => { document.title = 'Zevyq'; }; }, [chat.title]);
  useEffect(() => { followRef.current = true; }, [chat.id]);
  useLayoutEffect(() => {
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
  function toggleSidebar() {
    setCollapsed(!collapsed);
    try { localStorage.setItem('zevyq-sidebar-collapsed', String(!collapsed)); } catch { /* Preferences are optional. */ }
  }
  function resetDraft() { setResetVersion((value) => value + 1); }
  function newChat() { if (chat.streaming) return; chat.newChat(); resetDraft(); setDrawerOpen(false); }
  function navigateChat() { resetDraft(); setDrawerOpen(false); }
  function jumpToLatest() {
    followRef.current = true;
    viewportRef.current.scrollTo({
      top: viewportRef.current.scrollHeight,
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
    setShowLatest(false);
  }
  const currentStreaming = chat.currentStream?.status === 'streaming';
  return <div className={'chat-shell' + (collapsed ? ' sidebar-collapsed' : '')}>
    <a className="chat-skip sr-only focus:not-sr-only" href="#chat-main">Skip to conversation</a>
    <aside className="chat-sidebar chat-sidebar-desktop" aria-label="Chat sidebar">
      <ChatSidebar chat={chat} onNew={newChat} onNavigate={navigateChat} onNewProjectChat={(projectId) => { chat.newChat(projectId); resetDraft(); }}
        collapsed={collapsed}
        toggleButton={<button type="button" className="chat-icon-button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={toggleSidebar}>
          {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}</button>} />
    </aside>
    <dialog ref={drawerRef} className="chat-drawer" aria-label="Chat navigation" onCancel={() => setDrawerOpen(false)}
      onClose={() => { setDrawerOpen(false); menuRef.current?.focus(); }} onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX > bounds.right || event.clientX < bounds.left) setDrawerOpen(false);
      }}>
      <div className="chat-sidebar">{drawerOpen && <ChatSidebar chat={chat} onNew={newChat} onNavigate={navigateChat}
        onNewProjectChat={(projectId) => { chat.newChat(projectId); resetDraft(); setDrawerOpen(false); }}
        toggleButton={<button type="button" className="chat-icon-button" aria-label="Close sidebar" onClick={() => setDrawerOpen(false)}><X size={20} aria-hidden="true" /></button>} />}</div>
    </dialog>
    <main className="chat-workspace" id="chat-main" tabIndex={-1}>
      <header className="chat-header">
        <button ref={menuRef} type="button" className="chat-icon-button chat-menu-toggle" aria-label="Open sidebar" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}><Menu size={20} aria-hidden="true" /></button>
        <h1 title={chat.title}><span className="chat-desktop-title">{chat.title}</span><span className="chat-mobile-title">Zevyq</span></h1>
      </header>
      <div className="chat-stage" data-empty={empty}>
        <div className="chat-viewport" ref={viewportRef} onScroll={(event) => {
          const viewport = event.currentTarget;
          followRef.current = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 80;
          setShowLatest(!followRef.current);
        }}>
          <div className="chat-thread">
            {chat.loading && <p className="chat-loading" role="status"><Spinner /> Loading conversation…</p>}
            {chat.messageError && <><ErrorMessage>{chat.messageError}</ErrorMessage><button type="button" className="text-link" onClick={chat.reload}>Reload chat</button></>}
            <ol className="chat-messages" aria-label="Conversation messages">
              {chat.currentMessages.map((message, index) => <li key={message.id} className={'chat-message chat-message-' + message.role}>
                {message.role === 'user' ? <><div className="chat-user-bubble"><span className="sr-only">You: </span>{message.content}</div><CopyMessage content={message.content} label="Copy message" /></>
                  : <article aria-label={message.role === 'assistant' ? 'Zevyq response' : 'Tool response'}>
                    <div className="chat-assistant-name"><span aria-hidden="true" />{message.role === 'assistant' ? 'Zevyq' : 'Tool'}</div>
                    {message.content ? <MessageContent content={message.content} /> : currentStreaming ? <p className="chat-thinking"><Spinner /> Thinking…</p> : <p className="text-muted">No response received.</p>}
                    {message.content && !(currentStreaming && index === chat.currentMessages.length - 1) && <CopyMessage content={message.content} label="Copy response" />}
                  </article>}
              </li>)}
            </ol>
            {chat.currentStream?.error && <div className="chat-stream-notice"><ErrorMessage>{chat.currentStream.error}</ErrorMessage>
              <button className="text-link" onClick={chat.id === 'new' ? newChat : chat.reload}>{chat.id === 'new' ? 'Start a new chat' : 'Reload chat'}</button></div>}
            {chat.currentStream?.status === 'stopped' && <p role="status" className="chat-stream-notice">Reply stopped. <button className="text-link" onClick={chat.id === 'new' ? chat.retryList : chat.reload}>{chat.id === 'new' ? 'Refresh history' : 'Reload saved messages'}</button></p>}
          </div>
        </div>
        <Composer onSend={(content) => { followRef.current = true; return chat.send(content); }} onStop={chat.stop} onJumpToLatest={jumpToLatest}
          streaming={chat.streaming} disabled={chat.loading || Boolean(chat.messageError) || chat.currentStream?.status === 'error'}
          empty={empty} showLatest={showLatest} name={user.name?.trim().split(/\s+/)[0]} resetVersion={resetVersion} />
      </div>
      <span className="sr-only" role="status">{chat.streaming ? 'Zevyq is responding.' : chat.currentStream?.status === 'complete' ? 'Reply complete.' : ''}</span>
    </main>
  </div>;
}
