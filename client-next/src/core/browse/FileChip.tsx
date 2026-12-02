import type { AppNode } from '../api/nodes';
import { fileChip } from '../format';
import { useT } from '../i18n';
import { LockIcon } from './icons';

/** File-type chip; the text on it carries the meaning, the colour pair only supports it. */
export function FileChip({ node, large = false }: { node: AppNode; large?: boolean }) {
  const { kind, label } = fileChip(node.mimeType, node.name);
  return <span className={`chip chip-${kind}${large ? ' chip-large' : ''}`}>{label}</span>;
}

export function LockBadge() {
  const t = useT();
  return (
    <span className="lock-badge">
      <LockIcon />
      {t('locked')}
    </span>
  );
}
