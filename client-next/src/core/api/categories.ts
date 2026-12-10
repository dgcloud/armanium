import { CategoriesApi, type CategoryPaging } from '@alfresco/js-api';
import { getApi } from './client';
import type { Page } from './nodes';

// Categories as ACS 26.1 answers (probed with non-admin users): the endpoints exist from ACS 7.4 (404 before);
// `path` is the parent's path ("/categories/General/Regions"); linking needs write access (403 otherwise) and gives the
// node cm:generalclassifiable; one link answers `entry`, several a `list`.

export const ROOT_CATEGORY = '-root-';
export const CATEGORIES_PAGE_SIZE = 25;

export interface AppCategory {
  id: string;
  /** Untrusted, shown only as text. */
  name: string;
  hasChildren: boolean;
  /** Names from the top down to the category itself (e.g. General, Regions, AFRICA); just the name when no path was asked for. */
  path: string[];
}

/** The names in an API `path` without the leading "/categories", followed by the category's own name. */
export const categoryPath = (path: string | undefined, name: string): string[] =>
  [...(path ?? '').replace(/^\/categories(?=\/|$)/, '').split('/').filter(Boolean), name];

export function mapCategoryPage(res: CategoryPaging, skipCount: number): Page<AppCategory> {
  const items = (res.list?.entries ?? []).flatMap(({ entry: c }) =>
    c ? [{ id: c.id, name: c.name, hasChildren: !!c.hasChildren, path: categoryPath(c.path, c.name) }] : []);
  const p = res.list?.pagination;
  return { items, totalItems: p?.totalItems ?? items.length, hasMoreItems: !!p?.hasMoreItems, skipCount: p?.skipCount ?? skipCount };
}

const categories = () => new CategoriesApi(getApi());

/** A category id from a URL: the characters of a node id only (it goes into a search query); else null. `-root-` is no category. */
export const categoryId = (raw: string | null | undefined): string | null => (raw && /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(raw) ? raw : null);

/** `GET /categories/{id}?include=path`: the category with its path, and its parent (`-root-` at the top). */
export async function getCategory(id: string): Promise<AppCategory & { parentId: string }> {
  const { entry: c } = await categories().getCategory(id, { include: ['path'] });
  return { id: c.id, name: c.name, hasChildren: !!c.hasChildren, path: categoryPath(c.path, c.name), parentId: c.parentId ?? ROOT_CATEGORY };
}

/** `GET /categories/{id}/subcategories` (`-root-` for the top), a page at a time. */
export async function listSubcategories(parentId: string, skipCount = 0): Promise<Page<AppCategory>> {
  return mapCategoryPage(await categories().getSubcategories(parentId, { skipCount, maxItems: CATEGORIES_PAGE_SIZE }), skipCount);
}

/** `GET /nodes/{id}/category-links?include=path`, a page at a time. */
export async function listNodeCategories(nodeId: string, skipCount = 0): Promise<Page<AppCategory>> {
  return mapCategoryPage(await categories().getCategoryLinksForNode(nodeId, { skipCount, maxItems: CATEGORIES_PAGE_SIZE, include: ['path'] }), skipCount);
}

/** One `POST /nodes/{id}/category-links?include=path` for all of `ids`; the answer is not needed (the list is read again). */
export const linkCategories = async (nodeId: string, ids: string[]): Promise<void> => {
  await categories().linkNodeToCategory(nodeId, ids.map((categoryId) => ({ categoryId })), { include: ['path'] });
};

export const unlinkCategory = (nodeId: string, categoryId: string): Promise<void> => categories().unlinkNodeFromCategory(nodeId, categoryId);
