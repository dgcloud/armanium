import { EVERYONE } from '../api/permissions';
import type { NodePermissions, PermissionEntry } from '../api/nodes';
import type { Translate } from '../i18n';
import type { Messages } from '../i18n/en';

/** The roles a site gives its members, each held by one group per site. */
export const SITE_ROLES = ['SiteManager', 'SiteCollaborator', 'SiteContributor', 'SiteConsumer'] as const;

const ROLE_TEXT: Record<string, keyof Messages> = {
  Consumer: 'roleConsumer',
  Editor: 'roleEditor',
  Contributor: 'roleContributor',
  Collaborator: 'roleCollaborator',
  Coordinator: 'roleCoordinator',
  SiteConsumer: 'roleSiteConsumer',
  SiteContributor: 'roleSiteContributor',
  SiteCollaborator: 'roleSiteCollaborator',
  SiteManager: 'roleSiteManager',
};

/** A role's label; another permission name (e.g. `ReadPermissions`) as the repository has it. */
export const roleLabel = (role: string, t: Translate): string => (ROLE_TEXT[role] ? t(ROLE_TEXT[role]) : role);

/**
 * A site's group: `GROUP_site_<siteId>` (all members) or `GROUP_site_<siteId>_<SiteRole>`. Site ids may hold
 * `_` and `-`, so the role is taken from the end of the name.
 */
export function parseSiteGroup(authorityId: string): { siteId: string; role: string | null } | null {
  const prefix = 'GROUP_site_';
  if (!authorityId.startsWith(prefix)) return null;
  const rest = authorityId.slice(prefix.length);
  const role = SITE_ROLES.find((r) => rest.endsWith(`_${r}`) && rest.length > r.length + 1);
  if (role) return { siteId: rest.slice(0, -role.length - 1), role };
  return rest ? { siteId: rest, role: null } : null;
}

/** The id without the `GROUP_` prefix: what is shown while a name loads or when there is none. */
export const bareId = (authorityId: string): string => authorityId.replace(/^GROUP_/, '');

/**
 * The name of Everyone or of a site's group, made without asking the repository; null for any other
 * authority. The site's title is used when the node is in that site, else the id with a capital.
 */
export function fixedName(authorityId: string, site: { id: string; title: string } | null, t: Translate): string | null {
  if (authorityId === EVERYONE) return t('permEveryone');
  const group = parseSiteGroup(authorityId);
  if (!group) return null;
  const title = site && site.id === group.siteId ? site.title : group.siteId.charAt(0).toUpperCase() + group.siteId.slice(1);
  return group.role ? t('permSiteGroup', { site: title, role: roleLabel(group.role, t) }) : t('permSiteMembers', { site: title });
}

export interface PermissionRow extends PermissionEntry {
  displayName: string;
  isGroup: boolean;
}

/** Rows by display name, then role label, in the UI language. */
export function sortRows(entries: PermissionEntry[], nameOf: (id: string) => string, t: Translate, language: string): PermissionRow[] {
  const rows = entries.map((e) => ({ ...e, displayName: nameOf(e.authorityId), isGroup: e.authorityId.startsWith('GROUP_') }));
  const compare = new Intl.Collator(language).compare;
  return rows.sort((a, b) => compare(a.displayName, b.displayName) || compare(roleLabel(a.name, t), roleLabel(b.name, t)));
}

/**
 * The entry the repository adds itself inside a site while inheritance is off: the site's managers. It
 * comes back on every write, so it is not offered for change.
 */
export const isKeptManagerEntry = (e: PermissionEntry, permissions: NodePermissions, siteId: string | null): boolean =>
  !!siteId && !permissions.isInheritanceEnabled && e.authorityId === `GROUP_site_${siteId}_SiteManager` && e.name === 'SiteManager' && e.accessStatus === 'ALLOWED';

/** Whether `authorityId` already has `role` on the node itself, allowed or denied. */
export const hasLocalRole = (permissions: NodePermissions, authorityId: string, role: string): boolean =>
  permissions.locallySet.some((e) => e.authorityId === authorityId && e.name === role);
