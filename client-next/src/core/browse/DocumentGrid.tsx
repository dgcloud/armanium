import { useState } from 'react';
import { GridList, GridListItem } from 'react-aria-components';
import { thumbnailUrl } from '../api/content';
import type { AppNode } from '../api/nodes';
import { useLanguage, useT } from '../i18n';
import { selectedOf, type DocumentListProps } from './DocumentTable';
import { FileChip, LockBadge } from './FileChip';

function Thumbnail({ node }: { node: AppNode }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="thumb">
      {failed ? (
        <FileChip node={node} large />
      ) : (
        <img src={thumbnailUrl(node.id)} alt="" loading="lazy" onError={() => setFailed(true)} />
      )}
    </div>
  );
}

export function DocumentGrid({ docs, selectedId, onSelect, onOpen }: DocumentListProps) {
  const t = useT();
  const { language } = useLanguage();
  return (
    <GridList
      aria-label={t('documentsHeading')}
      className="doc-grid"
      layout="grid"
      selectionMode="single"
      selectionBehavior="replace"
      selectedKeys={selectedId ? [selectedId] : []}
      onSelectionChange={(keys) => onSelect(selectedOf(keys))}
      onAction={(key) => onOpen(String(key))}
      items={docs}
      // Cards are cached per item object; the language changes their text without changing the items.
      dependencies={[language]}
    >
      {(d) => (
        <GridListItem id={d.id} textValue={d.name} className="doc-card">
          <Thumbnail node={d} />
          <div className="card-text">
            <span className="doc-name">
              <span className="doc-name-text">{d.name}</span>
            </span>
            {d.title && <span className="doc-sub">{d.title}</span>}
            {d.isLocked && <LockBadge />}
          </div>
        </GridListItem>
      )}
    </GridList>
  );
}
