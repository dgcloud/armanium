import { useId, type ReactNode } from 'react';
import { Button } from 'react-aria-components';
import { usePersistedState } from '../hooks/usePersistedState';

export interface GroupsState {
  /** Ids of the groups the user closed. */
  closed: Set<string>;
  toggle: (id: string) => void;
}

/** Which groups of the Properties tab are closed: one stored value for all, kept across items and reloads. */
export function useClosedGroups(): GroupsState {
  const [stored, store] = usePersistedState('propertyGroups.closed', (raw) => raw ?? '');
  const closed = new Set(stored.split('\n').filter(Boolean));
  const toggle = (id: string) => {
    if (!closed.delete(id)) closed.add(id);
    store([...closed].join('\n'));
  };
  return { closed, toggle };
}

/** A group under a disclosure heading: a button with the group's name that shows or hides its content; open by default. */
export function CollapsibleGroup({ id, label, className, groups, children }: {
  id: string;
  label: string;
  className: string;
  groups: GroupsState;
  children: ReactNode;
}) {
  const headingId = useId();
  const bodyId = useId();
  const open = !groups.closed.has(id);
  return (
    <section className={className} aria-labelledby={headingId}>
      <h4 id={headingId}>
        <Button className="group-toggle" aria-expanded={open} aria-controls={bodyId} onPress={() => groups.toggle(id)}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={open ? 'M6 9l6 6 6-6' : 'M9 6l6 6-6 6'} />
          </svg>
          {label}
        </Button>
      </h4>
      <div id={bodyId} className="group-body" hidden={!open}>{children}</div>
    </section>
  );
}
