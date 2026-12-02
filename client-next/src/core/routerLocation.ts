const bare = (path: string) => path.replace(/\/+$/, '');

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
