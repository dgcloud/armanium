import { useEffect } from 'react';
import { useHref, useLocation, useNavigate, useParams } from 'react-router-dom';
import { isVisibleSite } from '../api/sites';
import { useDocumentLibrary, useSite } from '../hooks/queries';
import { useLandingSite } from '../hooks/useLandingSite';
import { useT } from '../i18n';
import { isAtHref } from '../routerLocation';
import { LoadFailed, StateMessage } from './StateMessage';

/** Redirects, unless the user has left this page meanwhile. */
function RedirectFromHere({ to }: { to: string }) {
  const navigate = useNavigate();
  const here = useHref(useLocation());
  useEffect(() => {
    // react-router changes the URL before it re-renders, and this effect can run in between:
    // the URL is then already the user's next page, which must win.
    if (!isAtHref(here, window.location)) return;
    navigate(to, { replace: true });
  }, [navigate, here, to]);
  return null;
}

/** Sends the user to the documentLibrary of a site. */
function ToDocumentLibrary({ siteId }: { siteId: string | undefined }) {
  const t = useT();
  const lib = useDocumentLibrary(siteId);
  if (lib.isError) {
    return <StateMessage role="alert" title={t('notFoundTitle')} text={t('siteNotFoundText')} home />;
  }
  if (!lib.data) return <p className="loading-indicator" role="status">{t('loading')}</p>;
  return <RedirectFromHere to={`/browse/${lib.data}`} />;
}

/** `/site/:siteId`, the target of the Sites list; a site the user cannot see is "not found". */
export function SitePage() {
  const t = useT();
  const siteId = useParams().siteId;
  const site = useSite(siteId);
  if (site.isError) return <LoadFailed error={site.error} notFoundText={t('siteNotFoundText')} />;
  if (!site.data) return <p className="loading-indicator" role="status">{t('loading')}</p>;
  if (!isVisibleSite(site.data)) {
    return <StateMessage role="alert" title={t('notFoundTitle')} text={t('siteNotFoundText')} home />;
  }
  return <ToDocumentLibrary siteId={siteId} />;
}

/** `/`: see `useLandingSite`. */
export function HomePage() {
  const t = useT();
  const landing = useLandingSite();
  if (landing.siteId) return <ToDocumentLibrary siteId={landing.siteId} />;
  if (landing.state === 'error') return <StateMessage role="alert" title={t('loadError')} />;
  if (landing.state === 'loading') return <p className="loading-indicator" role="status">{t('loading')}</p>;
  return <StateMessage title={t('noSitesTitle')} text={t('noSitesText')} />;
}
