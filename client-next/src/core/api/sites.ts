import type { Site, SitePaging } from '@alfresco/js-api';
import { apis } from './client';
import type { Page } from './nodes';

export const SITES_PAGE_SIZE = 25;
/** Sites shown below the pinned ones before "Show more". */
export const INITIAL_SITES = 5;

export interface AppSite {
  id: string;
  guid: string;
  title: string;
  description: string;
  visibility: string;
  /** Set only when the user is a member of the site. */
  role?: string;
}

export function mapSite(site: Site): AppSite {
  return {
    id: site.id,
    guid: site.guid,
    title: site.title || site.id,
    description: site.description ?? '',
    visibility: site.visibility,
    ...(site.role ? { role: site.role } : {}),
  };
}

/** Public sites and the user's own; moderated sites count as private until join requests exist. */
export const isVisibleSite = (site: AppSite): boolean => site.visibility === 'PUBLIC' || !!site.role;

/** The sites endpoints reject a term with fewer than 2 letters or digits. */
export const isSearchTerm = (term: string): boolean => (term.match(/[\p{L}\p{N}]/gu) ?? []).length >= 2;

/** Visible sites of the loaded pages in server order; the same site can come back twice. */
export function visibleSites(pages: AppSite[][]): AppSite[] {
  const seen = new Set<string>();
  return pages.flat().filter((s) => isVisibleSite(s) && !seen.has(s.id) && !!seen.add(s.id));
}

/**
 * Pinned sites by title, then the first `limit` of the other loaded sites (`all` is how many there
 * are). The `current` site, when neither pinned nor among those, follows them, so it is always listed.
 */
export function arrangeSites(pinned: AppSite[], pages: AppSite[][], limit: number, current?: AppSite) {
  const pinnedSites = visibleSites([pinned]).sort((a, b) => a.title.localeCompare(b.title));
  const pinnedIds = new Set(pinned.map((s) => s.id));
  const others = visibleSites(pages).filter((s) => !pinnedIds.has(s.id));
  const shown = others.slice(0, limit);
  if (current && isVisibleSite(current) && !pinnedIds.has(current.id) && !shown.some((s) => s.id === current.id)) {
    shown.push(current);
  }
  return { pinned: pinnedSites, others: shown, all: others.length };
}

const toPage = (res: SitePaging): Page<AppSite> => {
  const items = (res.list?.entries ?? []).map(({ entry }) => mapSite(entry));
  const p = res.list?.pagination;
  return { items, totalItems: p?.totalItems ?? items.length, hasMoreItems: !!p?.hasMoreItems, skipCount: p?.skipCount ?? 0 };
};

/** All sites the server lists, by title; the caller filters with `isVisibleSite`. */
export async function listSites(skipCount: number): Promise<Page<AppSite>> {
  return toPage(await apis.sites.listSites({ skipCount, maxItems: SITES_PAGE_SIZE, orderBy: ['title'] }));
}

export async function findSites(term: string, skipCount: number): Promise<Page<AppSite>> {
  return toPage(await apis.queries.findSites(term, { skipCount, maxItems: SITES_PAGE_SIZE, orderBy: ['title'] }));
}

/** Site roles that may add items (to folders where the site's permissions are not changed). */
export const WRITER_ROLES = ['SiteContributor', 'SiteCollaborator', 'SiteManager'];
export const MY_SITES_PAGE_SIZE = 100;

/**
 * The user's site memberships, by title, with their role. Checked on ACS 26.1: `GET /people/-me-/sites`
 * accepts `orderBy=title` but no `where` on the role (400), so roles are filtered here.
 */
export async function listMySites(skipCount: number): Promise<Page<AppSite>> {
  const res = await apis.sites.listSiteMembershipsForPerson('-me-', { skipCount, maxItems: MY_SITES_PAGE_SIZE, orderBy: ['title'] });
  const p = res.list?.pagination;
  const items = (res.list?.entries ?? []).map((e) => ({ ...mapSite(e.entry.site), role: e.entry.role }));
  return { items, totalItems: p?.totalItems ?? items.length, hasMoreItems: !!p?.hasMoreItems, skipCount: p?.skipCount ?? 0 };
}

export async function getSite(siteId: string): Promise<AppSite> {
  return mapSite((await apis.sites.getSite(siteId)).entry);
}

/** What `PUT /sites/{id}` accepts (ACS 26.1 `SitesImpl`: SITE_MAXLEN_TITLE, SITE_MAXLEN_DESCRIPTION). */
export const SITE_TITLE_MAX = 256;
export const SITE_DESCRIPTION_MAX = 512;

/**
 * Changes the site's title and description, in the request's language (both are multilingual).
 * Visibility is not sent: the repository changes only the fields in the body (ACS 26.1), so it
 * stays as it is, also when someone else changed it meanwhile. An empty description removes it.
 */
export async function updateSite(siteId: string, { title, description }: { title: string; description: string }): Promise<AppSite> {
  return mapSite((await apis.sites.updateSite(siteId, { title, description })).entry);
}

/** Node id of the site's documentLibrary container (rejects with 404 if the site has none). */
export async function getDocumentLibraryId(siteId: string): Promise<string> {
  const res = await apis.nodes.getNode('-root-', { relativePath: `/Sites/${siteId}/documentLibrary` });
  return res.entry.id;
}
