import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { httpStatus } from '../api/client';
import { createDocument } from '../api/onlineEdit';
import { getConfig } from '../config/config';
import { CREATE_MIME, isCreateType, type CreateType } from '../onlineEdit/rules';
import { EditorMessage } from './EditorPage';

// The plugin's create is a GET that creates a document. Whatever renders this page, in whatever order or how often
// (effects run twice in strict mode, a re-render, a remount), a folder and type are created once in this page's life.
const requests = new Map<string, Promise<string>>();

function createOnce(folderId: string, type: CreateType) {
  const key = `${folderId} ${type}`;
  let request = requests.get(key);
  if (!request) {
    request = createDocument(folderId, CREATE_MIME[type]);
    requests.set(key, request);
    // A 401 created nothing and ended the session: after the next login the page creates then.
    request.catch((error) => httpStatus(error) === 401 && requests.delete(key));
  }
  return request;
}

/**
 * `/edit/new?parent=<folder id>&type=docx|xlsx|pptx|pdf`, a page of its own in a new tab (Create > Document and the
 * others): asks the OnlyOffice plugin for a blank document in the folder, then replaces its own address with
 * `/edit/<id>`, so a reload or Back opens the document and never creates another one. The one way to create twice
 * is a reload before the answer came. A failure is not retried.
 */
export function NewDocumentPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const parent = params.get('parent');
  const type = params.get('type');
  const enabled = getConfig().onlineEdit.enabled;
  const valid = enabled && !!parent && isCreateType(type);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled || !parent || !isCreateType(type)) return;
    let current = true;
    createOnce(parent, type).then(
      (id) => current && navigate(`/edit/${id}`, { replace: true }),
      () => current && setFailed(true),
    );
    return () => void (current = false);
  }, [enabled, parent, type]);

  const folder = parent ? `/browse/${parent}` : '/';
  const back = parent ? 'editorBackToFolder' : 'editorBackHome';
  if (!enabled) return <EditorMessage to={folder} back={back} role="alert" title="editorDisabled" text="editorDisabledText" />;
  if (!valid) return <EditorMessage to={folder} back={back} role="alert" title="editorFailed" text="editorFailedText" />;
  if (failed) return <EditorMessage to={folder} back={back} role="alert" title="newDocumentFailed" text="newDocumentFailedText" />;
  return <EditorMessage to={folder} back={back} role="status" title="newDocumentCreating" />;
}
