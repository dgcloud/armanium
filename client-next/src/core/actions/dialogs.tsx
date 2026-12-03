import { useQueryClient } from '@tanstack/react-query';
import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Button,
  Dialog,
  FieldError,
  Form,
  Heading,
  Input,
  Label,
  Modal,
  ModalOverlay,
  TextArea,
  TextField,
} from 'react-aria-components';
import { useMatch, useNavigate, useSearchParams } from 'react-router-dom';
import type { AppNode } from '../api/nodes';
import { useNodeLocation } from '../hooks/useBrowseLocation';
import { useT } from '../i18n';
import type { Messages } from '../i18n/en';
import { useNotify } from '../notifications';
import { batchText, runBatch, summarise } from './batch';
import { writeError, type WriteError } from './errors';
import { refreshNode, restoreAndRefresh, useCreateFolder, useDeleteNode, useRenameNode } from './mutations';
import { nameProblem, stemEnd, type NameProblem } from './names';

export interface ActionDialogProps {
  /** The node acted on; for New folder, the folder to create in. */
  node: AppNode;
  /** Every item acted on: the checked items from the selection bar, else just `node`. */
  nodes: AppNode[];
  /** Closes the dialog; `focus` gives the element to focus then (default: where the action started). */
  onClose: (focus?: () => HTMLElement | null) => void;
  /** Called once the action has been carried out (not when cancelled); the selection bar clears the selection. */
  onDone?: () => void;
}

const PROBLEM_TEXT: Record<NameProblem, keyof Messages> = {
  required: 'nameRequired',
  characters: 'nameCharacters',
  ending: 'nameEnding',
};

const ERROR_TEXT: Record<WriteError, keyof Messages> = {
  locked: 'errorLocked',
  forbidden: 'errorForbidden',
  notFound: 'errorNotFound',
  duplicate: 'errorFailed',
  invalidName: 'errorFailed',
  tooLarge: 'errorFailed',
  quota: 'errorFailed',
  network: 'errorFailed',
  failed: 'errorFailed',
};

/**
 * A refusal that is not about the name: say why, and reload the node and its lists so the offered
 * actions are right. `kind` defaults to what `writeError` makes of the error.
 */
export function useRefused() {
  const t = useT();
  const notify = useNotify();
  const qc = useQueryClient();
  return (error: unknown, node: AppNode, kind: WriteError = writeError(error)) => {
    // "or something in it" only for a folder.
    notify({ kind: 'error', text: t(kind === 'locked' && !node.isFolder ? 'errorLockedFile' : ERROR_TEXT[kind], { name: node.name }) });
    void refreshNode(qc, node);
  };
}

/** Modal dialog: focus stays inside, Escape or a click outside closes it, except while `busy`. */
export function ActionDialog({ title, busy, onClose, alert = false, wide = false, children }: {
  title: string;
  busy: boolean;
  onClose: () => void;
  alert?: boolean;
  /** Room for two columns (the destination picker). */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <ModalOverlay className="modal-overlay" isOpen isDismissable onOpenChange={(isOpen) => !isOpen && !busy && onClose()}>
      <Modal className={wide ? 'modal modal-wide' : 'modal'}>
        <Dialog className="dialog" role={alert ? 'alertdialog' : 'dialog'}>
          <Heading slot="title" className="dialog-title">{title}</Heading>
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/**
 * The name, checked as the repository would; an error shows under the field once the form is
 * submitted, and the field gets focus, so the error is read out with it.
 */
function NameField({ value, onChange, inputRef }: { value: string; onChange: (v: string) => void; inputRef: React.Ref<HTMLInputElement> }) {
  const t = useT();
  return (
    <TextField
      name="name"
      className="field"
      isRequired
      value={value}
      onChange={onChange}
      validate={(v) => {
        const problem = nameProblem(v);
        return problem ? t(PROBLEM_TEXT[problem]) : null;
      }}
    >
      <Label>{t('fieldName')}</Label>
      <Input ref={inputRef} autoFocus />
      <FieldError className="field-error" />
    </TextField>
  );
}

export function DialogButtons({ submit, onCancel }: { submit: string; onCancel: () => void }) {
  const t = useT();
  return (
    <div className="dialog-buttons">
      <Button className="btn" onPress={onCancel}>{t('cancel')}</Button>
      <Button type="submit" className="btn btn-primary">{submit}</Button>
    </div>
  );
}

/** Puts a name refused by the server (duplicate, invalid) under the field. */
function useServerNameError() {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const show = (kind: WriteError, name: string) => {
    setErrors({ name: kind === 'duplicate' ? t('nameDuplicate', { name }) : t('nameRejected') });
    input.current?.focus();
  };
  // Another name may be fine: the server's verdict goes with the first change.
  const clear = () => setErrors((old) => (Object.keys(old).length ? {} : old));
  return { input, errors, show, clear };
}

export function NewFolderDialog({ node, onClose }: ActionDialogProps) {
  const t = useT();
  const notify = useNotify();
  const refused = useRefused();
  const [, setParams] = useSearchParams();
  const create = useCreateFolder();
  const where = useNodeLocation(node).crumbs.at(-1)?.name ?? node.name;
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const server = useServerNameError();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (create.isPending) return;
    try {
      const folder = await create.mutateAsync({ parent: node, fields: { name, title, description } });
      notify({ kind: 'success', text: t('folderCreated', { name: folder.name }) });
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('sel', folder.id);
        return next;
      }, { replace: true });
      onClose(() => document.querySelector<HTMLElement>(`[data-node-id="${CSS.escape(folder.id)}"]`));
    } catch (error) {
      const kind = writeError(error);
      if (kind === 'duplicate' || kind === 'invalidName') return server.show(kind, name);
      onClose();
      refused(error, node);
    }
  };

  return (
    <ActionDialog title={t('newFolderTitle')} busy={create.isPending} onClose={onClose}>
      <p className="muted dialog-sub">{t('newFolderIn', { folder: where })}</p>
      <Form className="dialog-form" onSubmit={submit} validationErrors={server.errors}>
        <NameField value={name} onChange={(v) => (setName(v), server.clear())} inputRef={server.input} />
        <TextField name="title" className="field" value={title} onChange={setTitle}>
          <Label>{t('fieldTitle')}</Label>
          <Input />
        </TextField>
        <TextField name="description" className="field" value={description} onChange={setDescription}>
          <Label>{t('fieldDescription')}</Label>
          <TextArea rows={3} />
        </TextField>
        <DialogButtons submit={t('create')} onCancel={() => onClose()} />
      </Form>
    </ActionDialog>
  );
}

export function RenameDialog({ node, onClose }: ActionDialogProps) {
  const t = useT();
  const notify = useNotify();
  const refused = useRefused();
  const rename = useRenameNode();
  const [name, setName] = useState(node.name);
  const server = useServerNameError();
  const { input } = server;

  // The stem is selected, so typing replaces it and keeps the extension. Before the first paint, so
  // no keystroke comes first.
  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.setSelectionRange(0, stemEnd(node.name, node.isFile));
  }, [input, node]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (rename.isPending) return;
    if (name === node.name) return onClose();
    try {
      await rename.mutateAsync({ node, name });
      notify({ kind: 'success', text: t('renamed', { old: node.name, name }) });
      onClose();
    } catch (error) {
      const kind = writeError(error);
      if (kind === 'duplicate' || kind === 'invalidName') return server.show(kind, name);
      onClose();
      refused(error, node);
    }
  };

  return (
    <ActionDialog title={t('renameTitle', { name: node.name })} busy={rename.isPending} onClose={onClose}>
      <Form className="dialog-form" onSubmit={submit} validationErrors={server.errors}>
        <NameField value={name} onChange={(v) => (setName(v), server.clear())} inputRef={input} />
        <DialogButtons submit={t('save')} onCancel={() => onClose()} />
      </Form>
    </ActionDialog>
  );
}

export function DeleteDialog({ node, nodes, onClose, onDone }: ActionDialogProps) {
  const t = useT();
  const notify = useNotify();
  const refused = useRefused();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const documentId = useMatch('/document/:id')?.params.id;
  const folderId = useMatch('/browse/:folderId')?.params.folderId;
  const shownId = documentId ?? folderId;
  const [params, setParams] = useSearchParams();
  const remove = useDeleteNode();
  const [busy, setBusy] = useState(false);
  const many = nodes.length > 1;

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    const summary = summarise(await runBatch(nodes, (n) => remove.mutateAsync(n)));
    const { done, failed } = summary;
    if (!many && failed.length > 0) {
      onClose();
      refused(null, node, failed[0].reason);
      return;
    }
    for (const f of failed) void refreshNode(qc, f.node);
    // Leave a page that shows a deleted item; drop it as the selection.
    const gone = new Set(done.map((n) => n.id));
    const shown = done.find((n) => n.id === shownId);
    if (shown?.parentId) navigate(`/browse/${shown.parentId}`);
    else if (gone.has(params.get('sel') ?? '')) {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('sel');
        return next;
      }, { replace: true });
    }
    let noticeId = 0;
    let undone = false;
    const undo = async () => {
      if (undone) return;
      undone = true;
      if (done.length === 1) {
        const [one] = done;
        noticeId = notify({ kind: 'success', text: t('restoring', { name: one.name }) }, noticeId);
        try {
          await restoreAndRefresh(qc, one);
          notify({ kind: 'success', text: t('restored', { name: one.name }) }, noticeId);
        } catch (error) {
          const kind = writeError(error);
          const text = kind === 'duplicate' ? 'restoreConflict' : kind === 'notFound' ? 'restoreGone' : 'errorFailed';
          notify({ kind: 'error', text: t(text, { name: one.name }) }, noticeId);
        }
        return;
      }
      noticeId = notify({ kind: 'success', text: t('restoringMany', { count: String(done.length) }) }, noticeId);
      const restored = summarise(await runBatch(done, (n) => restoreAndRefresh(qc, n)));
      notify({ kind: restored.failed.length ? 'error' : 'success', text: batchText(t, restored, ['restored', 'restoredMany']) }, noticeId);
    };
    const text = batchText(t, summary, ['deleted', 'deletedMany']);
    noticeId = notify({
      kind: failed.length ? 'error' : 'success',
      text,
      ...(done.length > 0 && { action: { label: t('undo'), onAction: () => void undo() } }),
    });
    onDone?.();
    onClose();
  };

  const title = many ? t('deleteManyTitle', { count: String(nodes.length) }) : t('deleteTitle', { name: node.name });
  const text = many
    ? t(nodes.some((n) => n.isFolder) ? 'deleteManyFolderText' : 'deleteManyText', { count: String(nodes.length) })
    : t(node.isFolder ? 'deleteFolderText' : 'deleteFileText');
  return (
    <ActionDialog title={title} busy={busy} onClose={onClose} alert>
      <p>{text}</p>
      <div className="dialog-buttons">
        <Button className="btn" onPress={() => onClose()} isDisabled={busy} autoFocus>{t('cancel')}</Button>
        <Button className="btn btn-danger" onPress={() => void confirm()}>{t('actionDelete')}</Button>
      </div>
    </ActionDialog>
  );
}
