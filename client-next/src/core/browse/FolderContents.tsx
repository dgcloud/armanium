import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ToggleButton } from 'react-aria-components';
import { flatItems, useChildren } from '../hooks/queries';
import { usePersistedState } from '../hooks/usePersistedState';
import { useT } from '../i18n';
import type { Messages } from '../i18n/en';
import { DocumentGrid } from './DocumentGrid';
import { DocumentTable } from './DocumentTable';
import { FolderIcon, GridIcon, ListIcon } from './icons';
import { ShowMore } from './ShowMore';
import { useRevealSelected } from '../hooks/useRevealSelected';
import { parseSort, SORT_VALUES, sortToOrderBy, type SortValue } from './sort';

type View = 'list' | 'grid';
const parseView = (raw: string | null): View => (raw === 'grid' ? 'grid' : 'list');

const SORT_LABEL: Record<SortValue, keyof Messages> = {
  'name:asc': 'sortNameAsc',
  'name:desc': 'sortNameDesc',
  'modified:desc': 'sortModifiedDesc',
  'modified:asc': 'sortModifiedAsc',
  'size:asc': 'sortSizeAsc',
  'size:desc': 'sortSizeDesc',
};

/** Toolbar, folder cards and documents of one folder. The selected document is `?sel=` in the URL. */
export function FolderContents({ folderId }: { folderId: string }) {
  const t = useT();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('sel');
  const [sort, setSort] = usePersistedState('browse.sort', parseSort);
  const [view, setView] = usePersistedState('browse.view', parseView);
  const folders = useChildren(folderId, { kind: 'folders', orderBy: sortToOrderBy(sort, 'folders') });
  const files = useChildren(folderId, { kind: 'files', orderBy: sortToOrderBy(sort, 'files') });

  // Replace, not push: arrowing through rows must not fill the history.
  const select = (id: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('sel', id);
        else next.delete('sel');
        return next;
      },
      { replace: true },
    );

  const folderItems = flatItems(folders.data);
  const docs = flatItems(files.data);
  useRevealSelected(selectedId, docs.some((d) => d.id === selectedId));
  const total = (q: typeof folders) => q.data?.pages[0]?.totalItems ?? 0;
  const more = (q: typeof folders) => (
    (q.hasNextPage || (q.data?.pages.length ?? 0) > 1) && (
      <ShowMore
        shown={flatItems(q.data).length}
        total={total(q)}
        hasMore={q.hasNextPage}
        loading={q.isFetchingNextPage}
        onMore={() => void q.fetchNextPage()}
      />
    )
  );
  const DocList = view === 'grid' ? DocumentGrid : DocumentTable;

  return (
    <>
      <div className="toolbar">
        <label className="sort-field">
          {t('sortBy')}
          <select value={sort} onChange={(e) => setSort(parseSort(e.target.value))}>
            {SORT_VALUES.map((v) => (
              <option key={v} value={v}>{t(SORT_LABEL[v])}</option>
            ))}
          </select>
        </label>
        <div role="group" aria-label={t('viewMode')} className="view-switch">
          <ToggleButton aria-label={t('viewList')} isSelected={view === 'list'} onChange={() => setView('list')}>
            <ListIcon />
          </ToggleButton>
          <ToggleButton aria-label={t('viewGrid')} isSelected={view === 'grid'} onChange={() => setView('grid')}>
            <GridIcon />
          </ToggleButton>
        </div>
      </div>

      {folders.isPending || files.isPending ? (
        <p className="loading-indicator" role="status">{t('loading')}</p>
      ) : folders.isError || files.isError ? (
        <p className="state-error" role="alert">{t('loadError')}</p>
      ) : folderItems.length + docs.length === 0 ? (
        <p className="muted" role="status">{t('emptyFolder')}</p>
      ) : (
        <>
          {folderItems.length > 0 && (
            <section className="list-section" aria-labelledby="folders-heading">
              <h2 id="folders-heading" className="section-heading">
                {t('foldersHeading')} <span className="section-count">{total(folders)}</span>
              </h2>
              <ul className="folder-grid">
                {folderItems.map((f) => (
                  <li key={f.id}>
                    <Link className="folder-card" to={`/browse/${f.id}`}>
                      <span className="folder-icon"><FolderIcon /></span>
                      <span className="card-text">
                        <span className="doc-name-text">{f.name}</span>
                        {f.title && <span className="doc-sub">{f.title}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {more(folders)}
            </section>
          )}
          {docs.length > 0 && (
            <section className="list-section" aria-labelledby="documents-heading">
              <h2 id="documents-heading" className="section-heading">
                {t('documentsHeading')} <span className="section-count">{total(files)}</span>
              </h2>
              <DocList docs={docs} selectedId={selectedId} onSelect={select} onOpen={(id) => navigate(`/document/${id}`)} />
              {more(files)}
            </section>
          )}
        </>
      )}
    </>
  );
}
