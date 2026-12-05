import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, useSyncExternalStore } from 'react';
import { Button } from 'react-aria-components';
import { DestinationPicker, type DestinationTarget } from '../actions/DestinationDialog';
import { ActionDialog, type ActionDialogProps } from '../actions/dialogs';
import { deleteForever, restoreAndRefresh } from '../actions/mutations';
import { can } from '../actions/permissions';
import { isRestoring, restoreSession, subscribeRestoring } from '../actions/restoring';
import type { AppNode } from '../api/nodes';
import { useAuth } from '../auth/AuthContext';
import { queryKeys } from '../hooks/queries';
import { useNodeLocation } from '../hooks/useBrowseLocation';
import { translateNow, useT } from '../i18n';
import type { Messages } from '../i18n/en';
import { useNotify } from '../notifications';
import { folderName, locationText, trashError, type TrashError } from './rules';

type Verb = 'restore' | 'delete';

/** The message for a failure; a lost connection or a server error name the item, since several requests can run. */
const ERROR_TEXT: Record<TrashError, Record<Verb, keyof Messages>> = {
  conflict: { restore: 'trashErrConflict', delete: 'trashErrFailedDelete' },
  noFolder: { restore: 'trashErrNoFolder', delete: 'trashErrFailedDelete' },
  gone: { restore: 'trashErrGone', delete: 'trashErrGone' },
  forbidden: { restore: 'trashErrForbidden', delete: 'trashErrForbidden' },
  network: { restore: 'trashErrNetworkRestore', delete: 'trashErrNetworkDelete' },
  failed: { restore: 'trashErrFailedRestore', delete: 'trashErrFailedDelete' },
};

/** A failed request: the list is read again, so it shows what the trashcan holds now. */
function useFailed(node: AppNode, verb: Verb) {
  const qc = useQueryClient();
  return (error: unknown, folder = '', chosen = false): { kind: TrashError; text: string } => {
    void qc.invalidateQueries({ queryKey: queryKeys.trash() });
    const kind = trashError(error);
    // In the dialog the chosen folder is meant: not "the original folder", and Restore to… is where the user is.
    const key = chosen && kind === 'noFolder' ? 'trashErrTargetGone' : chosen && kind === 'conflict' ? 'trashErrConflictHere' : ERROR_TEXT[kind][verb];
    // Said in the language current when the request ends, which may be after a switch (or leaving the page).
    return { kind, text: translateNow(key, { name: node.name, folder }) };
  };
}

/**
 * Restores `node` to where it was, or into `target`, and says so with a link to the folder. Resolves to null when it
 * was restored, else to why not (never the repository's own text), or to 'ended' when the session ended meanwhile:
 * then there is nothing to say or change.
 */
function useRestore(node: AppNode) {
  const notify = useNotify();
  const qc = useQueryClient();
  const failed = useFailed(node, 'restore');
  const crumbs = useNodeLocation(node).crumbs;
  return async (target?: DestinationTarget): Promise<null | 'ended' | ReturnType<typeof failed>> => {
    const session = restoreSession();
    try {
      const restored = await restoreAndRefresh(qc, node, target?.node.id);
      if (session !== restoreSession()) return 'ended';
      const say = translateNow;
      notify({
        kind: 'success',
        text: say('trashRestored', { name: node.name, location: target?.name ?? locationText(crumbs) }),
        ...(!!restored.parentId && { action: { label: say('trashOpenFolder'), to: `/browse/${restored.parentId}` } }),
      });
      return null;
    } catch (error) {
      return session !== restoreSession() ? 'ended' : failed(error, target?.name ?? folderName(crumbs), !!target);
    }
  };
}

/**
 * Where focus goes once `row` has left the list: the next row, else the previous, else the page heading. react-aria
 * may have moved focus to a button of a neighbouring row by then, so it is placed again unless the user pressed a key
 * or pointer since the request began (then only a focus lost to the page is repaired). Call it when the request
 * starts; call the result when it ends. The row may leave a moment after that (the list is read again).
 */
function focusAfterLeaving(id: string, row: HTMLElement | null) {
  const around = [row?.nextElementSibling, row?.previousElementSibling];
  let touched = false;
  const touch = () => (touched = true);
  document.addEventListener('keydown', touch, true);
  document.addEventListener('pointerdown', touch, true);
  const stop = () => {
    document.removeEventListener('keydown', touch, true);
    document.removeEventListener('pointerdown', touch, true);
  };
  // `succeeded`: false when it failed or the session ended, then the row stays (or nobody is looking): nothing to do.
  return (succeeded: boolean) => {
    if (!succeeded) return stop();
    const deadline = Date.now() + 5000;
    const tick = () => {
      // By id: the row's element is replaced when the row is shown again (a filter, a language switch).
      const shown = document.querySelector(`#main [role=row][data-key="${CSS.escape(id)}"]`);
      if (!row || shown) return void (Date.now() < deadline ? setTimeout(tick, 50) : stop());
      stop();
      const lost = !document.activeElement || document.activeElement === document.body;
      const next = [...around, document.querySelector('#main h1')].find((el) => el?.isConnected) as HTMLElement | undefined;
      if (lost || !touched) next?.focus();
    };
    tick();
  };
}

/**
 * Restore to the original folder needs no confirmation: it runs at once and says how it went. It does not use the
 * action dialog's single slot, so every row restores on its own: `busy` is true wherever the row is shown while a
 * restore of the item runs (from here, Restore to… or Undo: `restoring.ts`), and `start` sends nothing then.
 */
export function useRestoreNow(node: AppNode) {
  const notify = useNotify();
  const restore = useRestore(node);
  const busy = useSyncExternalStore(subscribeRestoring, () => isRestoring(node.id));
  const start = (from: HTMLElement | null) => {
    if (isRestoring(node.id)) return;
    const settled = focusAfterLeaving(node.id, from?.closest<HTMLElement>('[role=row]') ?? null);
    void restore().then((result) => {
      if (result && result !== 'ended') notify({ kind: 'error', text: result.text });
      settled(result === null);
    });
  };
  return { busy, start };
}

/** Restore into a folder of the user's choosing; a name taken there, or a folder gone, is said here and the choice stays open. */
export function RestoreToDialog({ node, onClose }: ActionDialogProps) {
  const t = useT();
  const notify = useNotify();
  const userId = useAuth().user?.id ?? null;
  const restore = useRestore(node);
  const [target, setTarget] = useState<DestinationTarget | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const submit = async () => {
    if (!target || started.current || isRestoring(node.id)) return;
    started.current = true;
    setBusy(true);
    const failed = await restore(target);
    if (failed === 'ended') return;
    if (!failed) return onClose();
    if (failed.kind === 'conflict' || failed.kind === 'noFolder') {
      started.current = false;
      setBusy(false);
      return setProblem(failed.text);
    }
    notify({ kind: 'error', text: failed.text });
    onClose();
  };

  return (
    <ActionDialog title={t('trashRestoreToTitle', { name: node.name })} busy={busy} onClose={onClose} wide>
      <DestinationPicker
        node={node}
        problem={(folder) => (can(folder, 'create', userId) ? null : t('destNoPermission'))}
        target={target}
        onTarget={(next) => (setTarget(next), setProblem(null))}
      />
      {problem && <p className="state-error" role="alert">{problem}</p>}
      <div className="dialog-buttons">
        <Button className="btn" onPress={() => onClose()} isDisabled={busy}>{t('cancel')}</Button>
        <Button className="btn btn-primary" isDisabled={!target || busy} onPress={() => void submit()}>{t('trashRestoreHere')}</Button>
      </div>
    </ActionDialog>
  );
}

/** Deleting from the trashcan cannot be undone, so it asks first. */
export function DeleteForeverDialog({ node, onClose }: ActionDialogProps) {
  const t = useT();
  const notify = useNotify();
  const qc = useQueryClient();
  const failed = useFailed(node, 'delete');
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const confirm = async () => {
    if (started.current) return;
    started.current = true;
    setBusy(true);
    try {
      await deleteForever(qc, node);
      notify({ kind: 'success', text: t('trashDeleted', { name: node.name }) });
    } catch (error) {
      notify({ kind: 'error', text: failed(error).text });
    }
    onClose();
  };

  return (
    <ActionDialog title={t('trashDeleteTitle', { name: node.name })} busy={busy} onClose={onClose} alert>
      <p>{t(node.isFolder ? 'trashDeleteFolderText' : 'trashDeleteFileText')}</p>
      <div className="dialog-buttons">
        <Button className="btn" onPress={() => onClose()} isDisabled={busy} autoFocus>{t('cancel')}</Button>
        <Button className="btn btn-danger" onPress={() => void confirm()}>{t('trashDeleteForever')}</Button>
      </div>
    </ActionDialog>
  );
}
