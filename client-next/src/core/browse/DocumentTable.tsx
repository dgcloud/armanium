import { Cell, Column, Row, Table, TableBody, TableHeader, type Selection } from 'react-aria-components';
import type { AppNode } from '../api/nodes';
import { formatDateTime, formatSize } from '../format';
import { useLanguage, useT } from '../i18n';
import { FileChip, LockBadge } from './FileChip';

export interface DocumentListProps {
  docs: AppNode[];
  selectedId: string | null;
  /** Selection changed (null = cleared). */
  onSelect: (id: string | null) => void;
  /** Enter or double-click on a document. */
  onOpen: (id: string) => void;
}

/** The single selected id of a react-aria Selection. */
export const selectedOf = (keys: Selection): string | null =>
  keys === 'all' ? null : ([...keys][0] as string | undefined) ?? null;

export function DocumentTable({ docs, selectedId, onSelect, onOpen }: DocumentListProps) {
  const t = useT();
  const { language } = useLanguage();
  return (
    <div className="table-wrap">
      <Table
        aria-label={t('documentsHeading')}
        className="doc-table"
        selectionMode="single"
        selectionBehavior="replace"
        selectedKeys={selectedId ? [selectedId] : []}
        onSelectionChange={(keys) => onSelect(selectedOf(keys))}
        onRowAction={(key) => onOpen(String(key))}
      >
        <TableHeader>
          <Column>{t('colType')}</Column>
          <Column isRowHeader>{t('colName')}</Column>
          <Column>{t('colModified')}</Column>
          <Column>{t('colVersion')}</Column>
          <Column className="num">{t('colSize')}</Column>
        </TableHeader>
        {/* Rows are cached per item object; the language changes their text without changing the items. */}
        <TableBody items={docs} dependencies={[language]}>
          {(d) => (
            <Row id={d.id} textValue={d.name} className="doc-row">
              <Cell><FileChip node={d} /></Cell>
              <Cell>
                <span className="doc-name">
                  <span className="doc-name-text">{d.name}</span>
                  {d.isLocked && <LockBadge />}
                </span>
                {d.title && <span className="doc-sub">{d.title}</span>}
              </Cell>
              <Cell>
                <span className="doc-stack">
                  <span>{formatDateTime(d.modifiedAt, language)}</span>
                  <span className="doc-sub">{d.modifiedBy}</span>
                </span>
              </Cell>
              <Cell><span className="mono">{d.versionLabel}</span></Cell>
              <Cell className="num">{formatSize(d.sizeInBytes, language)}</Cell>
            </Row>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
