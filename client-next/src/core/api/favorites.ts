import { apis } from './client';
import { mapSite, type AppSite } from './sites';

export interface FavouriteItem {
  /** Node id of the favourited file or folder. */
  id: string;
  name: string;
  isFolder: boolean;
}

export async function listFavourites(): Promise<FavouriteItem[]> {
  // shortcut: first 100 favourites only, add paging if users keep more.
  const res = await apis.favorites.listFavorites('-me-', {
    where: '(EXISTS(target/file) OR EXISTS(target/folder))',
    maxItems: 100,
  });
  const items: FavouriteItem[] = [];
  for (const { entry } of res.list?.entries ?? []) {
    const target = entry.target as { file?: { guid?: string; name?: string }; folder?: { guid?: string; name?: string } };
    const node = target.folder ?? target.file;
    if (node?.guid) items.push({ id: node.guid, name: node.name ?? '', isFolder: !!target.folder });
  }
  return items;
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
