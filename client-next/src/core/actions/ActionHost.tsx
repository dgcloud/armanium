import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useHref, useLocation, useNavigate } from 'react-router-dom';
import type { AppNode } from '../api/nodes';
import { selectedRow } from '../hooks/useRevealSelected';
import { refreshOnFocus } from '../onlineEdit/refreshOnFocus';
import { appHref, isAtHref } from '../routerLocation';
import type { ActionDialogProps, DocumentAction } from '../documentActions';

/**
 * `nodes`: all items acted on (selection bar); `onDone`: called when a dialog action was carried out;
 * `focusAfter`: where focus goes when the dialog closes and `from` is gone (the selection bar is).
 */
export interface RunExtra {
  nodes?: AppNode[];
  onDone?: () => void;
  focusAfter?: () => HTMLElement | null;
}

type Run = (action: DocumentAction, node: AppNode, from?: HTMLElement | null, extra?: RunExtra) => void;

const RunContext = createContext<Run>(() => {});

/** Runs an action; `from` is the control it was started from (a menu's trigger), where focus returns. */
export const useRunAction = () => useContext(RunContext);

interface Open {
  dialog: ComponentType<ActionDialogProps>;
  node: AppNode;
  nodes: AppNode[];
  onDone?: () => void;
  focusAfter?: () => HTMLElement | null;
  from: HTMLElement | null;
  /** The row after (or before) the one acted on, for when that row goes away. */
  neighbour: HTMLElement | null;
}

/** The control in the next (else previous) list row or card, found while the acted-on one still exists. */
function neighbourOf(el: HTMLElement | null): HTMLElement | null {
  const row = el?.closest<HTMLElement>('[role=row], .folder-grid > li, .folder-row');
  const sibling = (row?.nextElementSibling ?? row?.previousElementSibling) as HTMLElement | null;
  if (!sibling) return null;
  return sibling.matches('[role=row]') ? sibling : sibling.querySelector<HTMLElement>('a, button');
}

/** Where focus goes when nothing else is left: the selected row, else the page heading. */
const fallback = () => selectedRow() ?? document.querySelector<HTMLElement>('#main h1');

/**
 * After a dialog or action finished: focus `first()`, else `fallback`, as soon as the page outside the dialog
 * takes focus again (react-aria keeps it inert until the dialog's unmount has run, which can come after the
 * selection change the dialog closed with), overriding react-aria's own focus restore. Until the view has
 * settled (`idle` three ticks in a row, at most 15 s), while focus is still on the element the loop put it on,
 * or that element was removed, `first() ?? fallback()` is chosen again on every tick and focused when it is a
 * different element: an intended target or selected row that arrived late is taken, a removed row is left for
 * the next candidate (its neighbour). The loop ends for good as soon as focus goes anywhere else after placing
 * (a row, a field, a notice, another dialog or popover), and before placing when the user pressed a key or
 * pointer and focus is on an element outside the closing dialog. Before placing, focus set without a key or
 * pointer event is overridden: it cannot be told apart from react-aria's restore.
 */
function placeFocus(idle: () => boolean, first: () => HTMLElement | null | undefined) {
  const deadline = Date.now() + 15000;
  const closing = [...document.querySelectorAll('.modal-overlay')];
  let placed = false;
  let quiet = 0;
  let ours: HTMLElement | null = null;
  let touched = false;
  let over = false;
  const touch = () => (touched = true);
  const moved = (e: FocusEvent) => (over ||= placed && e.target !== ours);
  // Capture listeners added now do not see the key or click that closed the dialog.
  document.addEventListener('keydown', touch, true);
  document.addEventListener('pointerdown', touch, true);
  document.addEventListener('focusin', moved, true);
  const stop = () => {
    document.removeEventListener('keydown', touch, true);
    document.removeEventListener('pointerdown', touch, true);
    document.removeEventListener('focusin', moved, true);
  };
  const tick = () => {
    const active = document.activeElement;
    if (!placed && touched && active && active !== document.body && active.isConnected && !closing.some((o) => o.contains(active))) over = true;
    if (over) return stop();
    if (!document.querySelector('.modal-overlay') && (!placed || active === ours || !ours?.isConnected)) {
      const next = first() ?? fallback();
      // `ours` is set before focus(), so the focusin it causes is not taken for the user moving on.
      if (!placed || next !== ours) (ours = next)?.focus();
      // While the page is still inert, focus() does nothing: tried again on the next tick.
      placed ||= !ours || document.activeElement === ours || !ours.closest('[inert]');
    }
    quiet = placed && idle() ? quiet + 1 : 0;
    if (quiet < 3 && Date.now() < deadline) return void setTimeout(() => requestAnimationFrame(tick), 50);
    stop();
  };
  setTimeout(() => requestAnimationFrame(tick));
}

/**
 * Holds the one action dialog that can be open. When it closes, focus goes to what the dialog
 * asks for, else back to where the action started, else (that row is gone) to the neighbouring
 * row, else to the selected row or the page heading; and it is kept on the page while the view
 * settles (`placeFocus`).
 */
export function ActionHost({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState<Open | null>(null);
  // The location rendered last: BrowserRouter renders a new one in a transition, after the address changed.
  const href = useHref(useLocation());
  const shown = useRef(href);
  useLayoutEffect(() => void (shown.current = href), [href]);
  // Settled: the address is rendered and no query is loading or write running.
  const idle = () => isAtHref(shown.current, window.location) && !qc.isFetching() && !qc.isMutating();

  const run = useCallback<Run>(
    (action, node, from = null, extra = {}) => {
      if ('dialog' in action) {
        setOpen({ dialog: action.dialog, node, nodes: extra.nodes ?? [node], onDone: extra.onDone, focusAfter: extra.focusAfter, from, neighbour: neighbourOf(from) });
      } else if ('run' in action) action.run(node);
      else if (action.newTab) {
        refreshOnFocus(qc, node);
        window.open(appHref(action.href(node)), '_blank', 'noopener');
      } else if (action.href(node).startsWith('/')) navigate(action.href(node));
      else window.location.assign(action.href(node));
    },
    [navigate, qc],
  );

  const close = (focus?: () => HTMLElement | null) => {
    const current = open;
    setOpen(null);
    placeFocus(idle, () => [focus?.(), current?.from, current?.focusAfter?.(), current?.neighbour].find((el) => el?.isConnected));
  };

  const Dialog = open?.dialog;
  return (
    <RunContext.Provider value={run}>
      {children}
      {Dialog && open && <Dialog node={open.node} nodes={open.nodes} onClose={close} onDone={open.onDone} />}
    </RunContext.Provider>
  );
}
