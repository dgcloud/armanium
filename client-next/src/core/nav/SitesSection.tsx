import { useEffect, useRef, useState } from 'react';
import { Button, Input, SearchField, ToggleButton } from 'react-aria-components';
import { Link } from 'react-router-dom';
import { arrangeSites, INITIAL_SITES, isSearchTerm, SITES_PAGE_SIZE, type AppSite } from '../api/sites';
import { PinIcon } from '../browse/icons';
import { useFetchUntil, usePinnedSites, useSetPinned, useSite, useSiteList, useSiteSearch } from '../hooks/queries';
import { useDebounced } from '../hooks/useDebounced';
import { useT } from '../i18n';
import { CreateSiteButton } from '../sites/CreateSite';
import { NavSection } from './NavSection';

function SiteRow({ site, current, pinned, onToggle }: { site: AppSite; current: boolean; pinned: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    <li className="nav-site-row">
      <Link to={`/site/${site.id}`} className="nav-site" aria-current={current ? 'true' : undefined}>
        <span className="nav-site-title">{site.title}</span>
      </Link>
      <ToggleButton
        className="pin-btn"
        data-pin={site.id}
        aria-label={t('sitePin', { site: site.title })}
        isSelected={pinned}
        onChange={onToggle}
      >
        <PinIcon filled={pinned} />
      </ToggleButton>
    </li>
  );
}

/**
 * Sites: pinned ones first, then the first five others and "Show more" (25 per page from the
 * server), and the current site if it is in neither; a filter of 2+ characters replaces the list
 * with server-side matches.
 */
export function SitesSection({ currentSiteId }: { currentSiteId: string | null }) {
  const t = useT();
  const [filter, setFilter] = useState('');
  const [more, setMore] = useState(0);
  const trimmed = filter.trim();
  const debounced = useDebounced(trimmed, 300);
  // A search waits for a pause in typing ("Loading…" until the first one); clearing is immediate.
  const searching = isSearchTerm(trimmed);
  const term = searching && isSearchTerm(debounced) ? debounced : '';

  const pinnedQuery = usePinnedSites();
  const listQuery = useSiteList();
  const searchQuery = useSiteSearch(term, !!term);
  const query = searching ? searchQuery : listQuery;
  const setPinned = useSetPinned();
  const currentSite = useSite(currentSiteId).data;

  const limit = (searching ? SITES_PAGE_SIZE : INITIAL_SITES) + more;
  const pinnedIds = new Set((pinnedQuery.data ?? []).map((s) => s.id));
  const pages = query.data?.pages.map((p) => p.items) ?? [];
  const view = searching ? arrangeSites([], pages, limit) : arrangeSites(pinnedQuery.data ?? [], pages, limit, currentSite);
  useFetchUntil(query, view.all >= limit);

  const loadingFirst = (!query.data && !query.isError) || (!searching && pinnedQuery.isPending);
  const busy = loadingFirst || query.isFetchingNextPage;
  const hasMore = view.all > limit || query.hasNextPage;
  const empty = !loadingFirst && !query.isError && view.pinned.length + view.others.length === 0;

  // Focus: the first site a "Show more" added, and the pin button of a site that moved between groups.
  const root = useRef<HTMLDivElement>(null);
  const filterInput = useRef<HTMLInputElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const focusFrom = useRef<number | null>(null);
  const focusPin = useRef<{ id: string; pinned: boolean } | null>(null);
  useEffect(() => {
    const from = focusFrom.current;
    if (from !== null) {
      const link = root.current?.querySelectorAll<HTMLElement>('.nav-others .nav-site')[from];
      // Nothing new and nothing coming: the button is gone, keep focus in this block.
      if (link || (!query.isFetching && !query.hasNextPage)) {
        (link ?? status.current)?.focus();
        focusFrom.current = null;
      }
    }
    const pin = focusPin.current;
    if (pin) {
      // A row moves (remounts) when its pin state changes, at once and again on a rollback after
      // a failure: focus follows it until the change is settled.
      if (pinnedIds.has(pin.id) !== pin.pinned) {
        pin.pinned = !pin.pinned;
        const button = root.current?.querySelector<HTMLElement>(`[data-pin="${CSS.escape(pin.id)}"]`);
        (button ?? filterInput.current)?.focus();
      }
      if (!setPinned.isPending) focusPin.current = null;
    }
  });

  const row = (site: AppSite) => {
    const pinned = pinnedIds.has(site.id);
    return (
      <SiteRow
        key={site.id}
        site={site}
        current={site.id === currentSiteId}
        pinned={pinned}
        onToggle={() => {
          focusPin.current = { id: site.id, pinned };
          setPinned.mutate({ site, pinned: !pinned });
        }}
      />
    );
  };

  const statusText = busy
    ? t('loading')
    : empty
      ? searching ? t('sitesNoMatch') : ''
      : t(searching ? 'sitesFound' : 'sitesShown', { count: String(view.pinned.length + view.others.length) });

  return (
    <NavSection id="sites" title={t('navSites')} action={<CreateSiteButton />}>
      <div ref={root}>
        <SearchField className="nav-filter" aria-label={t('siteFilter')} value={filter} onChange={setFilter}>
          <Input ref={filterInput} placeholder={t('siteFilter')} />
          <Button className="nav-filter-clear" aria-label={t('siteFilterClear')}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </Button>
        </SearchField>
        {query.isError && !query.data ? (
          <p className="nav-status nav-error" role="alert">{t('loadError')}</p>
        ) : (
          <>
            {(pinnedQuery.isError || setPinned.isError || query.isFetchNextPageError) && (
              <p className="nav-status nav-error" role="alert">{t(setPinned.isError ? 'sitePinError' : 'loadError')}</p>
            )}
            {!loadingFirst && view.pinned.length > 0 && (
              <>
                <h4 className="nav-subheading" id="nav-pinned">{t('sitesPinned')}</h4>
                <ul className="nav-list" aria-labelledby="nav-pinned">{view.pinned.map(row)}</ul>
              </>
            )}
            {!loadingFirst && view.others.length > 0 && <ul className="nav-list nav-others" aria-label={t('navSites')}>{view.others.map(row)}</ul>}
            {!loadingFirst && !searching && empty && <p className="muted nav-status">{t('navNoSites')}</p>}
            <p ref={status} tabIndex={-1} role="status" className="muted nav-status">{statusText}</p>
            {hasMore && !loadingFirst && (
              <Button
                className="btn nav-more"
                onPress={() => {
                  if (busy) return;
                  focusFrom.current = Math.min(view.all, limit); // the current site may follow these
                  // Loading stopped at a failed page: this press tries it again.
                  if (query.isFetchNextPageError) void query.fetchNextPage({ cancelRefetch: false });
                  else setMore(more + SITES_PAGE_SIZE);
                }}
              >
                {t('showMore')}
              </Button>
            )}
          </>
        )}
      </div>
    </NavSection>
  );
}
