import { useRef, useState } from 'react';
import { Button } from 'react-aria-components';
import { ActionDialog } from '../actions/dialogs';
import { linkCategories, type AppCategory } from '../api/categories';
import type { AppNode } from '../api/nodes';
import { useT } from '../i18n';
import { CategoryTree } from './CategoryTree';
import type { Classify } from './Classification';

/**
 * Add category: the category tree, where the categories the node has are shown chosen and cannot be chosen again; Add
 * links all chosen ones in one request. React-aria puts focus back on the Add category button when it closes.
 */
export function CategoryDialog({ node, linked, busy, run, onClose }: {
  node: AppNode;
  linked: Set<string>;
  busy: boolean;
  run: Classify;
  onClose: () => void;
}) {
  const t = useT();
  const [chosen, setChosen] = useState<AppCategory[]>([]);
  const choose = (category: AppCategory) =>
    setChosen((old) => (old.some((c) => c.id === category.id) ? old.filter((c) => c.id !== category.id) : [...old, category]));
  const names = chosen.map((c) => c.name).join(', ');
  // A ref, not `busy`: a second press before the next render must not send the link again.
  const sent = useRef(false);
  const submit = async () => {
    if (!chosen.length || busy || sent.current) return;
    sent.current = true;
    await run(
      () => linkCategories(node.id, chosen.map((c) => c.id)),
      t('categoriesAdded', { name: node.name, categories: names }),
      (reason) => t('categoriesNotAdded', { name: node.name, reason }),
    );
    onClose();
  };
  return (
    <ActionDialog title={t('categoryAddTitle', { name: node.name })} busy={busy} onClose={onClose}>
      <CategoryTree label={t('classCategories')} mode={{ kind: 'pick', linked, chosen, choose }} />
      <p className="picker-chosen" role="status">{chosen.length ? t('categoryChosen', { categories: names }) : t('categoryNoneChosen')}</p>
      <div className="dialog-buttons">
        <Button className="btn" onPress={onClose} isDisabled={busy}>{t('cancel')}</Button>
        <Button className="btn btn-primary" isDisabled={!chosen.length || busy} onPress={() => void submit()}>{t('classAdd')}</Button>
      </div>
    </ActionDialog>
  );
}
