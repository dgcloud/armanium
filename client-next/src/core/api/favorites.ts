import { apis } from './client';
import type { Page } from './nodes';
import { mapSite, type AppSite } from './sites';

export interface FavouriteItem {
  /** Node id of the favourited file or folder. */
  id: string;
  name: string;
  isFolder: boolean;
}

export const FAVOURITES_PAGE_SIZE = 25;

export async function listFavourites(skipCount: number): Promise<Page<FavouriteItem>> {
  const res = await apis.favorites.listFavorites('-me-', {
    where: '(EXISTS(target/file) OR EXISTS(target/folder))',
    skipCount,
    maxItems: FAVOURITES_PAGE_SIZE,
  });
  const items: FavouriteItem[] = [];
  for (const { entry } of res.list?.entries ?? []) {
    const target = entry.target as { file?: { guid?: string; name?: string }; folder?: { guid?: string; name?: string } };
    const node = target.folder ?? target.file;
    if (node?.guid) items.push({ id: node.guid, name: node.name ?? '', isFolder: !!target.folder });
  }
  const p = res.list?.pagination;
  return { items, totalItems: p?.totalItems ?? items.length, hasMoreItems: !!p?.hasMoreItems, skipCount: p?.skipCount ?? skipCount };
}

export async function addFavourite(nodeId: string, isFolder: boolean): Promise<void> {
  await apis.favorites.createFavorite('-me-', {
    target: isFolder ? { folder: { guid: nodeId } } : { file: { guid: nodeId } },
  });
}

export async function removeFavourite(nodeId: string): Promise<void> {
  await apis.favorites.deleteFavorite('-me-', nodeId);
}

/** A pinned site is an Alfresco site favourite. All of them: the list is shown in full. */
export async function listPinnedSites(): Promise<AppSite[]> {
  const sites: AppSite[] = [];
  for (let skipCount = 0; ; skipCount += 100) {
    const res = await apis.favorites.listFavorites('-me-', { where: '(EXISTS(target/site))', skipCount, maxItems: 100 });
    for (const { entry } of res.list?.entries ?? []) {
      const site = (entry.target as { site?: Parameters<typeof mapSite>[0] }).site;
      if (site) sites.push(mapSite(site));
    }
    if (!res.list?.pagination?.hasMoreItems || !res.list.entries?.length) return sites;
  }
}

export async function pinSite(guid: string): Promise<void> {
  await apis.favorites.createFavorite('-me-', { target: { site: { guid } } });
}

export const unpinSite = removeFavourite;
