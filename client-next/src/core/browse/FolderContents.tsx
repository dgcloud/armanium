import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Checkbox, ToggleButton } from 'react-aria-components';
import { SelectionBar } from '../actions/SelectionBar';
import { ActionMenu, RowActions } from '../actions/ActionMenu';
import { can } from '../actions/permissions';
import { useAuth } from '../auth/AuthContext';
import { useNodeLocation } from '../hooks/useBrowseLocation';
import { DropZone, UploadButton, type UploadTarget } from '../upload/UploadControls';
import { UploadFab } from '../upload/UploadSheet';
import { useIsMobile } from '../hooks/useIsMobile';
import { useOpenForDraft } from '../forms/PropertiesTab';
import { closeAsking, Sheet } from '../shell/Sheet';
import { BrowseDetails } from './DetailsPanel';
import { flatItems, useChildren, useNode, useSiblingsInheritRules } from '../hooks/queries';
import { ruleState } from '../rules/rules';
import { usePersistedState } from '../hooks/usePersistedState';
import { useT } from '../i18n';
import type { Messages } from '../i18n/en';
import { DescriptionTooltip } from './DescriptionTooltip';
import { DocumentGrid } from './DocumentGrid';
import { DocumentPreviewView } from './DocumentPreviewView';
import { CheckBox, DocumentTable, InfoButton } from './DocumentTable';
import { ChevronDownIcon, CompactIcon, ExpandIcon, FolderIcon, GridIcon, ListIcon, PlusIcon } from './icons';
import { FolderTable } from './FolderTable';
import { NodeIndicators, PropertyLines } from './Indicator';
import { ShowMore } from './ShowMore';
import { useRevealSelected } from '../hooks/useRevealSelected';
import { parseSort, SORT_VALUES, sortToOrderBy, type SortValue } from './sort';
import { useChangeSearch } from '../routerLocation';

type View = 'list' | 'grid' | 'preview';
const parseView = (raw: string | null): View => (raw === 'grid' || raw === 'preview' ? raw : 'list');

type FolderView = 'list' | 'compact';
const parseFolderView = (raw: string | null): FolderView => (raw === 'list' ? 'list' : 'compact');

const SORT_LABEL: Record<SortValue, keyof Messages> = {
  'name:asc': 'sortNameAsc',
  'name:desc': 'sortNameDesc',
  'modified:desc': 'sortModifiedDesc',
  'modified:asc': 'sortModifiedAsc',
  'size:asc': 'sortSizeAsc',
  'size:desc': 'sortSizeDesc',
};

const NONE = new Set<string>();

/**
 * Toolbar, folder cards and documents of one folder. The current document is `?sel=` in the URL;
 * checked items (folders and documents) are kept here, for this folder only, and the toolbar becomes
 * the selection bar while there are any.
 */
export function FolderContents({ folderId }: { folderId: string }) {
  const t = useT();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const change = useChangeSearch();
  const selectedId = params.get('sel');
  const [sort, setSort] = usePersistedState('browse.sort', parseSort);
  const [view, setView] = usePersistedState('browse.view', parseView);
  const [folderViewPref, setFolderView] = usePersistedState('browse.folderView', parseFolderView);
  const folders = useChildren(folderId, { kind: 'folders', orderBy: sortToOrderBy(sort, 'folders') });
  const files = useChildren(folderId, { kind: 'files', orderBy: sortToOrderBy(sort, 'files') });
  const folder = useNode(folderId).data;
  const userId = useAuth().user?.id ?? null;
  const folderName = useNodeLocation(folder).crumbs.at(-1)?.name ?? folder?.name ?? '';
  const target: UploadTarget | null = folder ? { id: folder.id, name: folderName, allowed: can(folder, 'create', userId) } : null;
  // On a phone the details of an item (`?sel=`, else this folder) open in a sheet instead of the side panel.
  const mobile = useIsMobile();
  // The mobile cards are already a one-column list.
  const folderView = mobile ? 'compact' : folderViewPref;
  // Open for one folder, as the checked items are.
  const [infoIn, setInfoIn] = useState<string | null>(null);
  const infoOpen = infoIn === folderId;

  // Checked ids belong to one folder: opening another starts with none.
  const [checkedIn, setCheckedIn] = useState<{ folderId: string; ids: Set<string> }>({ folderId, ids: NONE });
  const checkedIds = checkedIn.folderId === folderId ? checkedIn.ids : NONE;
  const setChecked = (ids: Set<string>) => setCheckedIn({ folderId, ids });

  // Replace, not push: arrowing through rows must not fill the history.
  const select = (id: string | null) =>
    change(
      (latest) => {
        if (id) latest.set('sel', id);
        else latest.delete('sel');
        return latest;
      },
      { replace: true },
    );

  const openInfo = (id: string | null) => {
    select(id);
    setInfoIn(folderId);
  };
  const closeInfo = () => closeAsking(() => setInfoIn(null));
  useOpenForDraft(mobile, [selectedId, folderId], (open) => setInfoIn(open ? folderId : null));

  const folderItems = flatItems(folders.data);
  const docs = flatItems(files.data);
  const inheritsRules = useSiblingsInheritRules(folderItems);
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
  // Items that went away (deleted, moved) drop out of the selection by themselves.
  // The large preview has no checkboxes: only what shows as checked may be in the selection.
  const loaded = view === 'preview' ? folderItems : [...folderItems, ...docs];
  const checkedNodes = loaded.filter((n) => checkedIds.has(n.id));
  const checkedDocs = new Set((view === 'preview' ? [] : docs).filter((d) => checkedIds.has(d.id)).map((d) => d.id));
  const listProps = {
    docs,
    currentId: selectedId,
    onCurrent: select,
    checked: checkedDocs,
    onCheck: (ids: Set<string>) => setChecked(new Set([...folderItems.filter((f) => checkedIds.has(f.id)).map((f) => f.id), ...ids])),
    onOpen: (id: string) => navigate(`/document/${id}`),
    onInfo: mobile ? openInfo : undefined,
  };
  const toggleFolder = (id: string, on: boolean) => {
    const next = new Set(checkedIds);
    if (on) next.add(id);
    else next.delete(id);
    setChecked(next);
  };

  return (
    <DropZone target={target}>
      <div className="folder-contents">
        {checkedNodes.length === 0 && (
          <div className="toolbar">
          {folder && (
            <ActionMenu node={folder} placement="create" className="btn btn-primary create-btn">
              <PlusIcon />
              {t('actionCreate')}
              <ChevronDownIcon />
            </ActionMenu>
          )}
          {target?.allowed && !mobile && <UploadButton target={target} />}
          <span className="toolbar-gap" />
          <label className="sort-field">
            {t('sortBy')}
            <select value={sort} onChange={(e) => setSort(parseSort(e.target.value))}>
              {SORT_VALUES.map((v) => (
                <option key={v} value={v}>{t(SORT_LABEL[v])}</option>
              ))}
            </select>
          </label>
          {!mobile && (
            <div role="group" aria-label={t('folderViewMode')} className="view-switch">
              <ToggleButton aria-label={t('folderViewList')} isSelected={folderView === 'list'} onChange={() => setFolderView('list')}>
                <ListIcon />
              </ToggleButton>
              <ToggleButton aria-label={t('folderViewCompact')} isSelected={folderView === 'compact'} onChange={() => setFolderView('compact')}>
                <CompactIcon />
              </ToggleButton>
            </div>
          )}
          <div role="group" aria-label={t('viewMode')} className="view-switch">
            <ToggleButton aria-label={t('viewList')} isSelected={view === 'list'} onChange={() => setView('list')}>
              <ListIcon />
            </ToggleButton>
            <ToggleButton aria-label={t('viewGrid')} isSelected={view === 'grid'} onChange={() => setView('grid')}>
              <GridIcon />
            </ToggleButton>
            <ToggleButton aria-label={t('viewPreview')} isSelected={view === 'preview'} onChange={() => setView('preview')}>
              <ExpandIcon />
            </ToggleButton>
          </div>
          {mobile && folder && <InfoButton node={{ ...folder, name: folderName }} onInfo={() => openInfo(null)} />}
          </div>
        )}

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
                {folderView === 'list' ? (
                  <FolderTable folders={folderItems} selectedId={selectedId} checked={checkedIds} onCheck={toggleFolder} inheritsRules={inheritsRules} />
                ) : (
                  <ul className="folder-grid">
                    {folderItems.map((f) => (
                      <li key={f.id} className={checkedIds.has(f.id) ? 'checked' : undefined}>
                        <Checkbox
                          className="check folder-check"
                          aria-label={t('selectItem', { name: f.name })}
                          isSelected={checkedIds.has(f.id)}
                          onChange={(on) => toggleFolder(f.id, on)}
                        >
                          <CheckBox />
                        </Checkbox>
                        <DescriptionTooltip description={f.description}>
                          <Link
                            className={f.id === selectedId ? 'folder-card selected' : 'folder-card'}
                            to={`/browse/${f.id}`}
                            data-node-id={f.id}
                            aria-current={f.id === selectedId || undefined}
                          >
                            <span className="folder-icon"><FolderIcon /></span>
                            <span className="card-text">
                              <span className="doc-name-text">{f.name}</span>
                              {f.title && <span className="doc-sub">{f.title}</span>}
                              <PropertyLines node={f} view="grid" />
                              <NodeIndicators node={f} view="grid" rules={ruleState(f, inheritsRules)} />
                            </span>
                          </Link>
                        </DescriptionTooltip>
                        {mobile ? <InfoButton node={f} onInfo={openInfo} /> : <RowActions node={f} />}
                      </li>
                    ))}
                  </ul>
                )}
                {more(folders)}
              </section>
            )}
            {docs.length > 0 && (
              <section className="list-section" aria-labelledby="documents-heading">
                <h2 id="documents-heading" className="section-heading">
                  {t('documentsHeading')} <span className="section-count">{total(files)}</span>
                </h2>
                {view === 'preview' ? (
                  // Pages through Next instead of "Show more".
                  <DocumentPreviewView
                    key={folderId}
                    {...listProps}
                    total={total(files)}
                    hasMore={files.hasNextPage}
                    loadingMore={files.isFetchingNextPage}
                    onMore={() => void files.fetchNextPage()}
                  />
                ) : (
                  <>
                    <DocList {...listProps} />
                    {more(files)}
                  </>
                )}
              </section>
            )}
          </>
        )}
        {checkedNodes.length > 0 && (
          <SelectionBar
            nodes={checkedNodes}
            loaded={loaded.length}
            onSelectAll={() => setChecked(new Set(loaded.map((n) => n.id)))}
            onClear={() => setChecked(NONE)}
          />
        )}
        <p className="visually-hidden" role="status">{checkedNodes.length > 0 ? t('selectedCount', { count: String(checkedNodes.length) }) : ''}</p>
        {mobile && folder && target?.allowed && <UploadFab target={target} folder={folder} />}
        {mobile && (
          <Sheet side="bottom" isOpen={infoOpen} onClose={closeInfo} title={t('panelDetails')}>
            <BrowseDetails folderId={folderId} />
          </Sheet>
        )}
      </div>
    </DropZone>
  );
}
