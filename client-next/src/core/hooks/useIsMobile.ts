import { useSyncExternalStore } from 'react';

/** The one breakpoint (design/README.md): the mobile layout below 768 CSS px. app.css uses the same query. */
export const MOBILE_QUERY = '(max-width: 767.98px)';

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(MOBILE_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

/** Whether the mobile layout applies; for what CSS cannot do (the drawer, sheets, the bottom navigation). */
export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(MOBILE_QUERY).matches);
}
