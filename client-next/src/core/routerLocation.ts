import { useNavigate, type NavigateOptions } from 'react-router-dom';

const bare = (path: string) => path.replace(/\/+$/, '');

/** The address of an app route for a link outside the router (a new tab): under the base path `<base href>` names. */
export const appHref = (path: string, baseURI = document.baseURI): string => bare(new URL(baseURI).pathname) + path;

/**
 * Whether the browser is still at the router location whose `useHref` is `href`.
 * `useHref` is basename + path and drops the slash that ends the basename ("/client" for the
 * landing route under "/client/"), while the browser keeps it, so trailing slashes are ignored.
 */
export function isAtHref(href: string, browser: { pathname: string; search: string; hash: string }): boolean {
  const [rest, hash = ''] = href.split(/#(.*)/s);
  const [pathname, search = ''] = rest.split(/\?(.*)/s);
  return (
    bare(pathname) === bare(browser.pathname) &&
    search === browser.search.replace(/^\?/, '') &&
    hash === browser.hash.replace(/^#/, '')
  );
}

/**
 * The query the browser shows now. BrowserRouter writes the address at once but renders the new
 * location inside a transition, so `useSearchParams()` can lag a moment behind: a change built from
 * it would drop one made just before (a facet, then at once a sort or a selection).
 */
export const latestSearchParams = () => new URLSearchParams(window.location.search);

/** Changes the query of the current page, always built from `latestSearchParams()`. */
export function useChangeSearch() {
  const navigate = useNavigate();
  return (change: (latest: URLSearchParams) => URLSearchParams, options?: NavigateOptions) =>
    navigate({ search: `?${change(latestSearchParams())}` }, options);
}
