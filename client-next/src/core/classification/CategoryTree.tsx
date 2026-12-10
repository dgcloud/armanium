import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { useHref, useNavigate } from 'react-router-dom';
import { ROOT_CATEGORY, type AppCategory } from '../api/categories';
import { httpStatus } from '../api/client';
import { getConfig } from '../config/config';
import { useSubcategories } from '../hooks/queries';
import { useT } from '../i18n';
import { CollapsibleGroup } from './CollapsibleGroup';

/*
 * The category tree is hand-built like the folder tree (nav/FolderTree.tsx, which says why): a flat list of treeitems in
 * DOM order, one tab stop, branches loaded when opened and paged with Show more. Used to choose several categories (the
 * Add category dialog) and to navigate, each category a link (the Filter section and the search's Refine panel).
 */

export type CategoryTreeMode =
  | { kind: 'pick'; linked: Set<string>; chosen: AppCategory[]; choose: (category: AppCategory) => void }
  | { kind: 'link'; to: (category: AppCategory) => string; state?: unknown; currentId: string | null };

interface TreeState {
  mode: CategoryTreeMode;
  expanded: Set<string>;
  tabKey: string | null;
  toggle: (id: string) => void;
  setTabKey: (key: string) => void;
  focusItem: (key: string) => void;
  /** The current category and those above it: each is shown in its branch even when its page is not loaded yet. */
  path: CategoryInPath[];
}

export type CategoryInPath = AppCategory & { parentId: string };

const indent = (level: number) => ({ paddingLeft: 6 + (level - 1) * 14 });

function StatusItem({ level, children }: { level: number; children: ReactNode }) {
  return <div role="treeitem" aria-disabled="true" aria-level={level} className="tree-item tree-status" style={indent(level)}>{children}</div>;
}

function Chevron({ category, tree }: { category: AppCategory; tree: TreeState }) {
  return (
    <span
      className="tree-chevron"
      aria-hidden="true"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (category.hasChildren) tree.toggle(category.id);
      }}
    >
      {category.hasChildren && (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ transform: tree.expanded.has(category.id) ? 'rotate(90deg)' : undefined }}>
          <path d="M9 6l6 6-6 6" />
        </svg>
      )}
    </span>
  );
}

/** A category as a link (navigation): Enter or a click follows it; a modified click is left to the browser. */
function LinkItem({ category, mode, item }: { category: AppCategory; mode: Extract<CategoryTreeMode, { kind: 'link' }>; item: ItemProps }) {
  const to = mode.to(category);
  const href = useHref(to);
  const navigate = useNavigate();
  return (
    <a
      {...item.attributes}
      href={href}
      aria-current={mode.currentId === category.id ? 'true' : undefined}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(to, { state: mode.state });
      }}
    >
      {item.chevron}
      <span className="tree-label">{category.name}</span>
    </a>
  );
}

interface ItemProps {
  attributes: HTMLAttributes<HTMLElement> & { 'data-key': string; style: CSSProperties };
  chevron: ReactNode;
}

function CategoryItem({ category, level, setSize, position, tree }: { category: AppCategory; level: number; setSize?: number; position?: number; tree: TreeState }) {
  const t = useT();
  const { mode } = tree;
  const item: ItemProps = {
    attributes: {
      role: 'treeitem',
      'data-key': category.id,
      'aria-level': level,
      'aria-setsize': setSize,
      'aria-posinset': position,
      'aria-expanded': category.hasChildren ? tree.expanded.has(category.id) : undefined,
      tabIndex: tree.tabKey === category.id ? 0 : -1,
      className: 'tree-item',
      style: indent(level),
      onFocus: () => tree.setTabKey(category.id),
    },
    chevron: <Chevron category={category} tree={tree} />,
  };
  let row: ReactNode;
  if (mode.kind === 'link') {
    row = <LinkItem category={category} mode={mode} item={item} />;
  } else {
    const linked = mode.linked.has(category.id);
    const selected = linked || mode.chosen.some((c) => c.id === category.id);
    const choose = () => !linked && mode.choose(category);
    row = (
      <div
        {...item.attributes}
        aria-selected={selected}
        aria-disabled={linked || undefined}
        onClick={choose}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          choose();
        }}
      >
        {item.chevron}
        <span className="tree-check" aria-hidden="true">
          {selected && (
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12l5 5 9-10" />
            </svg>
          )}
        </span>
        <span className="tree-label">{category.name}</span>
        {linked && <span className="tree-problem">{t('categoryLinked')}</span>}
      </div>
    );
  }
  return (
    <>
      {row}
      {tree.expanded.has(category.id) && <Branch parentId={category.id} level={level + 1} tree={tree} />}
    </>
  );
}

/** The subcategories of one category; mounted only while it is open, so they load when needed. */
function Branch({ parentId, level, tree }: { parentId: string; level: number; tree: TreeState }) {
  const t = useT();
  const children = useSubcategories(parentId);
  if (children.isPending) return <StatusItem level={level}><span role="status">{t('loading')}</span></StatusItem>;
  if (children.isError) return <StatusItem level={level}><span role="alert">{t('loadError')}</span></StatusItem>;
  const items = children.data.pages.flatMap((p) => p.items);
  if (items.length === 0) return <StatusItem level={level}><span role="status">{t('categoryNoSubcategories')}</span></StatusItem>;
  const total = children.data.pages.at(-1)!.totalItems;
  // Of the path, what is in a page not loaded yet: after the loaded ones, until Show more brings its page (then listed there).
  const ahead = tree.path.filter((c) => c.parentId === parentId && !items.some((x) => x.id === c.id));
  const moreKey = `more:${parentId}`;
  const loadMore = (button: HTMLButtonElement) => {
    if (children.isFetchingNextPage) return;
    const firstNew = items.length;
    void children.fetchNextPage().then(({ data }) => {
      const next = data?.pages.flatMap((p) => p.items)[firstNew];
      const active = document.activeElement;
      if (next && (active === button || active === document.body)) tree.focusItem(next.id);
    });
  };
  return (
    <>
      {items.map((c, i) => <CategoryItem key={c.id} category={c} level={level} setSize={total} position={i + 1} tree={tree} />)}
      {ahead.map((c) => <CategoryItem key={c.id} category={c} level={level} tree={tree} />)}
      {children.hasNextPage && (
        <button
          type="button"
          role="treeitem"
          data-key={moreKey}
          aria-level={level}
          aria-disabled={children.isFetchingNextPage || undefined}
          tabIndex={tree.tabKey === moreKey ? 0 : -1}
          className="tree-item tree-more"
          style={indent(level)}
          onFocus={() => tree.setTabKey(moreKey)}
          onClick={(e) => loadMore(e.currentTarget)}
        >
          {children.isFetchingNextPage ? t('loading') : t('showMore')}
        </button>
      )}
    </>
  );
}

/**
 * `path`: the current category and those above it, top first; those above are opened whenever it changes (the user's own
 * stay as they are), and each is shown even when its page of its branch is not loaded.
 */
export function CategoryTree({ label, mode, path = [] }: { label: string; mode: CategoryTreeMode; path?: CategoryInPath[] }) {
  const treeRef = useRef<HTMLDivElement>(null);
  const expandKey = path.slice(0, -1).map((c) => c.id).join('/');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(expandKey ? expandKey.split('/') : []));
  useEffect(() => {
    if (expandKey) setExpanded((prev) => (expandKey.split('/').every((id) => prev.has(id)) ? prev : new Set([...prev, ...expandKey.split('/')])));
  }, [expandKey]);
  const [tabKey, setTabKey] = useState<string | null>(null);
  const pendingFocus = useRef<string | null>(null);

  // As in FolderTree: exactly one tab stop (the first item until another is focused), and focus for an item asked for once it exists.
  useLayoutEffect(() => {
    const tree = treeRef.current!;
    const repair = () => {
      const pending = pendingFocus.current && tree.querySelector<HTMLElement>(`[role=treeitem][data-key="${CSS.escape(pendingFocus.current)}"]`);
      if (pending) {
        pendingFocus.current = null;
        pending.focus();
      }
      if (tree.querySelector('[role=treeitem][tabindex="0"]')) return;
      const first = tree.querySelector<HTMLElement>('[role=treeitem][data-key]');
      if (first) setTabKey(first.dataset.key!);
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
    setTabKey(id);
  };
  const focusItem = (key: string) => {
    pendingFocus.current = key;
    setTabKey(key);
  };
  const tree: TreeState = { mode, expanded, tabKey, toggle, setTabKey, focusItem, path };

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
        if (state === 'true') toggle(item.dataset.key!);
        else target = items.slice(0, i).reverse().find((el) => levelOf(el) < levelOf(item));
        break;
      default: return;
    }
    e.preventDefault();
    target?.focus();
  };

  return (
    <div role="tree" aria-label={label} aria-multiselectable={mode.kind === 'pick' || undefined} className="tree category-tree" ref={treeRef} onKeyDown={onKeyDown}>
      <Branch parentId={ROOT_CATEGORY} level={1} tree={tree} />
    </div>
  );
}

/**
 * Categories as filter links under a disclosure heading, closed until opened: nothing is requested while closed. It opens
 * whenever `current` changes to a category (and the user may close it again). Left out when switched off in the config;
 * a repository without the category endpoints (older than ACS 7.4, 404) gets a line saying so.
 */
export function CategoryFilter({ to, state, current = null, path, children }: {
  to: (category: AppCategory) => string;
  state?: unknown;
  /** The category filtered on now, if any. */
  current?: string | null;
  path?: CategoryInPath[];
  /** Shown under the tree while open. */
  children?: ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(current !== null);
  // Adjusted while rendering (no effect): a new current category opens the tree, a closed one is otherwise left closed.
  const [shownFor, setShownFor] = useState(current);
  if (shownFor !== current) {
    setShownFor(current);
    if (current !== null) setOpen(true);
  }
  const top = useSubcategories(ROOT_CATEGORY, false);
  if (!getConfig().classification.categories) return null;
  const groups = { closed: new Set(open ? [] : ['categories']), toggle: () => setOpen(!open) };
  return (
    <CollapsibleGroup id="categories" label={t('classCategories')} className="class-group category-filter" groups={groups}>
      {open && (httpStatus(top.error) === 404 ? (
        <p className="muted">{t('categoriesUnavailable')}</p>
      ) : (
        <>
          <CategoryTree label={t('classCategories')} mode={{ kind: 'link', to, state, currentId: current }} path={path} />
          {children}
        </>
      ))}
    </CollapsibleGroup>
  );
}
