import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useHref, useNavigate } from 'react-router-dom';
import type { AppNode } from '../api/nodes';
import { flatItems, useChildren } from '../hooks/queries';
import { useT } from '../i18n';

/*
 * WAI-ARIA tree, hand-built. react-aria-components 1.22 Tree/NavigationTree render role="treegrid"
 * (rows and gridcells with extra expand buttons), not the tree/treeitem pattern the design uses.
 *
 * The items are a flat list in DOM order (aria-level/posinset/setsize give the structure), so
 * keyboard navigation only needs the DOM. One item has tabindex 0 (roving tabindex).
 * shortcut: no type-ahead (APG optional); add if folder lists get long.
 */

/**
 * A tree to choose a folder in (the copy/move destination), instead of one to navigate with:
 * items are not links; Enter, Space or a click chooses one that `problem` has nothing against.
 */
export interface FolderPick {
  selectedId: string | null;
  onSelect: (node: AppNode) => void;
  /** Why the folder cannot be chosen (read out with it), or null; `ancestorIds`: the folders expanded to reach it, top first. */
  problem: (node: AppNode, ancestorIds: string[]) => string | null;
}

interface TreeState {
  pick?: FolderPick;
  expanded: Set<string>;
  currentId: string | null;
  tabKey: string | null;
  toggle: (id: string) => void;
  setFocusKey: (key: string) => void;
  /** Moves the tab stop and keyboard focus to the item with this key. */
  focusItem: (key: string) => void;
}

const INDENT = 14;
const indent = (level: number) => ({ paddingLeft: 6 + (level - 1) * INDENT });

function Chevron({ open }: { open: boolean }) {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: open ? 'rotate(90deg)' : undefined }}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </svg>
  );
}

/** Loading / error / empty text at the given level; no data-key, so not focusable and skipped by the keyboard. */
function StatusItem({ level, children }: { level: number; children: ReactNode }) {
  return (
    <div role="treeitem" aria-disabled="true" aria-level={level} className="tree-item tree-status" style={indent(level)}>
      {children}
    </div>
  );
}

function FolderItem({ node, level, setSize, position, tree, ancestors, label = node.name }: { node: AppNode; level: number; setSize: number; position: number; tree: TreeState; ancestors: string[]; label?: string }) {
  const to = `/browse/${node.id}`;
  const href = useHref(to);
  const navigate = useNavigate();
  const open = tree.expanded.has(node.id);
  // Its folders as far as loaded (never fetched here): once known to be none, it is a leaf, not collapsed.
  const loaded = useChildren(node.id, { kind: 'folders', enabled: false });
  const expandedState = loaded.isSuccess && flatItems(loaded.data).length === 0 ? undefined : open;
  const chevron = (
    <span
      className="tree-chevron"
      aria-hidden="true"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        tree.toggle(node.id);
      }}
    >
      <Chevron open={open} />
    </span>
  );
  if (tree.pick) {
    const { pick } = tree;
    const problem = pick.problem(node, ancestors);
    return (
      <>
        <div
          role="treeitem"
          data-key={node.id}
          aria-level={level}
          aria-setsize={setSize}
          aria-posinset={position}
          aria-expanded={expandedState}
          aria-selected={pick.selectedId === node.id}
          aria-disabled={problem ? true : undefined}
          tabIndex={tree.tabKey === node.id ? 0 : -1}
          className="tree-item"
          style={indent(level)}
          onFocus={() => tree.setFocusKey(node.id)}
          onClick={() => !problem && pick.onSelect(node)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            if (!problem) pick.onSelect(node);
          }}
        >
          {chevron}
          <FolderIcon />
          <span className="tree-label">{label}</span>
          {problem && <span className="tree-problem">{problem}</span>}
        </div>
        {open && <Branch parentId={node.id} level={level + 1} tree={tree} ancestors={[...ancestors, node.id]} />}
      </>
    );
  }
  return (
    <>
      <a
        role="treeitem"
        href={href}
        data-key={node.id}
        aria-level={level}
        aria-setsize={setSize}
        aria-posinset={position}
        aria-expanded={expandedState}
        aria-current={node.id === tree.currentId ? 'page' : undefined}
        tabIndex={tree.tabKey === node.id ? 0 : -1}
        className="tree-item"
        style={indent(level)}
        onFocus={() => tree.setFocusKey(node.id)}
        onClick={(e) => {
          if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // let the browser open a new tab
          e.preventDefault();
          navigate(to);
        }}
      >
        {chevron}
        <FolderIcon />
        <span className="tree-label">{label}</span>
      </a>
      {open && <Branch parentId={node.id} level={level + 1} tree={tree} ancestors={[...ancestors, node.id]} />}
    </>
  );
}

/** The folders under one parent; mounted only while the parent is expanded, so children load lazily. */
function Branch({ parentId, level, tree, ancestors }: { parentId: string; level: number; tree: TreeState; ancestors: string[] }) {
  const t = useT();
  const children = useChildren(parentId, { kind: 'folders' });
  if (children.isPending) return <StatusItem level={level}><span role="status">{t('loading')}</span></StatusItem>;
  if (children.isError) return <StatusItem level={level}><span role="alert">{t('loadError')}</span></StatusItem>;
  const folders = flatItems(children.data);
  // In the same live region as "Loading…" when it replaces it, so it is announced.
  if (folders.length === 0) return <StatusItem level={level}><span role="status">{t('navNoSubfolders')}</span></StatusItem>;
  const total = children.data.pages[children.data.pages.length - 1].totalItems;
  const moreKey = `more:${parentId}`;
  const loadMore = (button: HTMLButtonElement) => {
    if (children.isFetchingNextPage) return;
    const firstNew = folders.length;
    void children.fetchNextPage().then(({ data }) => {
      const next = flatItems(data)[firstNew];
      // Only when focus is still on the button, or fell to <body> because the button went away.
      const active = document.activeElement;
      if (next && (active === button || active === document.body)) tree.focusItem(next.id);
    });
  };
  return (
    <>
      {folders.map((f, i) => (
        <FolderItem key={f.id} node={f} level={level} setSize={total} position={i + 1} tree={tree} ancestors={ancestors} />
      ))}
      {children.hasNextPage && (
        // aria-disabled, not disabled, while loading: a disabled button would drop keyboard focus.
        <button
          type="button"
          role="treeitem"
          data-key={moreKey}
          aria-level={level}
          aria-disabled={children.isFetchingNextPage || undefined}
          tabIndex={tree.tabKey === moreKey ? 0 : -1}
          className="tree-item tree-more"
          style={indent(level)}
          onFocus={() => tree.setFocusKey(moreKey)}
          onClick={(e) => loadMore(e.currentTarget)}
        >
          {children.isFetchingNextPage ? t('loading') : t('showMore')}
        </button>
      )}
    </>
  );
}

/**
 * Folder tree rooted at a documentLibrary. `ancestorIds` of the current folder are opened automatically.
 * With `pick`, it is a tree to choose a folder in, and the library itself (`root`, named `rootLabel`) is its first item.
 */
export function FolderTree({ rootId, currentId, ancestorIds, label, pick, root, rootLabel }: {
  rootId: string;
  currentId: string | null;
  ancestorIds: string[];
  label?: string;
  pick?: FolderPick;
  root?: AppNode;
  rootLabel?: string;
}) {
  const t = useT();
  const treeRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(root ? [root.id] : []));
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const pendingFocus = useRef<string | null>(null);

  const ancestors = ancestorIds.join(',');
  useEffect(() => {
    if (ancestors) setExpanded((prev) => new Set([...prev, ...ancestors.split(',')]));
  }, [ancestors]);

  // Branches load, page and collapse on their own renders, so watch the DOM rather than this
  // component's renders: keep exactly one tab stop (current folder, else the first item) and
  // focus an item asked for by focusItem once it exists.
  useLayoutEffect(() => {
    const tree = treeRef.current!;
    const repair = () => {
      const find = (key: string) => tree.querySelector<HTMLElement>(`[role=treeitem][data-key="${CSS.escape(key)}"]`);
      const pending = pendingFocus.current && find(pendingFocus.current);
      if (pending) {
        pendingFocus.current = null;
        pending.focus();
      }
      if (tree.querySelector('[role=treeitem][tabindex="0"]')) return;
      const target = tree.querySelector<HTMLElement>('[role=treeitem][aria-current]') ?? tree.querySelector<HTMLElement>('[role=treeitem][data-key]');
      if (target) setFocusKey(target.dataset.key!);
    };
    repair();
    const observer = new MutationObserver(repair);
    observer.observe(tree, { subtree: true, childList: true, attributes: true, attributeFilter: ['tabindex'] });
    return () => observer.disconnect();
  }, []);

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
    setFocusKey(id); // collapsing must not leave the tab stop on a hidden descendant
  };
  const focusItem = (key: string) => {
    pendingFocus.current = key;
    setFocusKey(key);
  };
  const tree: TreeState = { pick, expanded, currentId, tabKey: focusKey ?? currentId, toggle, setFocusKey, focusItem };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>('[role=treeitem]');
    if (!item || e.altKey || e.ctrlKey || e.metaKey) return;
    const items = [...treeRef.current!.querySelectorAll<HTMLElement>('[role=treeitem][data-key]')];
    const i = items.indexOf(item);
    const levelOf = (el: HTMLElement) => Number(el.getAttribute('aria-level'));
    const state = item.getAttribute('aria-expanded');
    let target: HTMLElement | undefined;
    switch (e.key) {
      case 'ArrowDown': target = items[i + 1]; break;
      case 'ArrowUp': target = items[i - 1]; break;
      case 'Home': target = items[0]; break;
      case 'End': target = items[items.length - 1]; break;
      case 'ArrowRight':
        if (state === 'false') toggle(item.dataset.key!);
        else if (state === 'true' && items[i + 1] && levelOf(items[i + 1]) > levelOf(item)) target = items[i + 1];
        break;
      case 'ArrowLeft':
        // Also a leaf that is open (no aria-expanded): its "No subfolders" row goes first.
        if (expanded.has(item.dataset.key!)) toggle(item.dataset.key!);
        else target = items.slice(0, i).reverse().find((el) => levelOf(el) < levelOf(item));
        break;
      default: return; // Enter on a folder is the native activation of its link (or chooses it, see FolderItem)
    }
    e.preventDefault();
    target?.focus();
  };

  return (
    <div role="tree" aria-label={label ?? t('navFolders')} className="tree" ref={treeRef} onKeyDown={onKeyDown}>
      {root ? (
        <FolderItem node={root} label={rootLabel} level={1} setSize={1} position={1} tree={tree} ancestors={[]} />
      ) : (
        <Branch parentId={rootId} level={1} tree={tree} ancestors={[rootId]} />
      )}
    </div>
  );
}
