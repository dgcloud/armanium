import { useState } from 'react';
import { Checkbox, GridList, GridListItem } from 'react-aria-components';
import { thumbnailUrl } from '../api/content';
import type { AppNode } from '../api/nodes';
import { useLanguage, useT } from '../i18n';
import { CheckBox, checkedOf, useCurrentFollowsFocus, type DocumentListProps } from './DocumentTable';
import { RowActions } from '../actions/ActionMenu';
import { DescriptionTooltip } from './DescriptionTooltip';
import { FileChip, NodeBadges } from './FileChip';

function Thumbnail({ node }: { node: AppNode }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="thumb">
      {failed ? (
        <FileChip node={node} large />
      ) : (
        <img src={thumbnailUrl(node.id, node.modifiedAt)} alt="" loading="lazy" onError={() => setFailed(true)} />
      )}
    </div>
  );
}

export function DocumentGrid({ docs, currentId, onCurrent, checked, onCheck, onOpen }: DocumentListProps) {
  const t = useT();
  const { language } = useLanguage();
  const { wrapperProps, onAction } = useCurrentFollowsFocus({ onCurrent, onOpen });
  return (
    <div {...wrapperProps}>
      <GridList
        aria-label={t('documentsHeading')}
        className="doc-grid"
        layout="grid"
        selectionMode="multiple"
        selectionBehavior="toggle"
        selectedKeys={checked}
        onSelectionChange={(keys) => onCheck(checkedOf(keys, docs))}
        onAction={onAction}
        items={docs}
        // Cards are cached per item object; the language and the current item change them without changing the items.
        dependencies={[language, currentId]}
      >
        {(d) => (
          <GridListItem
              id={d.id}
              textValue={d.name}
              className="doc-card"
              data-current={d.id === currentId || undefined}
              // react-aria drops aria-current from its props; aria-selected means checked.
              render={(props) => (
                <DescriptionTooltip description={d.description}>
                  <div {...props} aria-current={d.id === currentId || undefined} />
                </DescriptionTooltip>
              )}
            >
            <Checkbox slot="selection" className="check card-check"><CheckBox /></Checkbox>
            <Thumbnail node={d} />
            <div className="card-text">
              <span className="doc-name">
                <span className="doc-name-text">{d.name}</span>
              </span>
              {d.title && <span className="doc-sub">{d.title}</span>}
              <NodeBadges node={d} />
            </div>
            <RowActions node={d} />
          </GridListItem>
        )}
      </GridList>
    </div>
  );
}
