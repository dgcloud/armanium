import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button } from 'react-aria-components';
import { ActionDialog, DialogButtons, useRefused } from '../actions/dialogs';
import { refreshVersions } from '../actions/mutations';
import { can } from '../actions/permissions';
import type { AppNode } from '../api/nodes';
import { revertVersion, versionContentUrl, VERSIONS_PAGE_SIZE, type AppVersion, type VersionInput } from '../api/versions';
import { useAuth } from '../auth/AuthContext';
import { ShowMore } from '../browse/ShowMore';
import { formatDateTime, formatSize } from '../format';
import { queryKeys, useVersions } from '../hooks/queries';
import { useLanguage, useT } from '../i18n';
import { useNotify } from '../notifications';
import { VersionFields } from './VersionFields';

/** Revert to `version`: major or minor and a comment, as the API takes them. */
function RevertDialog({ node, version, onClose }: { node: AppNode; version: AppVersion; onClose: () => void }) {
  const t = useT();
  const notify = useNotify();
  const refused = useRefused();
  const qc = useQueryClient();
  const [input, setInput] = useState<VersionInput>({ major: false, comment: '' });
  const revert = useMutation({ mutationFn: () => revertVersion(node.id, version.label, input) });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (revert.isPending) return;
    try {
      const label = await revert.mutateAsync();
      notify({ kind: 'success', text: t('reverted', { name: node.name, old: version.label, version: label }) });
      onClose();
      void refreshVersions(qc, node);
    } catch (error) {
      onClose();
      refused(error, node);
      void qc.invalidateQueries({ queryKey: queryKeys.versions(node.id) });
    }
  };

  return (
    <ActionDialog title={t('revertTitle', { name: node.name, version: version.label })} busy={revert.isPending} onClose={onClose}>
      <form className="dialog-form" onSubmit={(e) => void submit(e)}>
        <p>{t('revertText', { version: version.label })}</p>
        <VersionFields current={node.versionLabel} value={input} onChange={setInput} />
        <DialogButtons submit={t('versionRevert')} onCancel={onClose} />
      </form>
    </ActionDialog>
  );
}

function VersionItem({ node, version, current, canRevert, onRevert }: {
  node: AppNode;
  version: AppVersion;
  current: boolean;
  canRevert: boolean;
  onRevert: () => void;
}) {
  const t = useT();
  const { language } = useLanguage();
  const vars = { version: version.label };
  const about = [t('dateBy', { date: formatDateTime(version.modifiedAt, language), user: version.modifiedBy }), formatSize(version.sizeInBytes, language)];
  return (
    <li className={current ? 'version current' : 'version'}>
      <div className="version-head">
        <span className="mono version-label">{version.label}</span>
        <span className="version-kind">{t(version.major ? 'versionMajor' : 'versionMinor')}</span>
        {current && <span className="version-current">{t('versionCurrent')}</span>}
      </div>
      <span className="muted version-about">{about.filter(Boolean).join(' · ')}</span>
      {version.comment && <p className="version-comment">{version.comment}</p>}
      <div className="version-actions">
        <a className="btn" href={versionContentUrl(node.id, version.label)} aria-label={t('versionDownloadLabel', vars)}>{t('actionDownload')}</a>
        {canRevert && !current && (
          <Button className="btn" aria-label={t('versionRevertLabel', vars)} onPress={onRevert}>{t('versionRevert')}</Button>
        )}
      </div>
    </li>
  );
}

/** The Versions tab: the history newest first, ten at a time, each with Download and (with update permission) Revert. */
export function VersionList({ node }: { node: AppNode }) {
  const t = useT();
  const userId = useAuth().user?.id ?? null;
  const versions = useVersions(node.id);
  const [reverting, setReverting] = useState<AppVersion | null>(null);
  const items = versions.data?.pages.flatMap((p) => p.items) ?? [];
  const total = versions.data?.pages[0]?.totalItems ?? 0;

  if (versions.isPending) return <p className="muted" role="status">{t('loading')}</p>;
  if (versions.isError) return <p className="state-error" role="alert">{t('loadError')}</p>;
  if (items.length === 0) return <p className="muted">{t('versionsNone')}</p>;
  const canRevert = can(node, 'update', userId);
  return (
    <>
      <ol className="version-list" aria-label={t('versionHistory')}>
        {items.map((v) => (
          <VersionItem
            key={v.label}
            node={node}
            version={v}
            current={v.label === node.versionLabel}
            canRevert={canRevert}
            onRevert={() => setReverting(v)}
          />
        ))}
      </ol>
      {total > VERSIONS_PAGE_SIZE && (
        <ShowMore
          shown={items.length}
          total={total}
          hasMore={versions.hasNextPage}
          loading={versions.isFetchingNextPage}
          onMore={() => void versions.fetchNextPage()}
        />
      )}
      {reverting && <RevertDialog node={node} version={reverting} onClose={() => setReverting(null)} />}
    </>
  );
}
