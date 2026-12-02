import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ToggleButton } from 'react-aria-components';
import { isNotFoundOrForbidden } from '../api/client';
import type { AppNode } from '../api/nodes';
import { getDocumentActions } from '../documentActions';
import { formatDateTime, formatSize } from '../format';
import { useAddFavourite, useNode, useRemoveFavourite } from '../hooks/queries';
import { useBrowseLocation, useNodeLocation } from '../hooks/useBrowseLocation';
import { useLanguage, useT } from '../i18n';
import { FileChip } from './FileChip';
import { StarIcon } from './icons';

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{children || '–'}</dd>
    </>
  );
}

function FavouriteToggle({ node }: { node: AppNode }) {
  const t = useT();
  const add = useAddFavourite();
  const remove = useRemoveFavourite();
  const isFavourite = node.isFavorite ?? false;
  const toggle = () => {
    if (add.isPending || remove.isPending) return; // not disabled: that would drop keyboard focus
    if (isFavourite) remove.mutate({ nodeId: node.id });
    else add.mutate({ nodeId: node.id, isFolder: node.isFolder });
  };
  return (
    <>
      <ToggleButton
        className="icon-btn fav-btn"
        aria-label={t(isFavourite ? 'favouriteRemove' : 'favouriteAdd')}
        isSelected={isFavourite}
        onChange={toggle}
      >
        <StarIcon filled={isFavourite} />
      </ToggleButton>
      {(add.isError || remove.isError) && <p className="state-error fav-error" role="alert">{t('favouriteError')}</p>}
    </>
  );
}

function Actions({ node, omit }: { node: AppNode; omit?: string }) {
  const t = useT();
  return (
    <ul className="quick-actions" aria-label={t('documentActions')}>
      {getDocumentActions(node).filter((a) => a.id !== omit).map((a) => {
        const label = typeof a.label === 'function' ? a.label(t, node) : t(a.label);
        return (
          <li key={a.id}>
            {'href' in a ? (
              a.href(node).startsWith('/') ? (
                <Link className="btn" to={a.href(node)}>{label}</Link>
              ) : (
                <a className="btn" href={a.href(node)}>{label}</a>
              )
            ) : (
              <button type="button" className="btn" onClick={() => a.run(node)}>{label}</button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Dates({ node }: { node: AppNode }) {
  const t = useT();
  const { language } = useLanguage();
  const when = (at: string | null, by: string) => t('dateBy', { date: formatDateTime(at, language), user: by });
  return (
    <>
      <Row label={t('detailModified')}>{when(node.modifiedAt, node.modifiedBy)}</Row>
      <Row label={t('detailCreated')}>{when(node.createdAt, node.createdBy)}</Row>
    </>
  );
}

interface DetailsProps {
  node: AppNode;
  /** Shown under the heading, before the quick actions (e.g. the search page's Open and Show in folder). */
  lead?: ReactNode;
  /** Shown after the details. */
  children?: ReactNode;
}

/** `omit`: the id of a quick action not to show (e.g. `view` on the document page). */
export function DocumentDetails({ node, omit, lead, children }: DetailsProps & { omit?: string }) {
  const t = useT();
  const { language } = useLanguage();
  // Parent path as text, starting at the site title inside a site.
  const location = useNodeLocation(node).crumbs.slice(0, -1).map((c) => c.name).join(' / ');
  const size = formatSize(node.sizeInBytes, language);
  const summary = [size, node.versionLabel && t('versionShort', { version: node.versionLabel })].filter(Boolean).join(' · ');
  return (
    <div className="details">
      <div className="details-head">
        <FileChip node={node} large />
        <div className="details-title">
          <h3>{node.name}</h3>
          <span className="muted">{summary}</span>
        </div>
        <FavouriteToggle node={node} />
      </div>
      {lead}
      <Actions node={node} omit={omit} />
      <dl className="detail-list">
        <Row label={t('detailTitle')}>{node.title}</Row>
        <Row label={t('detailDescription')}>{node.description}</Row>
        <Dates node={node} />
        <Row label={t('detailMimeType')}><span className="mono">{node.mimeType}</span></Row>
        <Row label={t('detailSize')}>{size}</Row>
        <Row label={t('detailLocation')}>{location}</Row>
      </dl>
      {children}
    </div>
  );
}

export function FolderDetails({ node, name, lead, children }: DetailsProps & { name: string }) {
  const t = useT();
  return (
    <div className="details">
      <div className="details-title">
        <h3>{name}</h3>
        <span className="muted">{t('folder')}</span>
      </div>
      {lead}
      <dl className="detail-list">
        <Row label={t('detailTitle')}>{node.title}</Row>
        <Row label={t('detailDescription')}>{node.description}</Row>
        <Dates node={node} />
      </dl>
      {children}
    </div>
  );
}

/** Right panel while browsing: the document in `?sel=`, else the current folder. */
export function BrowseDetails({ folderId }: { folderId: string }) {
  const t = useT();
  const sel = useSearchParams()[0].get('sel');
  const folder = useBrowseLocation(folderId);
  const selected = useNode(sel ?? undefined);

  let notice: ReactNode = null;
  if (sel) {
    if (selected.isPending) return <p className="muted" role="status">{t('loading')}</p>;
    if (selected.data) {
      const node = selected.data;
      return node.isFolder ? <FolderDetails node={node} name={node.name} /> : <DocumentDetails node={node} />;
    }
    notice = isNotFoundOrForbidden(selected.error) ? (
      <p className="muted" role="status">{t('selectionNotFound')}</p>
    ) : (
      <p className="state-error" role="alert">{t('loadError')}</p>
    );
  }
  if (!folder.node || folder.isPending) return notice;
  return (
    <>
      {notice}
      <FolderDetails node={folder.node} name={folder.crumbs[folder.crumbs.length - 1]?.name ?? folder.node.name} />
    </>
  );
}

/** Right panel on the document page. */
export function DocumentPanel({ id }: { id: string }) {
  const t = useT();
  const { data, isPending } = useNode(id);
  if (isPending) return <p className="muted" role="status">{t('loading')}</p>;
  if (!data || data.isFolder) return <p className="muted">{t('panelEmpty')}</p>;
  return <DocumentDetails node={data} omit="view" />;
}
