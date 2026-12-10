import { Button } from 'react-aria-components';
import type { AppNode } from '../api/nodes';
import { useAuth } from '../auth/AuthContext';
import { actionLabel, getSelectionActions, type DocumentAction } from '../documentActions';
import { useT } from '../i18n';
import { useRunAction } from './ActionHost';
import { useMayFile } from '../hooks/queries';

/**
 * Where focus goes when the bar goes away (cleared, or an action done): the current document, else
 * the first document or folder, else the page heading.
 */
export const focusList = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('#main [role=row][data-current]') ??
  document.querySelector<HTMLElement>('#main :is(.doc-row, .doc-card)') ??
  // A folder card, or the link in a folder table row (the row itself cannot take focus).
  document.querySelector<HTMLElement>('#main :is(.folder-card, .folder-link)') ??
  document.querySelector<HTMLElement>('#main h1');

/**
 * Takes the toolbar's place while items are checked: the count, the actions allowed for every
 * checked item (registry placement `selection`), Select all and Clear. It follows the lists in the
 * DOM, so it is the next stop after them in keyboard order; CSS shows it above them.
 */
export function SelectionBar({ nodes, loaded, onSelectAll, onClear }: {
  nodes: AppNode[];
  /** How many items are loaded in the folder (folders and documents). */
  loaded: number;
  onSelectAll: () => void;
  onClear: () => void;
}) {
  const t = useT();
  const run = useRunAction();
  const user = { id: useAuth().user?.id ?? null, mayFile: useMayFile() };
  const { offered, unavailable } = getSelectionActions(nodes, user);
  const label = (a: DocumentAction) => actionLabel(a, t, nodes[0]);

  // One sentence per number of items that prevent actions: "Move to…, Delete: not possible for 2 of the checked items."
  const byCount = new Map<number, string[]>();
  for (const { action, blocked } of unavailable) byCount.set(blocked, [...(byCount.get(blocked) ?? []), label(action)]);

  const clear = () => {
    onClear();
    setTimeout(() => focusList()?.focus());
  };

  return (
    <div className="selection-bar" role="group" aria-label={t('selectionActions')}>
      <div className="selection-bar-row">
        <span className="selection-count">{t('selectedCount', { count: String(nodes.length) })}</span>
        <span className="selection-sep" aria-hidden="true" />
        {offered.map((a) => (
          <Button
            key={a.id}
            className={a.id === 'delete' ? 'bar-btn bar-danger' : 'bar-btn'}
            onPress={(e) => run(a, nodes[0], e.target as HTMLElement, { nodes, onDone: onClear, focusAfter: focusList })}
          >
            {label(a)}
          </Button>
        ))}
        <span className="toolbar-gap" />
        {nodes.length < loaded && (
          <Button className="bar-btn bar-outline" onPress={onSelectAll}>{t('selectAllLoaded', { count: String(loaded) })}</Button>
        )}
        <Button className="bar-btn bar-outline" onPress={clear}>{t('clearSelection')}</Button>
      </div>
      {[...byCount].map(([count, names]) => (
        <p key={count} className="selection-note">
          {t(count === 1 ? 'barUnavailableOne' : 'barUnavailableMany', { actions: names.join(', '), count: String(count) })}
        </p>
      ))}
    </div>
  );
}
