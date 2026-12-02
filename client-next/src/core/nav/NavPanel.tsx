import { Link, useMatch } from 'react-router-dom';
import { useDocumentLibrary, useFavourites } from '../hooks/queries';
import { useBrowseLocation } from '../hooks/useBrowseLocation';
import { useLandingSite } from '../hooks/useLandingSite';
import { useT } from '../i18n';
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

function FavouritesSection() {
  const t = useT();
  const favourites = useFavourites();
  return (
    <NavSection id="favourites" title={t('navFavourites')} count={favourites.data?.length} defaultOpen={false}>
      {favourites.isError ? (
        <Failed>{t('loadError')}</Failed>
      ) : !favourites.data ? (
        <Status>{t('loading')}</Status>
      ) : favourites.data.length === 0 ? (
        <p className="muted nav-status">{t('navNoFavourites')}</p>
      ) : (
        <ul className="nav-list">
          {favourites.data.map((f) => (
            <li key={f.id}>
              <Link to={`${f.isFolder ? '/browse' : '/document'}/${f.id}`} className="nav-favourite">
                {f.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </NavSection>
  );
}

/** Left panel on the browse and search routes: sites, folder tree, favourites. */
export function NavPanel() {
  const folderId = useMatch('/browse/:folderId')?.params.folderId;
  const { siteId: nodeSiteId, crumbs } = useBrowseLocation(folderId);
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
    </>
  );
}
