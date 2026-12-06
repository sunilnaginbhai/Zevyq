import { Check, ChevronUp, LogOut, Settings, Sun, RefreshCw, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { useAccount } from '../../Hooks/useAuth.js';
import { getStoredTheme, setTheme, subscribeTheme, themeOptions } from './PageShell.jsx';
import { ErrorMessage, Spinner } from './Feedback.jsx';

export function AccountControls({ compact = false }) {
  const { user, pending, error, notice, logout, reloadProfile } = useAccount();
  const theme = useSyncExternalStore(subscribeTheme, getStoredTheme);
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(null);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const dialogRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();
  const titleId = useId();
  const name = user.name || user.email?.split('@')[0] || 'Your account';

  useEffect(() => {
    if (!open) { setAppearanceOpen(false); return; }
    menuRef.current?.querySelector('[role="menuitem"]')?.focus();
    const dismiss = (event) => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  useEffect(() => {
    if (!settings) return;
    const dialog = dialogRef.current;
    dialog.showModal();
    dialog.querySelector('[aria-label="Close settings"]')?.focus();
  }, [settings]);

  function closeSettings() {
    const dialog = dialogRef.current;
    if (!dialog?.open || dialog.dataset.closing) return;
    dialog.dataset.closing = 'true';
    const finish = () => {
      if (!dialog.isConnected) return;
      dialog.close();
      delete dialog.dataset.closing;
      setSettings(null);
      triggerRef.current?.focus();
    };
    if (!dialog.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) finish();
    else dialog.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(8px)' }],
      { duration: 200, easing: 'ease-out' }).finished.then(finish, finish);
  }

  function showSettings() { setOpen(false); setAppearanceOpen(false); setSettings('account'); }
  function menuKeys(event) {
    const items = [...menuRef.current.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')];
    const index = items.indexOf(document.activeElement);
    const next = event.key === 'ArrowDown' ? (index + 1) % items.length
      : event.key === 'ArrowUp' ? (index - 1 + items.length) % items.length
        : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : null;
    if (next !== null) { event.preventDefault(); items[next].focus(); }
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); triggerRef.current?.focus(); }
  }

  return <div ref={rootRef} className={`chat-profile${compact ? ' is-compact' : ''}`}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <button ref={triggerRef} className="chat-profile-trigger" type="button" aria-label="Open profile menu"
      aria-haspopup="menu" aria-expanded={open} aria-controls={menuId} title={compact ? name : undefined}
      onClick={() => { setOpen(!open); setAppearanceOpen(false); }} onKeyDown={(event) => {
        if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); setOpen(true); }
      }}>
      <span className="chat-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
      {!compact && <><span className="chat-profile-text"><span>{name}</span><span>Personal account</span></span><ChevronUp size={16} aria-hidden="true" /></>}
    </button>
    <div ref={menuRef} id={menuId} role="menu" aria-label="Profile" className="chat-profile-menu" hidden={!open} aria-hidden={!open} onKeyDown={menuKeys}>
      <div className="chat-menu-identity" role="presentation"><strong>{name}</strong><span>{user.email}</span></div>
      <button role="menuitem" tabIndex={-1} aria-expanded={appearanceOpen}
        onClick={() => setAppearanceOpen((value) => !value)}><Sun size={18} aria-hidden="true" />Appearance</button>
      {appearanceOpen && <div className="chat-appearance-options" role="group" aria-label="Theme options">
        {themeOptions.map(({ value, label }) => <button key={value} type="button" role="menuitemradio" tabIndex={-1}
          aria-checked={theme === value} onClick={() => setTheme(value)}>
          {label}{theme === value && <Check size={16} aria-hidden="true" />}
        </button>)}
      </div>}
      <button role="menuitem" tabIndex={-1} onClick={showSettings}><Settings size={18} aria-hidden="true" />Settings</button>
      <div className="chat-menu-divider" role="separator" />
      <button role="menuitem" tabIndex={-1} disabled={Boolean(pending)} onClick={logout}>
        {pending === 'logout' ? <Spinner /> : <LogOut size={18} aria-hidden="true" />}{pending === 'logout' ? 'Signing out' : 'Sign out'}
      </button>
      {error && <ErrorMessage>{error}</ErrorMessage>}
    </div>
    <dialog ref={dialogRef} className="chat-settings" aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); closeSettings(); }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeSettings();
      }}>
      {settings && <>
        <header className="chat-settings-header"><div><h2 id={titleId}>Settings</h2><p>Your space, your preferences</p></div>
          <button className="chat-icon-button" aria-label="Close settings" onClick={closeSettings}><X size={20} aria-hidden="true" /></button></header>
        <section className="chat-settings-section" aria-labelledby={`${titleId}-account`}>
          <h3 id={`${titleId}-account`}>Account</h3>
          <div className="chat-settings-identity"><span className="chat-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
            <div><strong>{name}</strong><p>{user.email}</p></div></div>
          {user.createdAt && <dl className="chat-settings-row"><dt>Member since</dt><dd>{new Date(user.createdAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</dd></dl>}
          <button className="text-link chat-settings-refresh" disabled={Boolean(pending)} onClick={reloadProfile}>
            {pending === 'profile' ? <Spinner /> : <RefreshCw size={16} aria-hidden="true" />}{pending === 'profile' ? 'Refreshing' : 'Refresh details'}</button>
          {notice && <p role="status" className="chat-settings-notice">{notice}</p>}
        </section>
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <footer className="chat-settings-footer"><span>Signed in to Zevyq</span><button className="button-secondary" disabled={Boolean(pending)} onClick={logout}>
          {pending === 'logout' ? <Spinner /> : <LogOut size={16} aria-hidden="true" />}{pending === 'logout' ? 'Signing out' : 'Sign out'}</button></footer>
      </>}
    </dialog>
  </div>;
}
