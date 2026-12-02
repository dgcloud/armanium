import { useEffect, useRef } from 'react';
import { Button } from 'react-aria-components';
import { useT } from '../i18n';

/** "Showing X of Y" (announced politely, `label` replaces the text) and a button for the next page. */
export function ShowMore({ shown, total, hasMore, loading, onMore, label }: {
  shown: number;
  total: number;
  label?: string;
  hasMore: boolean;
  loading: boolean;
  onMore: () => void;
}) {
  const t = useT();
  const status = useRef<HTMLParagraphElement>(null);
  const pressed = useRef(false);
  // The button disappears after the last page; keep keyboard focus in this block.
  useEffect(() => {
    if (!hasMore && pressed.current) status.current?.focus();
    pressed.current = false;
  }, [hasMore]);
  return (
    <div className="show-more">
      <p ref={status} tabIndex={-1} role="status" className="muted">
        {label ?? t('showingOf', { shown: String(shown), total: String(total) })}
      </p>
      {hasMore && (
        <Button
          className="btn"
          onPress={() => {
            if (loading) return;
            pressed.current = true;
            onMore();
          }}
        >
          {t('showMore')}
        </Button>
      )}
    </div>
  );
}
