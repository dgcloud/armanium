import { createContext, useCallback, useContext, useState, type ComponentType, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { AppNode } from '../api/nodes';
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
  const row = el?.closest<HTMLElement>('[role=row], .folder-grid > li');
  const sibling = (row?.nextElementSibling ?? row?.previousElementSibling) as HTMLElement | null;
  if (!sibling) return null;
  return sibling.matches('[role=row]') ? sibling : sibling.querySelector<HTMLElement>('a, button');
}

const mainHeading = () => document.querySelector<HTMLElement>('#main h1');

/**
 * Holds the one action dialog that can be open. When it closes, focus goes to what the dialog
 * asks for, else back to where the action started, else (that row is gone) to the neighbouring
 * row, else to the page heading. This waits a task and a frame, so the lists have re-rendered
 * and the dialog's own focus restoration is done.
 */
export function ActionHost({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState<Open | null>(null);

  const run = useCallback<Run>(
    (action, node, from = null, extra = {}) => {
      if ('dialog' in action) {
        setOpen({ dialog: action.dialog, node, nodes: extra.nodes ?? [node], onDone: extra.onDone, focusAfter: extra.focusAfter, from, neighbour: neighbourOf(from) });
      } else if ('run' in action) action.run(node);
      else if (action.href(node).startsWith('/')) navigate(action.href(node));
      else window.location.assign(action.href(node));
    },
    [navigate],
  );

  const close = (focus?: () => HTMLElement | null) => {
    const current = open;
    setOpen(null);
    setTimeout(() =>
      requestAnimationFrame(() => {
        const target = [focus?.(), current?.from, current?.focusAfter?.(), current?.neighbour].find((el) => el?.isConnected) ?? mainHeading();
        target?.focus();
      }),
    );
  };

  const Dialog = open?.dialog;
  return (
    <RunContext.Provider value={run}>
      {children}
      {Dialog && open && <Dialog node={open.node} nodes={open.nodes} onClose={close} onDone={open.onDone} />}
    </RunContext.Provider>
  );
}
