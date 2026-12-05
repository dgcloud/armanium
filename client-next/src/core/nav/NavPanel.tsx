import { useId, useRef, useState, type FormEvent } from 'react';
import { Button, Form, Input, TextField } from 'react-aria-components';
import { Link, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { DEFAULT_SEARCH, MAX_TEXT, type SearchParams } from '../api/search';
import { searchUrl } from '../search/searchUrl';
import { searchOrigin } from '../search/common';
import { useDocumentLibrary, useFavourites } from '../hooks/queries';
import { useBrowseLocation } from '../hooks/useBrowseLocation';
import { useLandingSite } from '../hooks/useLandingSite';
import { useT } from '../i18n';
import { FolderIcon } from '../browse/icons';
import { ShowMore } from '../browse/ShowMore';
import { FolderTree } from './FolderTree';
import { NavSection } from './NavSection';
import { SitesSection } from './SitesSection';

const Status = ({ children }: { children: string }) => <p className="muted nav-status" role="status">{children}</p>;
const Failed = ({ children }: { children: string }) => <p className="nav-status nav-error" role="alert">{children}</p>;

function FoldersSection({ siteId, currentId, ancestorIds }: { siteId: string | null; currentId: string | null; ancestorIds: string[] }) {
  const t = useT();
  const lib = useDocumentLibrary(siteId ?? undefined);
  if (!siteId) return null;
  return (
    <NavSection id="folders" title={t('navFolders')}>
      {lib.isError ? (
        <Failed>{t('loadError')}</Failed>
      ) : !lib.data ? (
        <Status>{t('loading')}</Status>
      ) : (
        <FolderTree key={lib.data} rootId={lib.data} currentId={currentId} ancestorIds={ancestorIds} />
      )}
    </NavSection>
  );
}

/** The user's favourites, a page at a time: in the navigation panel and on the Favourites page. */
export function FavouritesList() {
  const t = useT();
  const favourites = useFavourites();
  const items = favourites.data?.pages.flatMap((p) => p.items) ?? [];
  return favourites.isError ? (
    <Failed>{t('loadError')}</Failed>
  ) : !favourites.data ? (
    <Status>{t('loading')}</Status>
  ) : items.length === 0 ? (
    <p className="muted nav-status">{t('navNoFavourites')}</p>
  ) : (
    <>
      <ul className="nav-list">
        {items.map((f) => (
          <li key={f.id}>
            <Link to={`${f.isFolder ? '/browse' : '/document'}/${f.id}`} className="nav-favourite">
              {/* Not decoration: it tells folders from documents (the name says "Folder" too). */}
              {f.isFolder && <span className="nav-favourite-icon" role="img" aria-label={t('folder')}><FolderIcon /></span>}
              <span className="nav-favourite-name">{f.name}</span>
            </Link>
          </li>
        ))}
      </ul>
      {(favourites.hasNextPage || favourites.data.pages.length > 1) && (
        <ShowMore
          shown={items.length}
          total={favourites.data.pages[0]?.totalItems ?? items.length}
          hasMore={favourites.hasNextPage}
          loading={favourites.isFetchingNextPage}
          onMore={() => void favourites.fetchNextPage()}
        />
      )}
    </>
  );
}

function FavouritesSection() {
  const t = useT();
  const total = useFavourites().data?.pages[0]?.totalItems;
  return (
    <NavSection id="favourites" title={t('navFavourites')} count={total} defaultOpen={false}>
      <FavouritesList />
    </NavSection>
  );
}

/**
 * Entry into the search, scoped to the site: the results view (with its Refine panel) is the one
 * place where filters apply, so nothing here filters the folder list in place.
 */
function FilterSection({ siteId }: { siteId: string }) {
  const t = useT();
  const navigate = useNavigate();
  const origin = searchOrigin(useLocation());
  const [text, setText] = useState('');
  const quickId = useId();
  const q = text.trim();
  const href = (quick: Partial<SearchParams>) => `/search?${searchUrl({ ...DEFAULT_SEARCH, text: q, siteId, ...quick }).toString()}`;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (q) navigate(href({}), { state: origin });
  };
  return (
    <NavSection id="filter" title={t('navFilter')}>
      <div className="nav-filter-section">
        <Form role="search" aria-label={t('filterSiteSearch')} className="nav-filter-search" onSubmit={submit}>
          <TextField aria-label={t('filterSiteSearch')} value={text} onChange={setText}>
            <Input type="search" maxLength={MAX_TEXT} placeholder={`${t('filterSiteSearch')}…`} />
          </TextField>
          <Button type="submit" className="btn">{t('searchButton')}</Button>
        </Form>
        <span className="nav-filter-label" id={quickId}>{t('quickFilters')}</span>
        <ul className="quick-filters" aria-labelledby={quickId}>
          <li><Link to={href({ mine: true })} state={origin}>{t('quickMine')}</Link></li>
          <li><Link to={href({ modified: 'week' })} state={origin}>{t('quickWeek')}</Link></li>
          <li><Link to={href({ locked: true })} state={origin}>{t('quickLocked')}</Link></li>
        </ul>
      </div>
    </NavSection>
  );
}

/** What the trashcan is for, and the way to it; nothing is requested, so the section has no count. */
function TrashcanSection() {
  const t = useT();
  const current = useMatch('/trashcan') !== null;
  return (
    <NavSection id="trashcan" title={t('navTrashcan')}>
      <p className="muted nav-status">{t('navTrashcanText')}</p>
      <Link to="/trashcan" className="nav-site" aria-current={current ? 'page' : undefined}>
        <span className="nav-site-title">{t('trashShow')}</span>
      </Link>
    </NavSection>
  );
}

/** Left panel on the browse and search routes: sites, folder tree, favourites, the trashcan. */
export function NavPanel() {
  const folderId = useMatch('/browse/:folderId')?.params.folderId;
  const sitePageId = useMatch('/site/:siteId')?.params.siteId;
  const { siteId: nodeSiteId, crumbs, isPending } = useBrowseLocation(folderId);
  // The site to filter in; kept while the next folder loads (e.g. a site page redirecting to its library), so typing is not lost.
  const filterSite = useRef<string | null>(null);
  if (!folderId || !isPending) filterSite.current = sitePageId ?? nodeSiteId ?? null;
  // Until the folder is known, and outside any site (e.g. on /search), use the site we would land in.
  const landing = useLandingSite();
  const siteId = nodeSiteId ?? landing.siteId;
  return (
    <>
      <SitesSection currentSiteId={siteId} />
      <FoldersSection
        siteId={siteId}
        currentId={folderId ?? null}
        ancestorIds={nodeSiteId ? crumbs.slice(1, -1).map((c) => c.id) : []}
      />
      <FavouritesSection />
      {/* Only inside a site: on a site's page, or in a folder that belongs to one. */}
      {filterSite.current && <FilterSection key={filterSite.current} siteId={filterSite.current} />}
      <TrashcanSection />
    </>
  );
}
