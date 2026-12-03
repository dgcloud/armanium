import { Link, Navigate, useParams } from 'react-router-dom';
import { FileChip, NodeBadges } from '../browse/FileChip';
import { CheckoutLink } from '../checkout/CheckoutLink';
import { useBrowseLocation } from '../hooks/useBrowseLocation';
import { useT } from '../i18n';
import { Breadcrumb } from '../nav/Breadcrumb';
import { Preview } from '../preview/Preview';
import { PageHeading, useDocumentTitle } from './PageHeading';
import { LoadFailed } from './StateMessage';

/** `/document/:id`: breadcrumb, name and preview; the details are in the right panel (Shell). */
export function DocumentPage() {
  const t = useT();
  const { id } = useParams();
  const { node, isPending, error, crumbs } = useBrowseLocation(id);
  useDocumentTitle(node && !node.isFolder ? node.name : null);

  if (isPending) return <p className="loading-indicator" role="status">{t('loading')}</p>;
  if (error || !node) return <LoadFailed error={error} notFoundText={t('documentNotFoundText')} />;
  if (node.isFolder) return <Navigate to={`/browse/${node.id}`} replace />;
  const parentId = node.pathElements[node.pathElements.length - 1]?.id;

  return (
    <div className="document-page">
      <Breadcrumb crumbs={crumbs} />
      <div className="document-head">
        <FileChip node={node} />
        <PageHeading>{node.name}</PageHeading>
        <NodeBadges node={node} full />
        {parentId && <Link className="btn" to={`/browse/${parentId}?sel=${node.id}`}>{t('showInFolder')}</Link>}
      </div>
      <CheckoutLink node={node} />
      <section className="preview" aria-label={t('preview')}>
        <Preview node={node} />
      </section>
    </div>
  );
}
