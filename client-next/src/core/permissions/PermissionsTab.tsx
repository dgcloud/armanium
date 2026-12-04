import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type ReactNode } from 'react';
import { Button, Input, Label, SearchField } from 'react-aria-components';
import { ActionDialog } from '../actions/dialogs';
import { refreshNode, useChangePermissions } from '../actions/mutations';
import { errorSummary, httpStatus } from '../api/client';
import type { AppNode, NodePermissions, PermissionEntry } from '../api/nodes';
import { EVERYONE, PermissionsChangedError, type Authority, type PermissionChange } from '../api/permissions';
import { isSearchTerm } from '../api/sites';
import { ShowMore } from '../browse/ShowMore';
import { GroupIcon, UserIcon } from '../browse/icons';
import { useAuthorityNames, useAuthoritySearch } from '../hooks/queries';
import { useNodeLocation } from '../hooks/useBrowseLocation';
import { useDebounced } from '../hooks/useDebounced';
import { useLanguage, useT } from '../i18n';
import { CloseIcon, useNotify } from '../notifications';
import {
  bareId, fixedName, hasLocalRole, isKeptManagerEntry, parseSiteGroup, roleLabel, sortRows, SITE_ROLES, type PermissionRow,
} from './authorities';

/** Writes one change and says whether it was made. */
type Write = (change: PermissionChange, success: string) => Promise<boolean>;
type Site = { id: string; title: string } | null;

const same = (a: PermissionEntry, b: PermissionEntry) =>
  a.authorityId === b.authorityId && a.name === b.name && a.accessStatus === b.accessStatus;

/**
 * The Permissions tab: whether the item inherits, what is set on it and what it inherits. With
 * `updatePermissions` each change is written at once (one at a time; the controls are disabled meanwhile).
 */
export function PermissionsTab({ node }: { node: AppNode }) {
  const t = useT();
  const { language } = useLanguage();
  const notify = useNotify();
  const qc = useQueryClient();
  const change = useChangePermissions();
  const location = useNodeLocation(node);
  const site: Site = location.site && { id: location.site.id, title: location.site.title };
  const [confirmOff, setConfirmOff] = useState(false);
  const [adding, setAdding] = useState(false);
  const localHeading = useRef<HTMLHeadingElement>(null);
  const writing = useRef(false);
  const localId = useId();
  const inheritedId = useId();
  const perms = node.permissions;
  const all = perms ? [...perms.locallySet, ...perms.inherited] : [];
  const names = useAuthorityNames([...new Set(all.map((e) => e.authorityId).filter((id) => fixedName(id, null, t) === null))]);
  if (!perms) return <p className="muted" role="status">{t('loading')}</p>;

  const nameOf = (id: string) => fixedName(id, site, t) ?? names.get(id) ?? bareId(id);
  const mayEdit = node.allowableOperations.includes('updatePermissions');
  const busy = change.isPending;
  const pending = busy ? change.variables?.change : undefined;

  const write: Write = async (c, success) => {
    // A ref, not isPending: a second press before the next render must not start a second write.
    if (writing.current) return false;
    writing.current = true;
    try {
      await change.mutateAsync({ node, change: c });
      notify({ kind: 'success', text: success });
      return true;
    } catch (error) {
      const status = httpStatus(error);
      const text = error instanceof PermissionsChangedError
        ? t('permChangedMeanwhile', { name: node.name })
        // No answer, or one from a proxy or a failing server: the change may have been made.
        : status === undefined || status >= 500
        ? t('permLost', { name: node.name })
        : t('permRefused', { name: node.name, reason: errorSummary(error).replace(/^\d+ /, '') || t('permNoReason') });
      notify({ kind: 'error', text });
      void refreshNode(qc, node);
      return false;
    } finally {
      writing.current = false;
    }
  };
  const saved = t('permSaved', { name: node.name });
  const inherits = pending?.kind === 'inherit' ? pending.enabled : perms.isInheritanceEnabled;
  const local = sortRows(perms.locallySet, nameOf, t, language);

  return (
    <div className="perm-tab">
      <div className="perm-head">
        {mayEdit ? (
          <label className="field-check">
            <input
              type="checkbox"
              checked={inherits}
              aria-disabled={busy}
              onChange={(e) => {
                if (busy) return;
                if (e.target.checked) void write({ kind: 'inherit', enabled: true }, saved);
                else setConfirmOff(true);
              }}
            />
            {t('permInherit')}
          </label>
        ) : (
          <p>{t(perms.isInheritanceEnabled ? 'permInherits' : 'permNotInherits')}</p>
        )}
        <span className="muted" role="status">{busy ? t('permSaving') : ''}</span>
      </div>
      <section className="prop-group" aria-labelledby={localId}>
        <h4 id={localId} ref={localHeading} tabIndex={-1}>{t('permLocal')}</h4>
        {local.length === 0 ? (
          <p className="muted">{t('permLocalNone')}</p>
        ) : (
          <ul className="perm-list" aria-labelledby={localId}>
            {local.map((row, i) => {
              const kept = isKeptManagerEntry(row, perms, location.siteId);
              const editable = mayEdit && !kept;
              // Another site's group (any site group outside a site) keeps its role: no mixing between sites.
              const group = parseSiteGroup(row.authorityId);
              const otherSite = !!group && group.siteId !== location.siteId;
              const role = pending?.kind === 'role' && same(pending.entry, row) ? pending.role : row.name;
              const remove = () => {
                if (busy) return;
                // The row goes away: focus stays in the section.
                void write({ kind: 'remove', entry: row }, saved).then((done) => done && localHeading.current?.focus());
              };
              return (
                <Row key={`${row.authorityId}|${row.accessStatus}|${local.slice(0, i).filter((r) => r.authorityId === row.authorityId).length}`} row={row}>
                  {editable && !otherSite && row.accessStatus !== 'DENIED' ? (
                    <select
                      className="perm-select"
                      aria-label={t('permRoleOf', { name: row.displayName })}
                      value={role}
                      aria-disabled={busy}
                      onChange={(e) => !busy && void write({ kind: 'role', entry: row, role: e.target.value }, saved)}
                    >
                      {/* Not a role the authority holds in another entry: the repository refuses the same role twice. */}
                      {[...new Set([...perms.settable, row.name])].filter((r) => r === row.name || !hasLocalRole(perms, row.authorityId, r))
                        .map((r) => <option key={r} value={r}>{roleLabel(r, t)}</option>)}
                    </select>
                  ) : (
                    <RoleText row={row} />
                  )}
                  {editable && (
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t('permRemove', { name: row.displayName, role: roleLabel(row.name, t) })}
                      aria-disabled={busy}
                      onClick={remove}
                    >
                      <CloseIcon />
                    </button>
                  )}
                  {kept && <span className="muted perm-note">{t('permManagersKept')}</span>}
                </Row>
              );
            })}
          </ul>
        )}
        {mayEdit && (
          <div className="quick-actions">
            <button type="button" className="btn" aria-disabled={busy} onClick={() => !busy && setAdding(true)}>{t('permAdd')}</button>
          </div>
        )}
      </section>
      {perms.isInheritanceEnabled && (
        <section className="prop-group" aria-labelledby={inheritedId}>
          <h4 id={inheritedId}>{t('permInherited')}</h4>
          {perms.inherited.length === 0 ? (
            <p className="muted">{t('permInheritedNone')}</p>
          ) : (
            <ul className="perm-list" aria-labelledby={inheritedId}>
              {sortRows(perms.inherited, nameOf, t, language).map((row, i) => (
                <Row key={i} row={row}><RoleText row={row} /></Row>
              ))}
            </ul>
          )}
        </section>
      )}
      {confirmOff && (
        <ActionDialog title={t('permOffTitle')} busy={false} onClose={() => setConfirmOff(false)} alert>
          <p>{t('permOffText', { name: node.name })}</p>
          <div className="dialog-buttons">
            <Button className="btn" onPress={() => setConfirmOff(false)} autoFocus>{t('cancel')}</Button>
            <Button
              className="btn btn-danger"
              onPress={() => {
                setConfirmOff(false);
                void write({ kind: 'inherit', enabled: false }, saved);
              }}
            >
              {t('permOffConfirm')}
            </Button>
          </div>
        </ActionDialog>
      )}
      {adding && (
        <AddDialog node={node} permissions={perms} siteId={location.siteId} site={site} busy={busy} write={write} onClose={() => setAdding(false)} />
      )}
    </div>
  );
}

function Row({ row, children }: { row: PermissionRow; children: ReactNode }) {
  return (
    <li className="perm-row">
      <span className="perm-icon">{row.isGroup ? <GroupIcon /> : <UserIcon />}</span>
      <span className="perm-name">{row.displayName}</span>
      {children}
    </li>
  );
}

function RoleText({ row }: { row: PermissionRow }) {
  const t = useT();
  return (
    <span className="perm-role">
      {roleLabel(row.name, t)}
      {row.accessStatus === 'DENIED' && <span className="perm-denied">{t('permDenied')}</span>}
    </span>
  );
}

/**
 * Add user or group: a role, then a person or group found by name (both paged), or one of the fixed
 * choices: Everyone and, inside a site, that site's groups. Groups of other sites are never offered.
 * It stays open for more; react-aria puts focus back on the Add button when it closes.
 */
function AddDialog({ node, permissions, siteId, site, busy, write, onClose }: {
  node: AppNode;
  permissions: NodePermissions;
  siteId: string | null;
  site: Site;
  busy: boolean;
  write: Write;
  onClose: () => void;
}) {
  const t = useT();
  const { settable } = permissions;
  const [role, setRole] = useState(settable.includes('Consumer') ? 'Consumer' : settable[0] ?? 'Consumer');
  const [text, setText] = useState('');
  const term = useDebounced(text.trim(), 300);
  const searching = isSearchTerm(term);
  const people = useAuthoritySearch('people', term, searching);
  const groups = useAuthoritySearch('groups', term, searching);
  const fixed: Authority[] = [EVERYONE, ...(siteId ? SITE_ROLES.map((r) => `GROUP_site_${siteId}_${r}`) : [])]
    .map((id) => ({ id, name: fixedName(id, site, t)! }));
  const add = (a: Authority) =>
    write({ kind: 'add', authorityId: a.id, role }, t('permAdded', { who: a.name, role: roleLabel(role, t), name: node.name }));
  const list = (items: Authority[]) => (
    <ul className="perm-picks">
      {items.map((a) => {
        const added = hasLocalRole(permissions, a.id, role);
        return (
          <li key={a.id}>
            <button type="button" className="perm-pick" aria-disabled={added || busy} onClick={() => !added && !busy && void add(a)}>
              <span className="perm-icon">{a.id.startsWith('GROUP_') ? <GroupIcon /> : <UserIcon />}</span>
              <span className="perm-name">{a.name}</span>
              {a.detail && <span className="muted perm-detail">{a.detail}</span>}
              {added && <span className="muted perm-detail">({t('permAlreadyAdded')})</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
  const results = (kind: 'people' | 'groups', query: typeof people) => {
    // The query leaves site groups out already; this guard keeps them out whatever the index answers.
    const items = (query.data?.pages.flatMap((p) => p.items) ?? []).filter((a) => kind === 'people' || !parseSiteGroup(a.id));
    const total = query.data?.pages[0]?.totalItems ?? 0;
    return (
      <Section title={t(kind === 'people' ? 'permPeople' : 'permGroups')}>
        {query.isError ? (
          <p className="state-error" role="alert">{t('loadError')}</p>
        ) : query.isPending ? (
          <p className="muted" role="status">{t('loading')}</p>
        ) : items.length === 0 ? (
          <p className="muted" role="status">{t('permNoMatch')}</p>
        ) : (
          <>
            {list(items)}
            <ShowMore shown={items.length} total={total} hasMore={query.hasNextPage} loading={query.isFetchingNextPage} onMore={() => void query.fetchNextPage()} />
          </>
        )}
      </Section>
    );
  };

  return (
    <ActionDialog title={t('permAddTitle', { name: node.name })} busy={busy} onClose={onClose}>
      <div className="field">
        <label htmlFor={`${node.id}-perm-role`}>{t('permAddRole')}</label>
        <select id={`${node.id}-perm-role`} value={role} onChange={(e) => setRole(e.target.value)}>
          {settable.map((r) => <option key={r} value={r}>{roleLabel(r, t)}</option>)}
        </select>
      </div>
      <SearchField className="field" value={text} onChange={setText} autoFocus>
        <Label>{t('permAddSearch')}</Label>
        <Input />
      </SearchField>
      <span className="muted" role="status">{busy ? t('permSaving') : ''}</span>
      <Section title={t('permSuggested')}>{list(fixed)}</Section>
      {searching ? (
        <>
          {results('people', people)}
          {results('groups', groups)}
        </>
      ) : (
        <p className="muted">{t('permAddHint')}</p>
      )}
      <div className="dialog-buttons">
        <Button className="btn" onPress={onClose}>{t('close')}</Button>
      </div>
    </ActionDialog>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="perm-results" aria-labelledby={id}>
      <h3 id={id} className="picker-heading">{title}</h3>
      {children}
    </section>
  );
}
