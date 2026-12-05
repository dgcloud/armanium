import type { Site, SitePaging } from '@alfresco/js-api';
import { apis } from './client';
import { PAGE_SIZE, type Page } from './nodes';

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

export type Visibility = 'PUBLIC' | 'PRIVATE';

/**
 * Changes what is given of the site's title, description and visibility; the repository changes only the fields in
 * the body (ACS 26.1), so what is left out stays as it is, also when someone else changed it meanwhile. Title and
 * description are multilingual: the request's language's version is written. An empty description removes it.
 */
export async function updateSite(siteId: string, changes: { title?: string; description?: string; visibility?: Visibility }): Promise<AppSite> {
  return mapSite((await apis.sites.updateSite(siteId, changes)).entry);
}

/**
 * Creates a site; its creator becomes its manager and the site a favourite of theirs (ACS 26.1). Any user may do it,
 * the client decides who is offered it. `id` is the short name, a permanent part of the site's address.
 */
export async function createSite(site: { id: string; title: string; description: string; visibility: Visibility }): Promise<AppSite> {
  return mapSite((await apis.sites.createSite(site)).entry);
}

export const MY_GROUPS_PAGE_SIZE = 100;

/** The ids of the groups the user is in, transitively and with every site's groups (ACS 26.1); only `id` is asked for. */
export async function listMyGroupIds(skipCount: number): Promise<Page<string>> {
  const res = await apis.groups.listGroupMembershipsForPerson('-me-', { skipCount, maxItems: MY_GROUPS_PAGE_SIZE, fields: ['id'] });
  const items = (res.list?.entries ?? []).flatMap((e) => (e.entry.id ? [e.entry.id] : []));
  const p = res.list?.pagination;
  return { items, totalItems: p?.totalItems ?? items.length, hasMoreItems: !!p?.hasMoreItems, skipCount: p?.skipCount ?? skipCount };
}

/** A user or a group in a site, with the role it has there. */
export interface SiteMember {
  /** The user name, or the group's id (`GROUP_…`). */
  id: string;
  name: string;
  /** A user's e-mail address. */
  detail?: string;
  role: string;
  isGroup: boolean;
}

const pageOf = (items: SiteMember[], p: { totalItems?: number; hasMoreItems?: boolean; skipCount?: number } | undefined, skipCount: number): Page<SiteMember> => ({
  items, totalItems: p?.totalItems ?? items.length, hasMoreItems: !!p?.hasMoreItems, skipCount: p?.skipCount ?? skipCount,
});

/**
 * The users who are members of the site themselves. Without the filter the repository lists a user once per way of
 * membership, and the users who are only in a member group too (ACS 26.1); those have the group's role.
 */
export async function listSiteUsers(siteId: string, skipCount: number): Promise<Page<SiteMember>> {
  const res = await apis.sites.listSiteMemberships(siteId, { where: '(isMemberOfGroup=false)', skipCount, maxItems: PAGE_SIZE });
  const items = (res.list?.entries ?? []).map(({ entry: { id, role, person } }) => ({
    id: person?.id ?? id,
    name: person?.displayName || [person?.firstName, person?.lastName].filter(Boolean).join(' ') || id,
    ...(person?.email && { detail: person.email }),
    role,
    isGroup: false,
  }));
  return pageOf(items, res.list?.pagination, skipCount);
}

export async function listSiteGroups(siteId: string, skipCount: number): Promise<Page<SiteMember>> {
  const res = await apis.sites.listSiteGroups(siteId, { skipCount, maxItems: PAGE_SIZE });
  const items = (res.list?.entries ?? []).map(({ entry: { id, role, group } }) => ({
    id, name: group?.displayName || id.replace(/^GROUP_/, ''), role, isGroup: true,
  }));
  return pageOf(items, res.list?.pagination, skipCount);
}

/** A member is a user or a group; the two have their own endpoints. */
export type MemberRef = { id: string; isGroup: boolean };

export async function addSiteMember(siteId: string, who: MemberRef, role: string): Promise<void> {
  if (who.isGroup) await apis.sites.createSiteGroupMembership(siteId, { id: who.id, role });
  else await apis.sites.createSiteMembership(siteId, { id: who.id, role });
}

export async function changeSiteMemberRole(siteId: string, who: MemberRef, role: string): Promise<void> {
  if (who.isGroup) await apis.sites.updateSiteGroupMembership(siteId, who.id, { role });
  else await apis.sites.updateSiteMembership(siteId, who.id, { role });
}

export async function removeSiteMember(siteId: string, who: MemberRef): Promise<void> {
  if (who.isGroup) await apis.sites.deleteSiteGroupMembership(siteId, who.id);
  else await apis.sites.deleteSiteMembership(siteId, who.id);
}

/** Node id of the site's documentLibrary container (rejects with 404 if the site has none). */
export async function getDocumentLibraryId(siteId: string): Promise<string> {
  const res = await apis.nodes.getNode('-root-', { relativePath: `/Sites/${siteId}/documentLibrary` });
  return res.entry.id;
}
