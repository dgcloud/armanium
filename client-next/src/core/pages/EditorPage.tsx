import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { prepareEditor, prepareFailure, type PrepareResult } from '../api/onlineEdit';
import { getConfig } from '../config/config';
import { useIsMobile } from '../hooks/useIsMobile';
import { useLanguage, useT } from '../i18n';
import type { Messages } from '../i18n/en';
import { loadEditorScript } from '../onlineEdit/loadEditorScript';
import { editorConfigFor } from '../onlineEdit/rules';
import { useDocumentTitle } from './PageHeading';

const EDITOR_ID = 'online-editor';

/** A centred message with a way back: to the document (`to` left out), or where `to` says. */
export function EditorMessage({ id, to = `/document/${id}`, back = 'editorBack', title, text, role }: {
  id?: string;
  to?: string;
  back?: keyof Messages;
  title: keyof Messages;
  text?: keyof Messages;
  role: 'alert' | 'status';
}) {
  const t = useT();
  return (
    <main className="editor-message">
      <div className="state-message" role={role}>
        <h1>{t(title)}</h1>
        {text && <p className="muted">{t(text)}</p>}
        <Link to={to}>{t(back)}</Link>
      </div>
    </main>
  );
}

const FAILURES = {
  notFound: ['editorNotFound', 'editorNotFoundText'],
  noAccess: ['editorNoAccess', 'editorNoAccessText'],
  unsupported: ['editorUnsupported', 'editorUnsupportedText'],
  failed: ['editorFailed', 'editorFailedText'],
} as const;

/**
 * `/edit/:id`, a page of its own in a new tab (no shell): asks the OnlyOffice plugin to prepare the document,
 * loads the document server's script and opens its editor, with the changes in `editorConfigFor`.
 */
export function EditorPage() {
  const t = useT();
  const navigate = useNavigate();
  const { id = '' } = useParams();
  const { language } = useLanguage();
  const mobile = useIsMobile();
  const enabled = getConfig().onlineEdit.enabled;
  // Preparing locks the document: one call per visit, a fresh one on every visit, never a cached one. A failure is not retried.
  // The first answer is kept in state and switches the query off, so nothing (reconnect, focus, a resetQueries) can run
  // it again and give the page a new answer, which would rebuild the editor in the middle of the user's editing.
  const [data, setData] = useState<PrepareResult>();
  const prepared = useQuery({ queryKey: ['onlineEdit', 'prepare', id], queryFn: () => prepareEditor(id), enabled: enabled && !data, retry: false, gcTime: 0 });
  useEffect(() => {
    if (prepared.data) setData(prepared.data);
  }, [prepared.data]);
  const [started, setStarted] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  useDocumentTitle(data?.editorConfig.document?.title);

  // Only a new answer opens an editor: the language and the window size are read once, when it is created.
  useEffect(() => {
    const hostEl = host.current;
    if (!data || !hostEl) return;
    // The document server replaces this element with its iframe, so React must not own it: the host has no React children.
    const placeholder = hostEl.appendChild(document.createElement('div'));
    placeholder.id = EDITOR_ID;
    let cancelled = false;
    let editor: { destroyEditor?: () => void } | undefined;
    const onClose = () => {
      window.close();
      // A tab the browser does not let a script close: go back to the document instead.
      setTimeout(() => navigate(`/document/${id}`), 300);
    };
    loadEditorScript(data.documentServerApiUrl).then(
      () => {
        if (cancelled) return;
        try {
          editor = new window.DocsAPI!.DocEditor(EDITOR_ID, editorConfigFor(data.editorConfig, { lang: language, mobile, closeText: t('close'), onClose }));
          setStarted(true);
        } catch {
          setUnreachable(true);
        }
      },
      () => !cancelled && setUnreachable(true),
    );
    return () => {
      cancelled = true;
      editor?.destroyEditor?.();
      hostEl.replaceChildren();
    };
  }, [data]);

  if (!enabled) return <EditorMessage id={id} role="alert" title="editorDisabled" text="editorDisabledText" />;
  if (prepared.isPending) return <EditorMessage id={id} role="status" title="editorLoading" />;
  if (prepared.error) return <EditorMessage id={id} role="alert" title={FAILURES[prepareFailure(prepared.error)][0]} text={FAILURES[prepareFailure(prepared.error)][1]} />;
  if (unreachable) return <EditorMessage id={id} role="alert" title="editorUnreachable" text="editorUnreachableText" />;
  return (
    <>
      {started && <h1 className="visually-hidden">{data?.editorConfig.document?.title}</h1>}
      <div className="editor-host" ref={host} />
      {!started && <EditorMessage id={id} role="status" title="editorLoading" />}
    </>
  );
}
