import type { AppNode } from '../api/nodes';
import { useAuth } from '../auth/AuthContext';
import { fileChip } from '../format';
import { useT } from '../i18n';
import { LockIcon } from './icons';

/** File-type chip; the text on it carries the meaning, the colour pair only supports it. */
export function FileChip({ node, large = false }: { node: AppNode; large?: boolean }) {
  const { kind, label } = fileChip(node.mimeType, node.name);
  return <span className={`chip chip-${kind}${large ? ' chip-large' : ''}`}>{label}</span>;
}

/**
 * Says by whom the document is locked ("you" for the signed-in user): visibly with `full`, else only to
 * assistive technology, beside the short visible word.
 */
export function LockBadge({ node, full = false }: { node: AppNode; full?: boolean }) {
  const t = useT();
  const userId = useAuth().user?.id ?? null;
  const owner = node.lockOwner !== null && node.lockOwner === userId ? t('lockedByYou') : node.lockOwnerName && t('lockedBy', { name: node.lockOwnerName });
  const text = owner || t('locked');
  return (
    <span className="lock-badge">
      <LockIcon />
      {full || !owner ? text : (
        <>
          <span aria-hidden="true">{t('locked')}</span>
          <span className="visually-hidden">{text}</span>
        </>
      )}
    </span>
  );
}
