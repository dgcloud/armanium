import { useEffect } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { FolderContents } from '../browse/FolderContents';
import { useBrowseLocation } from '../hooks/useBrowseLocation';
import { useT } from '../i18n';
import { Breadcrumb } from '../nav/Breadcrumb';
import { setLastSite } from '../storage';
import { PageHeading, useDocumentTitle } from './PageHeading';
import { LoadFailed } from './StateMessage';

export function BrowsePage() {
  const t = useT();
  const { user } = useAuth();
  const { folderId } = useParams();
  const { node, isPending, error, siteId, crumbs } = useBrowseLocation(folderId);
  // The documentLibrary is shown under the site's title, not its technical name.
  const name = crumbs[crumbs.length - 1]?.name ?? node?.name ?? '';
  useDocumentTitle(!isPending && node?.isFolder ? name : null);

  useEffect(() => {
    if (user && siteId) setLastSite(user.id, siteId);
  }, [user, siteId]);

  if (isPending) return <p className="loading-indicator" role="status">{t('loading')}</p>;
  if (error || !node) return <LoadFailed error={error} notFoundText={t('notFoundText')} />;
  if (!node.isFolder) return <Navigate to={`/document/${node.id}`} replace />;

  return (
    <>
      <Breadcrumb crumbs={crumbs} />
      <PageHeading>{name}</PageHeading>
      <FolderContents folderId={node.id} />
    </>
  );
}
