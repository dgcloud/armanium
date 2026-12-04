import type { InfiniteData } from '@tanstack/react-query';
import type { AppNode, Page } from '../api/nodes';

// Pure updates of cached node data after a change; the mutation hooks apply them to the query cache.

type Pages<T> = InfiniteData<Page<T>>;

/** The node renamed, or its path element when it lies below the renamed node; else unchanged (same object). */
export function renamed<T extends AppNode>(node: T, id: string, name: string): T {
  if (node.id === id) return { ...node, name };
  if (!node.pathElements.some((e) => e.id === id)) return node;
  return { ...node, pathElements: node.pathElements.map((e) => (e.id === id ? { ...e, name } : e)) };
}

/** The node itself, or something below it. */
export const isAtOrBelow = (node: AppNode, id: string): boolean =>
  node.id === id || node.pathElements.some((e) => e.id === id);

export const pagesContain = <T extends { id: string }>(data: Pages<T> | undefined, id: string): boolean =>
  !!data?.pages.some((p) => p.items.some((n) => n.id === id));

/** Every item mapped; the same object back when nothing changed, so nothing re-renders. */
export function mapPages<T>(data: Pages<T>, fn: (item: T) => T): Pages<T> {
  let changed = false;
  const pages = data.pages.map((page) => {
    const items = page.items.map((item) => {
      const next = fn(item);
      if (next !== item) changed = true;
      return next;
    });
    return { ...page, items };
  });
  return changed ? { ...data, pages } : data;
}

/** Without the item; the totals count one less. The same object back when it was not there. */
export function removeFromPages<T extends { id: string }>(data: Pages<T>, id: string): Pages<T> {
  if (!pagesContain(data, id)) return data;
  return {
    ...data,
    pages: data.pages.map((p) => ({ ...p, items: p.items.filter((n) => n.id !== id), totalItems: Math.max(0, p.totalItems - 1) })),
  };
}

/**
 * The favourites after the node `id` was deleted. `'reload'` when it is in a loaded page (the later ones move up),
 * or when it is not known whether it was one and pages are not loaded yet. Known to be one (`isFavourite`), on a
 * page not loaded yet: only the total drops, no request. Else unchanged (same object).
 */
export function favouritesAfterDelete<T extends { id: string }>(data: Pages<T>, id: string, isFavourite: boolean | undefined): Pages<T> | 'reload' {
  const more = !!data.pages.at(-1)?.hasMoreItems;
  if (pagesContain(data, id) || (isFavourite === undefined && more)) return 'reload';
  if (!isFavourite || !more) return data;
  const loaded = data.pages.reduce((n, p) => n + p.items.length, 0);
  const totalItems = Math.max(data.pages[0].totalItems - 1, loaded);
  return { ...data, pages: data.pages.map((p, i) => ({ ...p, totalItems, hasMoreItems: i < data.pages.length - 1 ? p.hasMoreItems : totalItems > loaded })) };
}
