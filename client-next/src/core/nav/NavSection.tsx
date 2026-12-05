import { useId, useState, type ReactNode } from 'react';
import { Button } from 'react-aria-components';
import { readStored, writeStored } from '../storage';

/** Collapsible left-panel section; open/closed state is remembered. */
export function NavSection({
  id,
  title,
  count,
  defaultOpen = true,
  action,
  children,
}: {
  id: string;
  title: string;
  count?: number;
  defaultOpen?: boolean;
  /** A control beside the heading (an icon button), outside the toggle. */
  action?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(() => {
    const stored = readStored(`section.${id}`);
    return stored === null ? defaultOpen : stored === '1';
  });
  const headingId = useId();
  const bodyId = useId();
  const toggle = () => {
    writeStored(`section.${id}`, open ? '0' : '1');
    setOpen(!open);
  };
  return (
    <section className="nav-section" aria-labelledby={headingId}>
      <div className="nav-section-head">
        <h3 id={headingId}>
          <Button className="nav-section-toggle" aria-expanded={open} aria-controls={bodyId} onPress={toggle}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={open ? 'M6 9l6 6 6-6' : 'M9 6l6 6-6 6'} />
            </svg>
            <span className="nav-section-title">{title}</span>
            {count !== undefined && <span className="nav-count">{count}</span>}
          </Button>
        </h3>
        {action}
      </div>
      <div id={bodyId} hidden={!open}>
        {open && children}
      </div>
    </section>
  );
}
