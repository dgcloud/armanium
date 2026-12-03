import { useRef, type ReactNode } from 'react';
import { Button, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components';
import type { AppNode } from '../api/nodes';
import { useAuth } from '../auth/AuthContext';
import { actionLabel, getDocumentActions, type ActionPlacement } from '../documentActions';
import { useMayFile } from '../hooks/queries';
import { useT } from '../i18n';
import { useRunAction } from './ActionHost';

/** The actions for `node` at `placement` for the signed-in user. */
export function useActions(node: AppNode, placement: ActionPlacement) {
  const id = useAuth().user?.id ?? null;
  const mayFile = useMayFile();
  return getDocumentActions(node, placement, { id, mayFile });
}

const isExternal = (href: string) => !href.startsWith('/');

/**
 * A menu button with the actions at `placement`; nothing at all when none is offered, so no
 * control is shown that could only fail.
 */
export function ActionMenu({ node, placement, label, className, children }: {
  node: AppNode;
  placement: ActionPlacement;
  /** Accessible name of the button, when its content is only an icon. */
  label?: string;
  className: string;
  children: ReactNode;
}) {
  const t = useT();
  const run = useRunAction();
  const trigger = useRef<HTMLButtonElement>(null);
  const actions = useActions(node, placement);
  if (actions.length === 0) return null;
  return (
    <MenuTrigger>
      <Button ref={trigger} className={className} aria-label={label}>{children}</Button>
      <Popover className="menu-popover" placement="bottom end">
        <Menu
          className="menu"
          onAction={(key) => {
            const action = actions.find((a) => a.id === key);
            if (action && !('href' in action && isExternal(action.href(node)))) run(action, node, trigger.current);
          }}
        >
          {actions.map((a) => (
            <MenuItem
              key={a.id}
              id={a.id}
              className="menu-item"
              // Downloads are real links, so the browser handles them.
              {...('href' in a && isExternal(a.href(node)) ? { href: a.href(node) } : {})}
            >
              {actionLabel(a, t, node)}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

export function MoreIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  );
}

/** The ⋯ menu of a document row or folder card. */
export function RowActions({ node }: { node: AppNode }) {
  const t = useT();
  return (
    <ActionMenu node={node} placement="row" label={t('moreActionsFor', { name: node.name })} className="icon-btn row-actions">
      <MoreIcon />
    </ActionMenu>
  );
}
