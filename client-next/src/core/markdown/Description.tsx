import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useT } from '../i18n';
import { Markdown } from './Markdown';

/**
 * A page's description (folder or site) as markdown under its heading. Beyond about five lines it is
 * cut off with "Show more", so the list stays near the top; focus moving into the hidden part
 * (a link) opens it, so nothing focused is out of sight.
 */
export function PageDescription({ text }: { text: string }) {
  const t = useT();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || open) return;
    const check = () => setLong(el.scrollHeight > el.clientHeight + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, open]);

  return (
    <div className="page-description">
      <div id={id} ref={box} className={open ? 'collapsible' : 'collapsible collapsed'} onFocus={() => long && setOpen(true)}>
        <Markdown text={text} />
      </div>
      {(long || open) && (
        <button
          type="button"
          className="link-btn"
          // Not just "Show more": a list on the same page has one too (WCAG 2.5.3: starts with the visible text).
          aria-label={t(open ? 'descriptionLessLabel' : 'descriptionMoreLabel')}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          {t(open ? 'descriptionLess' : 'descriptionMore')}
        </button>
      )}
    </div>
  );
}
