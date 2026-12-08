import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { getConfig } from '../config/config';

/** Path of the page whose h1 was shown last in this shell; null before the first. */
const ShownPage = createContext<{ path: string | null }>({ path: null });

/** Wraps the shell's routes; a new shell (page load, login) starts without a shown page. */
export function PageFocusProvider({ children }: { children: ReactNode }) {
  const [shown] = useState(() => ({ path: null as string | null }));
  return <ShownPage.Provider value={shown}>{children}</ShownPage.Provider>;
}

/**
 * The page's h1. Focus rule: the first page shown in a shell (page load, or just after login)
 * leaves focus where the browser put it. Every later change of path, however it happened (link,
 * Back/Forward, redirect), moves focus to the new page's h1 once it renders, so it is announced.
 * Same path (refetch, `?sel=`, language switch) never moves focus.
 */
export function PageHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const shown = useContext(ShownPage);
  const { pathname } = useLocation();
  useEffect(() => {
    if (shown.path === pathname) return;
    if (shown.path !== null) ref.current?.focus();
    shown.path = pathname;
  }, [shown, pathname]);
  return (
    <h1 ref={ref} tabIndex={-1}>
      {children}
    </h1>
  );
}

/** "<name> – <app name>" as the browser title while mounted; the app name alone while there is no name. */
export function useDocumentTitle(name: string | null | undefined) {
  useEffect(() => {
    document.title = name ? `${name} – ${getConfig().appName}` : getConfig().appName;
  }, [name]);
  useEffect(() => () => void (document.title = getConfig().appName), []);
}
