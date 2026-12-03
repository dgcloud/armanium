import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

/** The selected row of the main list. Browse marks it with data-current (aria-selected there means checked); search with aria-selected. */
export const selectedRow = () =>
  document.querySelector<HTMLElement>('main [role="row"][data-current]') ?? document.querySelector<HTMLElement>('main [role="row"][aria-selected="true"]');

/**
 * Scrolls the selected row of the main list into view once per history entry, as soon as that item is
 * loaded: a deep link, a reload, sign-in, Back/Forward. Focus is left alone. A row the user selects on
 * the page is already in view, so `nearest` leaves the list where it is then.
 */
export function useRevealSelected(selectedId: string | null, loaded: boolean) {
  const { key } = useLocation();
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedId || !loaded || done.current === key) return;
    // react-aria renders the rows of a collection a moment after the data: look for a few frames.
    let frames = 0;
    let id = requestAnimationFrame(function look() {
      const row = selectedRow();
      if (row) {
        done.current = key;
        row.scrollIntoView({ block: 'nearest' });
      } else if (++frames < 30) {
        id = requestAnimationFrame(look);
      }
    });
    return () => cancelAnimationFrame(id);
  });
}
