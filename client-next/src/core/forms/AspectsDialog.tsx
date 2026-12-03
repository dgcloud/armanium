import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from 'react-aria-components';
import { ActionDialog, DialogButtons, type ActionDialogProps } from '../actions/dialogs';
import { writeError } from '../actions/errors';
import { refreshNode, useChangeAspects } from '../actions/mutations';
import { httpStatus } from '../api/client';
import { useAspectDefinitions, useFormModel } from '../hooks/queries';
import { useLanguage, useT } from '../i18n';
import { useNotify } from '../notifications';
import { getFormsConfig } from './formsConfig';
import { hasValue, rawValue } from './resolve';

const REFUSAL_TEXT = { locked: 'errorLocked', forbidden: 'errorForbidden', notFound: 'errorNotFound' } as const;

/**
 * Manage aspects: a checkbox per aspect of `aspects.addable` the repository knows, titled in the UI
 * language. Removing one deletes its values, so the dialog says so (naming them) and asks once more
 * before it saves. The type's mandatory aspects are shown checked and cannot be changed.
 */
export function AspectsDialog({ node, onClose }: ActionDialogProps) {
  const t = useT();
  const { language } = useLanguage();
  const notify = useNotify();
  const qc = useQueryClient();
  const save = useChangeAspects();
  const ids = getFormsConfig().aspects.addable;
  const definitions = useAspectDefinitions(ids);
  const model = useFormModel(node);
  const [checked, setChecked] = useState(() => new Set(ids.filter((id) => node.aspectNames.includes(id))));
  const [confirming, setConfirming] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);

  const loading = model.isPending || definitions.some((q) => q.isPending);
  const failed = model.isError || definitions.some((q) => q.isError);
  const mandatory = model.data?.classes[model.data.typeChain[0]]?.mandatoryAspects ?? [];
  const aspects = ids.flatMap((id, i) => {
    const def = definitions[i]?.data;
    return def ? [{ id, title: def.title || id, fixed: mandatory.includes(id), properties: def.properties }] : [];
  });
  const unknown = ids.filter((_, i) => definitions[i]?.data === null).join(', ');
  useEffect(() => {
    if (unknown) console.warn(`forms config: aspects.addable: the repository does not know ${unknown}; left out`);
  }, [unknown]);

  const had = (id: string) => node.aspectNames.includes(id);
  const add = aspects.filter((a) => !a.fixed && checked.has(a.id) && !had(a.id));
  const remove = aspects.filter((a) => !a.fixed && !checked.has(a.id) && had(a.id));
  // An aspect's definition lists inherited properties too: removing cm:dublincore deletes the title and
  // description (from its parent cm:titled) although cm:titled stays (ACS 26.1). Named, so nobody is surprised.
  const lost = [...new Set(remove.flatMap((a) => a.properties.filter((p) => hasValue(rawValue(node, p.id))).map((p) => p.title || p.id)))];

  const toggle = (id: string, on: boolean) => {
    const next = new Set(checked);
    if (on) next.add(id);
    else next.delete(id);
    setChecked(next);
    setConfirming(false);
    setAlert(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (save.isPending || loading || failed) return;
    if (add.length === 0 && remove.length === 0) return onClose();
    // One more step inside the dialog: the warning shows and the button says what will happen.
    if (remove.length > 0 && !confirming) return setConfirming(true);
    try {
      await save.mutateAsync({ node, add: add.map((a) => a.id), remove: remove.map((a) => a.id) });
      notify({ kind: 'success', text: t('aspectsSaved', { name: node.name }) });
      onClose();
    } catch (error) {
      const status = httpStatus(error);
      // No answer, or one from a proxy or a failing server: the change may have been made.
      if (status === undefined || status >= 500) {
        onClose();
        notify({ kind: 'error', text: t('aspectsLost', { name: node.name }) });
        void refreshNode(qc, node);
        return;
      }
      // A refusal: the dialog stays with the choice and says why (like the properties form and the site dialog).
      const kind = writeError(error);
      setAlert(kind === 'locked' || kind === 'forbidden' || kind === 'notFound'
        ? t(kind === 'locked' && !node.isFolder ? 'errorLockedFile' : REFUSAL_TEXT[kind], { name: node.name })
        : t('aspectsRefused'));
      void refreshNode(qc, node);
    }
  };

  const list = new Intl.ListFormat(language, { type: 'conjunction' });
  const names = list.format(remove.map((a) => a.title));
  return (
    <ActionDialog title={t('aspectsTitle', { name: node.name })} busy={save.isPending} onClose={onClose}>
      {loading ? (
        <p className="muted" role="status">{t('aspectsLoading')}</p>
      ) : failed ? (
        <p className="state-error" role="alert">{t('aspectsLoadError')}</p>
      ) : aspects.length === 0 ? (
        <p className="muted">{t('aspectsNone')}</p>
      ) : (
        <form className="dialog-form" onSubmit={(e) => void submit(e)}>
          <p className="muted dialog-sub">{t('aspectsHelp')}</p>
          <ul className="aspect-list">
            {aspects.map((a) => (
              <li key={a.id}>
                <label className="field-check">
                  <input
                    type="checkbox"
                    checked={a.fixed || checked.has(a.id)}
                    disabled={a.fixed}
                    autoFocus={a.id === aspects.find((x) => !x.fixed)?.id}
                    onChange={(e) => toggle(a.id, e.target.checked)}
                  />
                  {a.title}
                  {a.fixed && <span className="muted"> ({t('aspectsMandatory')})</span>}
                </label>
              </li>
            ))}
          </ul>
          {confirming && remove.length > 0 && (
            <p className="field-warning" role="alert">
              {t(remove.length === 1 ? 'aspectsRemoveWarningOne' : 'aspectsRemoveWarning', { aspects: names, name: node.name })}
              {lost.length > 0 && ` ${t('aspectsRemoveValues', { fields: list.format(lost) })}`}
            </p>
          )}
          {alert && <p className="state-error" role="alert">{alert}</p>}
          <DialogButtons submit={confirming && remove.length > 0 ? t('aspectsConfirmRemove') : t('save')} onCancel={() => onClose()} />
        </form>
      )}
      {(loading || failed || aspects.length === 0) && (
        <div className="dialog-buttons">
          <Button className="btn" onPress={() => onClose()} autoFocus>{t('cancel')}</Button>
        </div>
      )}
    </ActionDialog>
  );
}
