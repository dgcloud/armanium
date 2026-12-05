import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Button, Dialog, DialogTrigger, Heading, Popover } from 'react-aria-components';
import { Link, useLocation } from 'react-router-dom';
import { useLanguage, useT } from './i18n';
import { keepMessages } from './messages';

export interface Notice {
  /** `success` is announced politely (role="status"), `error` at once (role="alert"). */
  kind: 'success' | 'error';
  text: string;
  /** One button beside the text, e.g. Undo; with `to`, a link to an app route (e.g. the folder something was restored to). */
  action?: { label: string } & ({ onAction: () => void } | { to: string });
}

interface Shown extends Notice {
  id: number;
  /** When it was shown (ms since the epoch). */
  at: number;
}

interface NotifyApi {
  /** Shows a notice and returns its id; with `replaceId`, the notice takes that one's place (on screen or in the message centre). */
  notify: (notice: Notice, replaceId?: number) => number;
  /** Puts a notice straight into the message centre, silently: something that left the screen on its own. */
  remember: (notice: Notice) => void;
  /** Takes a notice away, from the screen or the message centre: what it offered is done. */
  forget: (id: number) => void;
}

interface NoticesState {
  notices: Shown[];
  messages: Shown[];
  focusId: number | null;
  dismiss: (id: number) => void;
  /** Off the screen and into the message centre. */
  expire: (id: number) => void;
  removeMessage: (id: number) => void;
  clearMessages: () => void;
}

const MAX_SHOWN = 3;
/** A notice or a finished upload popup leaves the screen after this long (paused while hovered or focused). */
export const AUTO_CLOSE_MS = 30_000;
const NotifyContext = createContext<NotifyApi>({ notify: () => 0, remember: () => {}, forget: () => {} });
const NoticesContext = createContext<NoticesState>({
  notices: [],
  messages: [],
  focusId: null,
  dismiss: () => {},
  expire: () => {},
  removeMessage: () => {},
  clearMessages: () => {},
});

export const useNotify = () => useContext(NotifyContext).notify;
export const useRemember = () => useContext(NotifyContext).remember;
export const useForget = () => useContext(NotifyContext).forget;

/**
 * Notices on screen: only the last three; a new notice never takes focus. When the focused button of
 * a notice goes away (Undo pressed), focus moves to the replacing notice's Dismiss button instead of
 * falling to the page. What leaves the screen without an explicit Dismiss (time, a click elsewhere,
 * pushed out by newer ones) is kept in the message centre: in memory, the newest ten.
 */
export function NotificationProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ shown: Shown[]; messages: Shown[] }>({ shown: [], messages: [] });
  const [focusId, setFocusId] = useState<number | null>(null);
  const nextId = useRef(1);
  const notify = useCallback((notice: Notice, replaceId?: number) => {
    const id = nextId.current++;
    const active = document.activeElement;
    const hadFocus = replaceId !== undefined && !!active?.closest(`[data-notice="${replaceId}"]`);
    const at = Date.now();
    setState(({ shown, messages }) => {
      const next = [...shown.filter((n) => n.id !== replaceId), { ...notice, id, at }];
      const pushedOut = next.slice(0, Math.max(0, next.length - MAX_SHOWN));
      return { shown: next.slice(-MAX_SHOWN), messages: keepMessages(messages.filter((m) => m.id !== replaceId), pushedOut) };
    });
    setFocusId(hadFocus ? id : null);
    return id;
  }, []);
  const remember = useCallback((notice: Notice) => {
    const message = { ...notice, id: nextId.current++, at: Date.now() };
    setState((s) => ({ ...s, messages: keepMessages(s.messages, [message]) }));
  }, []);
  const dismiss = useCallback((id: number) => setState((s) => ({ ...s, shown: s.shown.filter((n) => n.id !== id) })), []);
  const forget = useCallback((id: number) => setState((s) => ({ shown: s.shown.filter((n) => n.id !== id), messages: s.messages.filter((m) => m.id !== id) })), []);
  const expire = useCallback((id: number) => setState((s) => {
    const gone = s.shown.filter((n) => n.id === id);
    return gone.length ? { shown: s.shown.filter((n) => n.id !== id), messages: keepMessages(s.messages, gone) } : s;
  }), []);
  const removeMessage = useCallback((id: number) => setState((s) => ({ ...s, messages: s.messages.filter((m) => m.id !== id) })), []);
  const clearMessages = useCallback(() => setState((s) => ({ ...s, messages: [] })), []);
  const api = useMemo(() => ({ notify, remember, forget }), [notify, remember, forget]);
  const shown = useMemo(
    () => ({ notices: state.shown, messages: state.messages, focusId, dismiss, expire, removeMessage, clearMessages }),
    [state, focusId, dismiss, expire, removeMessage, clearMessages],
  );
  return (
    <NotifyContext.Provider value={api}>
      <NoticesContext.Provider value={shown}>{children}</NoticesContext.Provider>
    </NotifyContext.Provider>
  );
}

/**
 * While `enabled`, calls `onClose` after 30 s; the time is paused while the pointer is over `ref` or
 * focus is inside it. Unless `lingers` (it offers an action, or reports a failure), also on the
 * user's next click or keyboard activation outside the dock (notices and upload popup), and on
 * navigation. Focus inside goes to the main content first, never to <body>.
 */
export function useAutoClose(ref: RefObject<HTMLElement | null>, enabled: boolean, lingers: boolean, onClose: () => void) {
  const close = useRef(onClose);
  const closed = useRef(false);
  useLayoutEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (enabled) closed.current = false;
  }, [enabled]);
  const leave = useCallback(() => {
    // Once: a click that sets off another (a button calling input.click()) reaches the listeners twice before a render.
    if (closed.current) return;
    closed.current = true;
    if (ref.current?.contains(document.activeElement)) document.getElementById('main')?.focus();
    close.current();
  }, [ref]);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    let remaining = AUTO_CLOSE_MS;
    let started = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let hovered = el.matches(':hover');
    let focused = el.contains(document.activeElement);
    const update = () => {
      if (hovered || focused) {
        if (timer === undefined) return;
        clearTimeout(timer);
        timer = undefined;
        remaining -= Date.now() - started;
      } else if (timer === undefined) {
        started = Date.now();
        timer = setTimeout(leave, remaining);
      }
    };
    const enter = () => ((hovered = true), update());
    const exit = () => ((hovered = false), update());
    const focusIn = () => ((focused = true), update());
    const focusOut = (e: FocusEvent) => ((focused = el.contains(e.relatedTarget as Node | null)), update());
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', exit);
    el.addEventListener('focusin', focusIn);
    el.addEventListener('focusout', focusOut);
    update();
    return () => {
      clearTimeout(timer);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', exit);
      el.removeEventListener('focusin', focusIn);
      el.removeEventListener('focusout', focusOut);
    };
  }, [ref, enabled, leave]);

  useEffect(() => {
    if (!enabled || lingers) return;
    const elsewhere = (e: Event) => !(e.target as Element | null)?.closest?.('.dock');
    const onClick = (e: MouseEvent) => {
      if (elsewhere(e)) leave();
    };
    const onKey = (e: KeyboardEvent) => {
      // Typing a space or a new line is not activating anything.
      const field = (e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"]');
      const activates = e.key === 'Enter' ? !field?.matches('textarea, [contenteditable="true"]') : e.key === ' ' && !field;
      if (activates && elsewhere(e)) leave();
    };
    // Capture: the click that showed it is past the document by the time this is added.
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [enabled, lingers, leave]);

  const { pathname } = useLocation();
  const path = useRef(pathname);
  // The address when it appeared. BrowserRouter writes the address at once and renders it in a transition,
  // so a navigation started just before (e.g. from a working copy to its original after a check-in)
  // reaches `pathname` only afterwards; that one does not close it.
  const address = useRef(window.location.pathname);
  useEffect(() => {
    if (path.current === pathname) return;
    path.current = pathname;
    if (window.location.pathname === address.current) return;
    if (enabled && !lingers) leave();
  }, [pathname, enabled, lingers, leave]);
}

export function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function NoticeItem({ notice, focus }: { notice: Shown; focus: boolean }) {
  const t = useT();
  const { dismiss, expire } = useContext(NoticesContext);
  const item = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useAutoClose(item, true, notice.kind === 'error' || !!notice.action, () => expire(notice.id));
  useEffect(() => {
    if (focus) close.current?.focus();
  }, [focus]);
  return (
    <div ref={item} className={`notice notice-${notice.kind}`} data-notice={notice.id} role={notice.kind === 'error' ? 'alert' : undefined}>
      <p>{notice.text}</p>
      {notice.action && ('to' in notice.action ? (
        <Link className="btn notice-action" to={notice.action.to}>{notice.action.label}</Link>
      ) : (
        <button type="button" className="btn notice-action" onClick={notice.action.onAction}>
          {notice.action.label}
        </button>
      ))}
      <button
        ref={close}
        type="button"
        className="icon-btn"
        aria-label={t('dismiss')}
        onClick={(e) => {
          // Focus would fall to <body> with the button (WCAG 2.4.3): the next notice's Dismiss, else the main content.
          if (e.currentTarget === document.activeElement) {
            const all = [...(e.currentTarget.closest('.notices')?.querySelectorAll<HTMLElement>('[data-notice] > .icon-btn') ?? [])];
            const at = all.indexOf(e.currentTarget);
            (all[at + 1] ?? all[at - 1] ?? document.getElementById('main'))?.focus();
          }
          dismiss(notice.id);
        }}
      >
        <CloseIcon />
      </button>
    </div>
  );
}

/**
 * The polite live region exists before any notice, so the first one is announced too; it announces
 * each new notice on its own (not the region again) and nothing when one leaves. Each error is its
 * own role="alert", which is announced when it appears.
 */
export function NotificationRegion() {
  const t = useT();
  const { notices, focusId } = useContext(NoticesContext);
  const list = (kind: Notice['kind']) =>
    notices.filter((n) => n.kind === kind).map((n) => <NoticeItem key={n.id} notice={n} focus={n.id === focusId} />);
  return (
    <section className="notices" aria-label={t('notifications')}>
      {list('error')}
      <div role="status" aria-atomic="false" aria-relevant="additions">{list('success')}</div>
    </section>
  );
}

/**
 * The bell in the header: how many messages the message centre holds (in its name and as a badge),
 * and a popover listing them newest first with their time and their action while it applies. Each
 * can be cleared, or all at once. Not a live region: moving a notice here is silent.
 */
export function MessageCentre() {
  const t = useT();
  const { language } = useLanguage();
  const { messages, removeMessage, clearMessages } = useContext(NoticesContext);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLElement>(null);
  const count = messages.length;
  const time = new Intl.DateTimeFormat(language, { timeStyle: 'short' });
  const remove = (id: number, button: Element) => {
    // Focus stays in the list: the next message's Clear, else the previous one's, else the popover.
    const li = button.closest('li');
    const next = (li?.nextElementSibling ?? li?.previousElementSibling)?.querySelector<HTMLElement>('.message-remove');
    (next ?? dialog.current)?.focus();
    removeMessage(id);
  };
  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      <Button className="header-icon-btn bell-btn" aria-label={count ? t('messagesCount', { count: String(count) }) : t('messagesNone')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {count > 0 && <span className="bell-count" aria-hidden="true">{count}</span>}
      </Button>
      <Popover className="menu-popover messages-popover" placement="bottom end">
        <Dialog ref={dialog} className="messages">
          <div className="messages-head">
            <Heading slot="title" level={2} className="messages-title">{t('messages')}</Heading>
            {count > 0 && (
              <Button className="btn" onPress={() => (clearMessages(), setOpen(false))}>{t('messagesClearAll')}</Button>
            )}
          </div>
          {count === 0 ? (
            <p className="muted">{t('messagesEmpty')}</p>
          ) : (
            <ul className="messages-list">
              {messages.map((m) => (
                <li key={m.id} className={`message message-${m.kind}`}>
                  <p id={`message-${m.id}`} className="message-text">{m.text}</p>
                  <time className="message-time" dateTime={new Date(m.at).toISOString()}>{time.format(m.at)}</time>
                  <div className="message-buttons">
                    {m.action && ('to' in m.action ? (
                      <Link
                        className="btn"
                        to={m.action.to}
                        aria-describedby={`message-${m.id}`}
                        onClick={() => (setOpen(false), removeMessage(m.id))}
                      >
                        {m.action.label}
                      </Link>
                    ) : (
                      <Button
                        className="btn"
                        aria-describedby={`message-${m.id}`}
                        onPress={() => {
                          // Done once: the action's own notice (e.g. "Restoring…") reports what follows.
                          const { onAction } = m.action as { onAction: () => void };
                          setOpen(false);
                          removeMessage(m.id);
                          onAction();
                        }}
                      >
                        {m.action.label}
                      </Button>
                    ))}
                    <Button
                      className="icon-btn message-remove"
                      aria-label={t('messageRemove')}
                      aria-describedby={`message-${m.id}`}
                      onPress={(e) => remove(m.id, e.target)}
                    >
                      <CloseIcon />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
