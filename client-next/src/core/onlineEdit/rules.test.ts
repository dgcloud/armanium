import { describe, expect, it, vi } from 'vitest';
import type { AppNode } from '../api/nodes';
import { getDocumentActions } from '../documentActions';
import { editableExtensions, editorConfigFor, extensionOf, mayEditOnline, type DocEditorConfig } from './rules';

const doc = (over: Partial<AppNode> = {}): AppNode => ({
  id: 'd', name: 'a.docx', title: '', description: '', isFolder: false, isFile: true, mimeType: null, sizeInBytes: 1,
  createdAt: null, createdBy: '', modifiedAt: null, modifiedBy: '', versionLabel: '1.0', isLocked: false, lockOwner: null,
  lockOwnerName: null, lockType: null, checkedOut: false, workingCopy: false, workingCopyOwner: null, workingCopyOwnerName: null, nodeType: 'cm:content', aspectNames: [], properties: {},
  allowableOperations: ['update', 'delete'], parentId: 'f', pathElements: [{ id: 'f', name: 'Folder' }], ...over,
});

// The settings as the plugin answers (8.4.0), cut down.
const SETTINGS = {
  editableFormats: { rtf: false, csv: true, txt: true, odt: false },
  supportedFormats: [
    { name: 'doc', actions: ['view', 'auto-convert'] },
    { name: 'docx', actions: ['view', 'edit', 'review', 'comment'] },
    { name: 'XLSX', actions: ['view', 'edit'] },
    { name: 'txt', actions: ['view', 'lossy-edit'] },
    { name: 'csv', actions: ['view', 'lossy-edit'] },
    { name: 'rtf', actions: ['view', 'lossy-edit'] },
    { name: 'odt', actions: ['view', 'lossy-edit'] },
    { name: 'png', actions: [] },
  ],
};
const FORMATS = editableExtensions(SETTINGS);
const EDITING = { isLocked: true, lockOwner: 'carl', lockType: 'READ_ONLY_LOCK', aspectNames: ['cm:lockable', 'od:editingInOnlyofficeDocs'] };

describe('editable formats', () => {
  it('are those with the edit action, and the lossy ones the plugin settings switch on', () => {
    expect([...FORMATS].sort()).toEqual(['csv', 'docx', 'txt', 'xlsx']);
  });
  it('are none without settings', () => {
    expect(editableExtensions({}).size).toBe(0);
  });
  it('are told by the last extension, in any letter case', () => {
    expect(extensionOf('Report.v2.DOCX')).toBe('docx');
    expect(extensionOf('README')).toBe('');
    expect(mayEditOnline(doc({ name: 'Report.v2.DOCX' }), FORMATS)).toBe(true);
    expect(mayEditOnline(doc({ name: 'docx' }), FORMATS)).toBe(false);
  });
});

describe('Edit online', () => {
  it('is offered for an editable file the user may update, and not for another format or a folder', () => {
    expect(mayEditOnline(doc(), FORMATS)).toBe(true);
    expect(mayEditOnline(doc({ name: 'a.doc' }), FORMATS)).toBe(false);
    expect(mayEditOnline(doc({ name: 'a.rtf' }), FORMATS)).toBe(false);
    expect(mayEditOnline(doc({ isFile: false, isFolder: true, name: 'a.docx' }), FORMATS)).toBe(false);
  });
  it('needs update permission, and the settings (off, not read yet, or no plugin: none)', () => {
    expect(mayEditOnline(doc({ allowableOperations: ['delete'] }), FORMATS)).toBe(false);
    expect(mayEditOnline(doc(), null)).toBe(false);
    expect(mayEditOnline(doc(), undefined)).toBe(false);
  });
  it('is offered while the document is open in the editor (co-editing), also to others, but not for any other lock', () => {
    expect(mayEditOnline(doc(EDITING), FORMATS)).toBe(true);
    expect(mayEditOnline(doc({ isLocked: true, lockOwner: 'ann', lockType: 'WRITE_LOCK' }), FORMATS)).toBe(false);
    expect(mayEditOnline(doc({ isLocked: true, lockOwner: 'ann', lockType: 'READ_ONLY_LOCK', checkedOut: true }), FORMATS)).toBe(false);
    expect(mayEditOnline(doc({ name: 'a (Working Copy).docx', workingCopy: true }), FORMATS)).toBe(false);
  });
  it('is a normal node once the editor lock has expired', () => {
    expect(mayEditOnline(doc({ ...EDITING, isLocked: false }), FORMATS)).toBe(true);
  });
  it('is a row and panel action that opens a new tab, and is left out without the formats', () => {
    for (const placement of ['row', 'panel'] as const) {
      const offered = getDocumentActions(doc(), placement, { id: 'ann', editableFormats: FORMATS }).find((a) => a.id === 'editOnline');
      expect(offered && 'href' in offered && [offered.href(doc()), offered.newTab]).toEqual(['/edit/d', true]);
      expect(getDocumentActions(doc(), placement, { id: 'ann' }).map((a) => a.id)).not.toContain('editOnline');
    }
    expect(getDocumentActions(doc(), 'versions', { id: 'ann', editableFormats: FORMATS }).map((a) => a.id)).not.toContain('editOnline');
  });
  it('never offers Unlock beside it on a document open in the editor', () => {
    const ids = getDocumentActions(doc({ ...EDITING, lockOwner: 'ann' }), 'row', { id: 'ann', isAdmin: true, editableFormats: FORMATS }).map((a) => a.id);
    expect(ids).toEqual(['view', 'editOnline', 'download']); // copy needs a destination (mayFile), not given here
  });
});

describe('editorConfigFor', () => {
  // What `prepare` sends (cut down): the Share addresses are what this client must not pass on.
  const sent: DocEditorConfig = {
    documentType: 'word', type: 'desktop', token: 'signed', document: { title: 'a.docx' },
    editorConfig: {
      mode: 'edit', lang: 'en', callbackUrl: 'http://alfresco/callback', createUrl: 'http://share/create', templates: [],
      customization: { goback: { url: 'http://share/back' }, feedback: false, help: true },
    },
  } as DocEditorConfig;
  const choices = { lang: 'sv', mobile: false, closeText: 'Stäng', onClose: vi.fn() };

  it('sets the language and the Close button, and removes what points to Share', () => {
    const config = editorConfigFor(sent, choices);
    expect(config.editorConfig).toEqual({
      mode: 'edit', lang: 'sv', callbackUrl: 'http://alfresco/callback',
      customization: { feedback: false, help: true, close: { visible: true, text: 'Stäng' } },
    });
    expect(config).toMatchObject({ documentType: 'word', type: 'desktop', token: 'signed' });
    expect(config.events?.onRequestClose).toBe(choices.onClose);
  });
  it('asks for the mobile editor on a phone', () => {
    expect(editorConfigFor(sent, { ...choices, mobile: true }).type).toBe('mobile');
  });
  it('leaves the plugin\'s answer as it was, and copes with a view-mode answer', () => {
    editorConfigFor(sent, choices);
    expect(sent.editorConfig).toMatchObject({ lang: 'en', createUrl: 'http://share/create', customization: { goback: { url: 'http://share/back' } } });
    expect(editorConfigFor({ document: {} }, choices).editorConfig).toEqual({ lang: 'sv', customization: { close: { visible: true, text: 'Stäng' } } });
  });
});
