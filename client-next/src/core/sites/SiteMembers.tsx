import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { Button, Input, SearchField, Tooltip, TooltipTrigger } from 'react-aria-components';
import { useNavigate } from 'react-router-dom';
import { ActionDialog } from '../actions/dialogs';
import { isNotFoundOrForbidden } from '../api/client';
import type { Authority } from '../api/permissions';
import { addSiteMember, changeSiteMemberRole, getSite, removeSiteMember, type AppSite, type MemberRef, type SiteMember } from '../api/sites';
import { useAuth } from '../auth/AuthContext';
import { ShowMore } from '../browse/ShowMore';
import { GroupIcon, UserIcon } from '../browse/icons';
import { queryKeys, useSiteMembers } from '../hooks/queries';
import { useT } from '../i18n';
import type { Messages } from '../i18n/en';
import { CloseIcon, useNotify } from '../notifications';
import { appHref } from '../routerLocation';
import { AuthorityPicker } from '../permissions/AuthorityPicker';
import { roleLabel, SITE_ROLES } from '../permissions/authorities';
import { EVERYONE } from '../api/permissions';
import { filterByName, uniqueById } from '../trashcan/rules';
import { memberError, memberOutcome, needsSiteRead, type MemberOutcome } from './siteRules';

type Kind = 'users' | 'groups';
const kindOf = (m: MemberRef): Kind => (m.isGroup ? 'groups' : 'users');
const keyOf = (m: MemberRef) => `${kindOf(m)}:${m.id}`;

const ERROR_TEXT: Record<Exclude<MemberOutcome, 'lostRights'>, keyof Messages> = {
  duplicate: 'siteMemberDuplicate',
  lastManager: 'siteMemberLastManager',
  forbidden: 'siteMemberForbidden',
  notFound: 'siteMemberNotFound',
  gone: 'siteMemberGone',
  network: 'siteMemberNetwork',
  unclear: 'siteMemberUnclear',
  failed: 'siteMemberFailed',
};

/** Focus goes to the page's heading when the button that opened a dialog has gone with the user's right to use it. */
function focusHeadingWhenClosed(tries = 0) {
  if (document.querySelector('[role=dialog], [role=alertdialog]') && tries < 20) return void setTimeout(() => focusHeadingWhenClosed(tries + 1), 50);
  if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>('#main h1')?.focus();
}

/**
 * Reads again what shows a site's roles: the lists of members (`kinds`), and after a change that was made also the
 * site and the user's memberships (the pen and this button depend on the user's role), and the nodes with their
 * permissions and allowable operations. Resolves when the member lists are read.
 */
function useRefreshMembers(siteId: string) {
  const qc = useQueryClient();
  return (kinds: Kind[], changed: boolean) => {
    if (changed) {
      void qc.invalidateQueries({ queryKey: queryKeys.site(siteId) });
      void qc.invalidateQueries({ queryKey: queryKeys.mySites() });
      void qc.invalidateQueries({ queryKey: queryKeys.nodes() });
      void qc.invalidateQueries({ queryKey: queryKeys.allChildren() });
    }
    return Promise.all(kinds.map((k) => qc.invalidateQueries({ queryKey: queryKeys.siteMembers(siteId, k) })));
  };
}

/**
 * What to do with a refused member write. A refusal that may mean the user is no longer a manager (or no longer in the
 * site) reads the site again; if they are not, the dialogs close, a notice says so and the pen and the members button
 * go with the site's role. Resolves to the text for any other refusal, null when the rights were lost.
 */
function useRefusal(site: AppSite, onLost: () => void) {
  const t = useT();
  const qc = useQueryClient();
  const notify = useNotify();
  const refresh = useRefreshMembers(site.id);
  return async (error: unknown, verb: 'add' | 'change' | 'remove', name: string): Promise<string | null> => {
    const kind = memberError(error, verb);
    const fresh = needsSiteRead(kind) ? await getSite(site.id).catch((e) => (isNotFoundOrForbidden(e) ? null : undefined)) : undefined;
    const outcome = memberOutcome(kind, fresh && (fresh.role ?? ''));
    if (outcome !== 'lostRights') {
      if (fresh) qc.setQueryData(queryKeys.site(site.id), fresh);
      return t(ERROR_TEXT[outcome], { name });
    }
    // A site that has gone keeps its old role in the cache after a failed read, so it is set without one; a query with
    // no data would load again every time a part of the page mounts.
    qc.setQueryData(queryKeys.site(site.id), fresh ?? { ...site, role: undefined });
    void qc.invalidateQueries({ queryKey: queryKeys.sites() });
    void refresh([], true);
    notify({ kind: 'error', text: t(fresh ? 'siteLostManager' : 'siteLostAccess', { site: site.title }) });
    onLost();
    focusHeadingWhenClosed();
    return null;
  };
}

/** The icon next to the pen: who is in the site and with which role. Only a site's managers get it. */
export function ManageMembersButton({ site }: { site: AppSite }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <TooltipTrigger delay={600}>
        <Button className="icon-btn" aria-label={t('siteMembers')} onPress={() => setOpen(true)}><GroupIcon /></Button>
        <Tooltip className="tooltip" offset={4}>{t('siteMembers')}</Tooltip>
      </TooltipTrigger>
      {open && <MembersDialog site={site} onClose={() => setOpen(false)} />}
    </>
  );
}

type Ask = { kind: 'role'; member: SiteMember; role: string } | { kind: 'remove'; member: SiteMember };

function MembersDialog({ site, onClose }: { site: AppSite; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const notify = useNotify();
  const navigate = useNavigate();
  const me = useAuth().user?.id;
  const isMe = (m: MemberRef) => !m.isGroup && m.id === me;
  const refresh = useRefreshMembers(site.id);
  const refuse = useRefusal(site, onClose);
  const [filter, setFilter] = useState('');
  const [adding, setAdding] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [status, setStatus] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  // Members with a request running, and the role a row shows until its list has been read again.
  const running = useRef(new Set<string>());
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [pending, setPending] = useState<Record<string, string>>({});
  const headings = { users: useRef<HTMLHeadingElement>(null), groups: useRef<HTMLHeadingElement>(null) };

  /** Carries out one change for one member; true when it was made. One request per member at a time. */
  const change = async (member: SiteMember, what: { kind: 'role'; role: string } | { kind: 'remove' }): Promise<boolean> => {
    const key = keyOf(member);
    if (running.current.has(key)) return false;
    running.current.add(key);
    setBusy(new Set(running.current));
    if (what.kind === 'role') setPending((p) => ({ ...p, [key]: what.role }));
    setProblem(null);
    let done = false;
    let lost = false;
    try {
      if (what.kind === 'role') await changeSiteMemberRole(site.id, member, what.role);
      else await removeSiteMember(site.id, member);
      done = true;
      setStatus(what.kind === 'role'
        ? t('siteMemberChanged', { name: member.name, role: roleLabel(what.role, t) })
        : t('siteMemberRemoved', { name: member.name }));
    } catch (error) {
      setStatus('');
      const text = await refuse(error, what.kind === 'role' ? 'change' : 'remove', member.name);
      if (text === null) lost = true;
      else setProblem(text);
    }
    // Your own change ends this dialog (see `afterSelf`), which reads what it needs; the lists are not asked for again.
    // Nor are they after lost rights: the dialog is gone.
    if (!lost && !(done && isMe(member))) await refresh([kindOf(member)], done);
    running.current.delete(key);
    setBusy(new Set(running.current));
    setPending(({ [key]: _gone, ...rest }) => rest);
    return done;
  };

  // The user changed their own role or left: what they may do here ends, and for a private site so does the access.
  const afterSelf = async (what: Ask) => {
    const fresh = await getSite(site.id).catch((error) => (isNotFoundOrForbidden(error) ? null : undefined));
    void qc.invalidateQueries({ queryKey: queryKeys.sites() });
    if (fresh) qc.setQueryData(queryKeys.site(site.id), fresh);
    else if (fresh === null) qc.removeQueries({ queryKey: queryKeys.site(site.id), exact: true });
    void refresh([], true);
    // The start page redirects once its landing site is known, and a redirect closes a notice shown before it ends.
    if (fresh === null) {
      navigate('/');
      const atStart = () => window.location.pathname.replace(/\/+$/, '') === appHref('');
      for (let i = 0; i < 50 && atStart(); i++) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    notify({
      kind: 'success',
      text: what.kind === 'role'
        ? t('siteSelfRoleDone', { site: site.title, role: roleLabel(what.role, t) })
        : t(fresh === null ? 'siteSelfRemovedPrivate' : 'siteSelfRemoved', { site: site.title }),
    });
    onClose();
    if (fresh !== null) focusHeadingWhenClosed();
  };

  const act = async (what: Ask) => {
    const done = await change(what.member, what.kind === 'role' ? { kind: 'role', role: what.role } : { kind: 'remove' });
    if (!done) return;
    if (isMe(what.member)) return void afterSelf(what);
    if (what.kind === 'remove') headings[kindOf(what.member)].current?.focus();
  };
  // Yourself first asks: it ends your right to manage the site, and for a private one your access.
  const request = (what: Ask) => (isMe(what.member) ? setAsk(what) : void act(what));

  const section = (kind: Kind) => (
    <MemberSection
      key={kind}
      site={site}
      kind={kind}
      filter={filter}
      busy={busy}
      pending={pending}
      heading={headings[kind]}
      onRole={(member, role) => request({ kind: 'role', member, role })}
      onRemove={(member) => request({ kind: 'remove', member })}
    />
  );

  return (
    <ActionDialog title={t('siteMembersTitle', { site: site.title })} busy={busy.size > 0} onClose={onClose} wide>
      <p className="muted">{t('siteMembersIntro')}</p>
      <div className="member-tools">
        <SearchField className="nav-filter" aria-label={t('siteMembersFilter')} value={filter} onChange={setFilter}>
          <Input placeholder={t('siteMembersFilter')} />
          <Button className="nav-filter-clear" aria-label={t('siteFilterClear')}><CloseIcon /></Button>
        </SearchField>
        <Button className="btn" onPress={() => setAdding(true)}>{t('permAdd')}</Button>
      </div>
      <p className="muted" role="status">{status}</p>
      {problem && <p className="state-error" role="alert">{problem}</p>}
      {section('users')}
      {section('groups')}
      <div className="dialog-buttons">
        <Button className="btn" onPress={onClose}>{t('close')}</Button>
      </div>
      {adding && <AddMemberDialog site={site} onClose={() => setAdding(false)} onLost={onClose} />}
      {ask && (
        <ActionDialog
          title={t(ask.kind === 'role' ? 'siteSelfRoleTitle' : 'siteSelfRemoveTitle')}
          busy={false}
          onClose={() => setAsk(null)}
          alert
        >
          <p>
            {ask.kind === 'role'
              ? t('siteSelfRoleText', { site: site.title })
              : t(site.visibility === 'PUBLIC' ? 'siteSelfRemoveText' : 'siteSelfRemovePrivateText', { site: site.title })}
          </p>
          <div className="dialog-buttons">
            <Button className="btn" onPress={() => setAsk(null)} autoFocus>{t('cancel')}</Button>
            <Button className="btn btn-danger" onPress={() => (setAsk(null), void act(ask))}>
              {t(ask.kind === 'role' ? 'siteSelfRoleConfirm' : 'siteSelfRemoveConfirm')}
            </Button>
          </div>
        </ActionDialog>
      )}
    </ActionDialog>
  );
}

/** One of the two lists, a page at a time; the filter works on what is loaded, and says so while more are left. */
function MemberSection({ site, kind, filter, busy, pending, heading, onRole, onRemove }: {
  site: AppSite;
  kind: Kind;
  filter: string;
  busy: ReadonlySet<string>;
  pending: Record<string, string>;
  heading: React.RefObject<HTMLHeadingElement | null>;
  onRole: (member: SiteMember, role: string) => void;
  onRemove: (member: SiteMember) => void;
}) {
  const t = useT();
  const id = useId();
  const query = useSiteMembers(site.id, kind);
  const loaded = uniqueById(query.data?.pages.flatMap((p) => p.items) ?? []);
  const items = filterByName(loaded, filter);
  const total = Math.max(query.data?.pages.at(-1)?.totalItems ?? 0, loaded.length);
  return (
    <section className="perm-results" aria-labelledby={id}>
      <h3 id={id} ref={heading} tabIndex={-1} className="picker-heading">{t(kind === 'users' ? 'siteMembersUsers' : 'siteMembersGroups')}</h3>
      <p className="visually-hidden" role="status">
        {filter.trim() && query.data ? t('filterMatchesIn', {
          list: t(kind === 'users' ? 'siteMembersUsers' : 'siteMembersGroups'), count: String(items.length), total: String(loaded.length),
        }) : ''}
      </p>
      {query.isPending ? (
        <p className="muted" role="status">{t('loading')}</p>
      ) : (
        <>
          {query.isError && <p className="state-error" role="alert">{t('loadError')}</p>}
          {loaded.length === 0 ? (
            !query.isError && <p className="muted">{t(kind === 'users' ? 'siteMembersNoUsers' : 'siteMembersNoGroups')}</p>
          ) : items.length === 0 ? (
            <p className="muted">{t('siteMembersNoMatch')}</p>
          ) : (
            <ul className="perm-list" aria-labelledby={id}>
              {items.map((m) => {
                const key = keyOf(m);
                const working = busy.has(key);
                return (
                  <li key={key} className="perm-row" aria-busy={working || undefined}>
                    <span className="perm-icon" role="img" aria-label={t(m.isGroup ? 'permGroup' : 'permUser')}>{m.isGroup ? <GroupIcon /> : <UserIcon />}</span>
                    <span className="perm-name">
                      {m.name}
                      {m.detail && <span className="muted perm-detail">{m.detail}</span>}
                    </span>
                    <select
                      className="perm-select"
                      aria-label={t('permRoleOf', { name: m.name })}
                      value={pending[key] ?? m.role}
                      aria-disabled={working}
                      onChange={(e) => !working && onRole(m, e.target.value)}
                    >
                      {[...new Set<string>([...SITE_ROLES, m.role])].map((r) => <option key={r} value={r}>{roleLabel(r, t)}</option>)}
                    </select>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t('siteMemberRemove', { name: m.name })}
                      aria-disabled={working}
                      onClick={() => !working && onRemove(m)}
                    >
                      <CloseIcon />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {(query.hasNextPage || (query.data?.pages.length ?? 0) > 1) && (
            <ShowMore
              shown={loaded.length}
              total={total}
              hasMore={query.hasNextPage}
              loading={query.isFetchingNextPage}
              onMore={() => void query.fetchNextPage()}
              label={filter.trim() && query.hasNextPage ? t('trashFilterNote', { loaded: String(loaded.length), total: String(total) }) : undefined}
            />
          )}
        </>
      )}
    </section>
  );
}

/** Add user or group: a role (Consumer first), then a person or group found by name; it stays open for more. */
function AddMemberDialog({ site, onClose, onLost }: { site: AppSite; onClose: () => void; onLost: () => void }) {
  const t = useT();
  const refresh = useRefreshMembers(site.id);
  const refuse = useRefusal(site, onLost);
  const users = useSiteMembers(site.id, 'users');
  const groups = useSiteMembers(site.id, 'groups');
  const [role, setRole] = useState('SiteConsumer');
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const [status, setStatus] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const isAdded = (a: Authority) =>
    !!(a.id.startsWith('GROUP_') ? groups : users).data?.pages.some((p) => p.items.some((m) => m.id === a.id));

  const add = async (a: Authority) => {
    if (started.current) return;
    started.current = true;
    setBusy(true);
    setProblem(null);
    const who = { id: a.id, isGroup: a.id.startsWith('GROUP_') };
    let done = false;
    let lost = false;
    try {
      await addSiteMember(site.id, who, role);
      done = true;
      setStatus(t('siteMemberAdded', { name: a.name, role: roleLabel(role, t) }));
    } catch (error) {
      setStatus('');
      const text = await refuse(error, 'add', a.name);
      if (text === null) lost = true;
      else setProblem(text);
    }
    if (!lost) await refresh([kindOf(who)], done);
    started.current = false;
    setBusy(false);
  };

  return (
    <ActionDialog title={t('siteMemberAddTitle', { site: site.title })} busy={busy} onClose={onClose}>
      <div className="field">
        <label htmlFor={`${site.id}-member-role`}>{t('permAddRole')}</label>
        <select id={`${site.id}-member-role`} value={role} onChange={(e) => setRole(e.target.value)}>
          {SITE_ROLES.map((r) => <option key={r} value={r}>{roleLabel(r, t)}</option>)}
        </select>
      </div>
      <p className="muted" role="status">{status}</p>
      {problem && <p className="state-error" role="alert">{problem}</p>}
      <AuthorityPicker without={[EVERYONE]} isAdded={isAdded} busy={busy} onPick={(a) => void add(a)} />
      <div className="dialog-buttons">
        <Button className="btn" onPress={onClose}>{t('close')}</Button>
      </div>
    </ActionDialog>
  );
}
