import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Input, ListBox, ListBoxItem, SearchField } from 'react-aria-components';
import { isSiteLibrary, locateNode } from '../api/location';
import { copyNode, moveNode, type AppNode } from '../api/nodes';
import { WRITER_ROLES, type AppSite } from '../api/sites';
import { useAuth } from '../auth/AuthContext';
import { useDocumentLibrary, useFetchUntil, useMySites, useNode } from '../hooks/queries';
import { useT } from '../i18n';
import type { Messages } from '../i18n/en';
import { FolderTree, type FolderPick } from '../nav/FolderTree';
import { useNotify } from '../notifications';
import { batchText, runBatch, summarise } from './batch';
import { destinationProblem, type DestinationProblem, type FilingMode } from './destinations';
import { ActionDialog, type ActionDialogProps } from './dialogs';
import { refreshAfterFiling, refreshNode } from './mutations';
import { latestSearchParams, useChangeSearch } from '../routerLocation';

const SITES_SHOWN = 10;

const PROBLEM_TEXT: Record<DestinationProblem, keyof Messages> = {
  noPermission: 'destNoPermission',
  itself: 'destItself',
  inside: 'destInside',
  current: 'destCurrent',
};

/**
 * The user's sites where they may add items, ten at a time (Show more), filtered by title as typed.
 * Memberships come 100 per page; further pages load while the filter has too few matches.
 */
function SitePicker({ siteId, onChange }: { siteId: string | null; onChange: (site: AppSite) => void }) {
  const t = useT();
  const [filter, setFilter] = useState('');
  const [limit, setLimit] = useState(SITES_SHOWN);
  const query = useMySites();
  const writable = (query.data?.pages ?? []).flatMap((p) => p.items).filter((s) => WRITER_ROLES.includes(s.role ?? ''));
  const term = filter.trim().toLowerCase();
  const matches = term ? writable.filter((s) => `${s.title} ${s.id}`.toLowerCase().includes(term)) : writable;
  useFetchUntil(query, matches.length > limit);
  const shown = matches.slice(0, limit);
  const loading = query.isPending || query.isFetching;
  const status = loading ? t('loading') : matches.length === 0 ? t('sitesNoMatch') : t('sitesShown', { count: String(shown.length) });
  return (
    <div className="picker-sites">
      <SearchField className="nav-filter" aria-label={t('siteFilter')} value={filter} onChange={(v) => (setFilter(v), setLimit(SITES_SHOWN))}>
        <Input placeholder={t('siteFilter')} />
      </SearchField>
      {query.isError ? (
        <p className="state-error" role="alert">{t('loadError')}</p>
      ) : (
        <ListBox
          aria-label={t('pickerSites')}
          className="picker-list"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={siteId ? [siteId] : []}
          onSelectionChange={(keys) => {
            const site = keys !== 'all' && writable.find((s) => keys.has(s.id));
            if (site) onChange(site);
          }}
          items={shown}
        >
          {(s) => <ListBoxItem id={s.id} textValue={s.title} className="picker-item">{s.title}</ListBoxItem>}
        </ListBox>
      )}
      <p className="muted picker-status" role="status">{status}</p>
      {(matches.length > limit || query.hasNextPage) && (
        <Button className="btn nav-more" onPress={() => setLimit(limit + SITES_SHOWN)}>{t('showMore')}</Button>
      )}
    </div>
  );
}

/** The folders of one site, its library first, as a tree to choose in. */
function FolderPicker({ site, pick }: { site: AppSite; pick: FolderPick }) {
  const t = useT();
  const lib = useDocumentLibrary(site.id);
  const root = useNode(lib.data);
  if (lib.isError || root.isError) return <p className="state-error" role="alert">{t('loadError')}</p>;
  if (!root.data) return <p className="muted" role="status">{t('loading')}</p>;
  return (
    <FolderTree
      key={site.id}
      rootId={root.data.id}
      currentId={null}
      ancestorIds={[]}
      label={t('pickerFolders', { site: site.title })}
      pick={pick}
      root={root.data}
      rootLabel={site.title}
    />
  );
}

export interface DestinationTarget {
  node: AppNode;
  /** The library itself is named after its site. */
  name: string;
}

/**
 * The two columns of a destination dialog (a site, then a folder in it) and the line saying what is chosen.
 * It starts in the site `node` is in, when the user may add items there. `problem` says why a folder cannot be
 * chosen (shown with it), or null.
 */
export function DestinationPicker({ node, problem, target, onTarget }: {
  node: AppNode;
  problem: FolderPick['problem'];
  target: DestinationTarget | null;
  onTarget: (target: DestinationTarget | null) => void;
}) {
  const t = useT();
  const [site, setSite] = useState<AppSite | null>(null);
  // Start in the site the items are in, when the user may add items there. List rows carry no
  // path: then the parent (usually the folder on screen, so cached) tells where they are.
  const parent = useNode(node.pathElements.length ? undefined : (node.parentId ?? undefined)).data;
  const startSite = locateNode(parent ?? node).siteId;
  const mine = useMySites().data?.pages.flatMap((p) => p.items) ?? [];
  const shownSite = site ?? mine.find((s) => s.id === startSite && WRITER_ROLES.includes(s.role ?? '')) ?? null;

  const pick: FolderPick = {
    selectedId: target?.node.id ?? null,
    onSelect: (folder) => onTarget({ node: folder, name: isSiteLibrary(folder) && shownSite ? shownSite.title : folder.name }),
    problem,
  };

  return (
    <>
      <div className="picker">
        <section className="picker-col" aria-labelledby="picker-sites-heading">
          <h3 id="picker-sites-heading" className="picker-heading">{t('pickerSites')}</h3>
          <SitePicker siteId={shownSite?.id ?? null} onChange={(s) => (setSite(s), onTarget(null))} />
        </section>
        <section className="picker-col" aria-labelledby="picker-folders-heading">
          <h3 id="picker-folders-heading" className="picker-heading">{t('pickerFolder')}</h3>
          {shownSite ? <FolderPicker site={shownSite} pick={pick} /> : <p className="muted">{t('pickerChooseSite')}</p>}
        </section>
      </div>
      <p className="picker-chosen" role="status">{target ? t('destinationChosen', { folder: target.name }) : t('destinationNone')}</p>
    </>
  );
}

/**
 * Copy to… / Move to…: choose a site, then a folder in it; folders the items cannot go to are shown
 * but not selectable, with the reason. Runs over all items (at most three requests at once), reports
 * "n done, m failed" with a reason per failed item, and offers Undo (move back) after a move.
 */
function FilingDialog({ mode, node, nodes, onClose, onDone }: ActionDialogProps & { mode: FilingMode }) {
  const t = useT();
  const notify = useNotify();
  const qc = useQueryClient();
  const userId = useAuth().user?.id ?? null;
  const change = useChangeSearch();
  const [target, setTarget] = useState<DestinationTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const problem = (folder: AppNode, ancestorIds: string[]) => {
    const found = destinationProblem(folder, nodes, mode, userId, ancestorIds);
    return found && t(PROBLEM_TEXT[found]);
  };

  const submit = async () => {
    if (!target || busy) return;
    setBusy(true);
    const destination = target.node.id;
    const summary = summarise(await runBatch(nodes, (n) => (mode === 'move' ? moveNode : copyNode)(n.id, destination)));
    void refreshAfterFiling(qc, nodes, destination, mode === 'move');
    for (const f of summary.failed) void refreshNode(qc, f.node);
    const { done } = summary;
    if (mode === 'move') {
      // A moved item is no longer in the folder shown: it stops being the current item.
      if (done.some((n) => n.id === latestSearchParams().get('sel')))
        change((latest) => {
          latest.delete('sel');
          return latest;
        }, { replace: true });
    }
    let noticeId = 0;
    let undone = false;
    const undo = async () => {
      if (undone) return;
      undone = true;
      noticeId = notify({ kind: 'success', text: t('movingBack', { count: String(done.length) }) }, noticeId);
      const back = summarise(await runBatch(done, (n) => moveNode(n.id, n.parentId!)));
      await refreshAfterFiling(qc, done, destination, true);
      notify({ kind: back.failed.length ? 'error' : 'success', text: batchText(t, back, ['movedBackOne', 'movedBackMany']) }, noticeId);
    };
    const keys: [keyof Messages, keyof Messages] = mode === 'move' ? ['movedOne', 'movedMany'] : ['copiedOne', 'copiedMany'];
    noticeId = notify({
      kind: summary.failed.length ? 'error' : 'success',
      text: batchText(t, summary, keys, { folder: target.name }),
      ...(mode === 'move' && done.length > 0 && done.every((n) => n.parentId) && { action: { label: t('undo'), onAction: () => void undo() } }),
    });
    onDone?.();
    onClose();
  };

  const many = nodes.length > 1;
  const title = mode === 'move'
    ? many ? t('moveTitleMany', { count: String(nodes.length) }) : t('moveTitleOne', { name: node.name })
    : many ? t('copyTitleMany', { count: String(nodes.length) }) : t('copyTitleOne', { name: node.name });

  return (
    <ActionDialog title={title} busy={busy} onClose={onClose} wide>
      <DestinationPicker node={node} problem={problem} target={target} onTarget={setTarget} />
      <div className="dialog-buttons">
        {/* While the requests run, neither Cancel nor Escape closes it (ActionDialog's busy). */}
        <Button className="btn" onPress={() => onClose()} isDisabled={busy}>{t('cancel')}</Button>
        <Button className="btn btn-primary" isDisabled={!target || busy} onPress={() => void submit()}>
          {t(mode === 'move' ? 'moveHere' : 'copyHere')}
        </Button>
      </div>
    </ActionDialog>
  );
}

export const CopyDialog = (props: ActionDialogProps) => <FilingDialog {...props} mode="copy" />;
export const MoveDialog = (props: ActionDialogProps) => <FilingDialog {...props} mode="move" />;
