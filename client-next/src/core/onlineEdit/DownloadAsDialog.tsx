import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from 'react-aria-components';
import { ActionDialog, type ActionDialogProps } from '../actions/dialogs';
import { refreshNode } from '../actions/mutations';
import { downloadedAs } from '../api/onlineEdit';
import { useDownloadAsFormats } from '../hooks/queries';
import { useT } from '../i18n';
import { useNotify } from '../notifications';
import { convertError, ERROR_TEXT, type ConvertError } from './convertErrors';
import { downloadAsFormats, downloadAsLabel, IMAGE_FORMATS } from './rules';

/** Saves `blob` on the user's machine under `name`. */
function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  // Not at once: the browser may still be starting the download.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Download as: the document server converts the document to the chosen format and the browser saves the result under the
 * name the plugin gives it. Nothing is stored in the repository, and reading the document is enough. Cancel (or Escape)
 * stops the conversion.
 */
export function DownloadAsDialog(props: ActionDialogProps) {
  // Decided when the dialog opens: the formats do not change under the user.
  const known = useDownloadAsFormats();
  const [formats] = useState(() => downloadAsFormats(props.node, known));
  return formats && <DownloadAsForm {...props} formats={formats} />;
}

function DownloadAsForm({ node, onClose, formats }: ActionDialogProps & { formats: readonly string[] }) {
  const t = useT();
  const notify = useNotify();
  const qc = useQueryClient();
  const id = useId();
  const [format, setFormat] = useState(formats.includes('pdf') ? 'pdf' : formats[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ConvertError | null>(null);
  const running = useRef(false);
  // Made when Download is pressed: the cleanup below also runs once on mount when React is in strict mode.
  const abort = useRef<AbortController | null>(null);

  // Closed some other way (the view left) during the conversion: nothing is saved afterwards.
  useEffect(() => () => abort.current?.abort(), []);

  const cancel = () => {
    abort.current?.abort();
    onClose();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (running.current) return;
    running.current = true;
    setError(null);
    setBusy(true);
    const { signal } = (abort.current = new AbortController());
    try {
      const { blob, name } = await downloadedAs(node.id, format, signal);
      if (signal.aborted) return;
      save(blob, name);
      notify({ kind: 'success', text: t('downloadAsDone', { name }) });
      onClose();
    } catch (failure) {
      if (signal.aborted) return;
      const kind = convertError(failure, 'convert');
      // The user may no longer read it: the view loads again so the actions offered are right.
      if (kind === 'forbidden' || kind === 'notFound') void refreshNode(qc, node);
      running.current = false;
      setError(kind);
      setBusy(false);
    }
  };

  const images = IMAGE_FORMATS.includes(format);
  return (
    <ActionDialog title={t('actionDownloadAs')} busy={false} onClose={cancel}>
      <form className="dialog-form" onSubmit={(e) => void submit(e)} noValidate>
        <p>{t('downloadAsText', { name: node.name })}</p>
        <div className="field">
          <label htmlFor={`${id}-format`}>{t('downloadAsFormat')}</label>
          <select id={`${id}-format`} value={format} onChange={(e) => setFormat(e.target.value)} disabled={busy} aria-describedby={images ? `${id}-images` : undefined} autoFocus>
            {formats.map((f) => <option key={f} value={f}>{downloadAsLabel(f)}</option>)}
          </select>
        </div>
        {images && <p id={`${id}-images`} className="muted">{t('downloadAsImages')}</p>}
        <div role="status">{busy && <p>{t('downloadAsBusy', { name: node.name })}</p>}</div>
        {error && <p role="alert" className="field-error">{t(ERROR_TEXT[error], { name: node.name, to: node.name })}</p>}
        <div className="dialog-buttons">
          <Button className="btn" onPress={cancel}>{t('cancel')}</Button>
          <button type="submit" className="btn btn-primary" aria-disabled={busy || undefined} aria-busy={busy || undefined}>{t('actionDownload')}</button>
        </div>
      </form>
    </ActionDialog>
  );
}
