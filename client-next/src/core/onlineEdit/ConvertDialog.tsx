import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Label, Radio, RadioGroup } from 'react-aria-components';
import { ActionDialog, type ActionDialogProps } from '../actions/dialogs';
import { refreshNode, refreshVersions } from '../actions/mutations';
import { convertedContent } from '../api/onlineEdit';
import { uploadConvertedVersion, uploadFile } from '../api/upload';
import { useConvertFormats, useParentCanCreate, queryKeys } from '../hooks/queries';
import { useT } from '../i18n';
import type { Messages } from '../i18n/en';
import { useNotify } from '../notifications';
import { convertError, type ConvertError } from './convertErrors';
import { CONVERT_MIME, convertedName, convertWays, extensionOf, type ConvertTarget } from './rules';

const FORMAT: Record<ConvertTarget, keyof Messages> = { docx: 'convertFormatDocx', xlsx: 'convertFormatXlsx', pptx: 'convertFormatPptx' };

const ERROR_TEXT: Record<ConvertError, keyof Messages> = {
  conversion: 'convertErrorConversion',
  duplicate: 'convertErrorDuplicate',
  locked: 'errorLockedFile',
  forbidden: 'convertErrorForbidden',
  notFound: 'errorNotFound',
  network: 'convertErrorNetwork',
  failed: 'errorFailed',
};

type Way = 'version' | 'document';

/**
 * Convert format: the document server converts the document (docx, xlsx or pptx by its type) and the client stores
 * the result, as a new version of the document (its version history is kept) or as a new document next to it.
 * Cancel (or Escape) during the conversion stops it and writes nothing; the one write is a single request after it,
 * which cannot be cancelled. Any failure leaves the dialog open with the reason.
 */
export function ConvertDialog(props: ActionDialogProps) {
  // Decided when the dialog opens: a refresh after a refusal must not change the form under the user.
  const targets = useConvertFormats();
  const parentCanCreate = useParentCanCreate(props.node);
  const [ways] = useState(() => convertWays(props.node, targets, parentCanCreate));
  return ways && <ConvertForm {...props} target={ways.target} version={ways.version} newDocument={ways.document} />;
}

function ConvertForm({ node, onClose, target, version, newDocument }: ActionDialogProps & { target: ConvertTarget; version: boolean; newDocument: boolean }) {
  const t = useT();
  const notify = useNotify();
  const qc = useQueryClient();
  const [way, setWay] = useState<Way>(version ? 'version' : 'document');
  const [step, setStep] = useState<'idle' | 'converting' | 'writing'>('idle');
  const [error, setError] = useState<ConvertError | null>(null);
  const running = useRef(false);
  const writing = useRef(false);
  // Made when Convert is pressed: the cleanup below also runs once on mount when React is in strict mode.
  const abort = useRef<AbortController | null>(null);
  const newName = convertedName(node.name, target) ?? node.name;

  // Closed some other way (the view left) during the conversion: nothing is written afterwards.
  useEffect(() => () => void (!writing.current && abort.current?.abort()), []);

  const cancel = () => {
    if (writing.current) return;
    abort.current?.abort();
    onClose();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (running.current) return;
    running.current = true;
    setError(null);
    setStep('converting');
    const { signal } = (abort.current = new AbortController());
    let stage: 'convert' | Way = 'convert';
    try {
      const blob = await convertedContent(node.id, target, signal);
      if (signal.aborted) return;
      writing.current = true;
      stage = way;
      setStep('writing');
      if (way === 'version') {
        await uploadConvertedVersion(node, blob, newName, CONVERT_MIME[target], t('convertComment', { format: extensionOf(node.name).toUpperCase() }), signal);
        notify({ kind: 'success', text: t('convertedVersion', { name: node.name, to: newName }) });
        onClose();
        void refreshVersions(qc, node);
      } else {
        const created = await uploadFile(node.parentId ?? '', new File([blob], newName, { type: CONVERT_MIME[target] }), newName, 'rename', () => {}).done;
        void qc.invalidateQueries({ queryKey: queryKeys.search(), refetchType: 'none' });
        // Closed when the listing holds the new document, so focus can go to its row.
        await qc.invalidateQueries({ queryKey: queryKeys.childLists(node.parentId ?? '', 'files') });
        notify({ kind: 'success', text: t('convertedDocument', { name: node.name, to: created.name }) });
        onClose(() => document.querySelector<HTMLElement>(`[data-key="${CSS.escape(created.id)}"]`));
      }
    } catch (failure) {
      if (signal.aborted) return;
      const kind = convertError(failure, stage);
      // The user may no longer do it, or it is locked now: the view loads again so the actions offered are right.
      if (kind === 'locked' || kind === 'forbidden' || kind === 'notFound') void refreshNode(qc, node);
      writing.current = false;
      running.current = false;
      setError(kind);
      setStep('idle');
    }
  };

  const busy = step !== 'idle';
  return (
    <ActionDialog title={t('actionConvert')} busy={step === 'writing'} onClose={cancel}>
      <form className="dialog-form" onSubmit={(e) => void submit(e)} noValidate>
        <p>{t('convertText', { name: node.name, format: t(FORMAT[target]), extension: target })}</p>
        {version && newDocument ? (
          <RadioGroup className="field radio-group" value={way} onChange={(v) => setWay(v as Way)} isDisabled={busy}>
            <Label>{t('convertWay')}</Label>
            <Radio value="version" className="radio" autoFocus>{t('convertWayVersion')}</Radio>
            <Radio value="document" className="radio">{t('convertWayDocument')}</Radio>
          </RadioGroup>
        ) : (
          <p className="muted">{t(version ? 'convertOnlyVersion' : 'convertOnlyDocument')}</p>
        )}
        {busy && <p role="status">{t('convertBusy', { name: node.name })}</p>}
        {error && (
          <p role="alert" className="field-error">
            {t(ERROR_TEXT[error], { name: node.name, to: newName })}
            {error === 'duplicate' && newDocument && ` ${t('convertDuplicateHint')}`}
          </p>
        )}
        <div className="dialog-buttons">
          <Button className="btn" onPress={cancel} isDisabled={step === 'writing'}>{t('cancel')}</Button>
          <Button type="submit" className="btn btn-primary" autoFocus={!(version && newDocument)}>{t('convertAction')}</Button>
        </div>
      </form>
    </ActionDialog>
  );
}
