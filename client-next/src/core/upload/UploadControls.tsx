import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useT } from '../i18n';
import { UploadIcon } from '../browse/icons';
import { useNotify } from '../notifications';
import { useUploads } from './UploadProvider';

export interface UploadTarget {
  id: string;
  /** As shown to the user: a site's document library goes by the site's title. */
  name: string;
  /** `can(folder, 'create')`. */
  allowed: boolean;
}

/** Opens the file picker (several files); the keyboard and pointer alternative to dropping files. */
export function UploadButton({ target }: { target: UploadTarget }) {
  const t = useT();
  const { add } = useUploads();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn upload-btn" onClick={() => input.current?.click()}>
        <UploadIcon />
        {t('actionUpload')}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          add(target.id, target.name, [...(e.target.files ?? [])]);
          // The same files can be picked again.
          e.target.value = '';
        }}
      />
    </>
  );
}

const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes('Files');

/**
 * Files dropped on the folder contents are uploaded there. While files are dragged over it, the zone
 * says (visibly and through a live region) where they go, or why they cannot go there. Folders are
 * not uploaded; the user is told which.
 */
export function DropZone({ target, children }: { target: UploadTarget | null; children: ReactNode }) {
  const t = useT();
  const notify = useNotify();
  const { add } = useUploads();
  const [over, setOver] = useState(false);
  const refused = target && !target.allowed;
  const message = !target ? '' : target.allowed ? t('dropHere', { folder: target.name }) : t('dropRefused', { folder: target.name });

  const drop = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    setOver(false);
    if (!target) return;
    if (!target.allowed) {
      notify({ kind: 'error', text: t('dropRefused', { folder: target.name }) });
      return;
    }
    // Read now: the dropped items are gone once the event is over.
    const entries = [...e.dataTransfer.items].filter((i) => i.kind === 'file').map((i) => ({ file: i.getAsFile(), isDirectory: !!i.webkitGetAsEntry()?.isDirectory }));
    const folders = entries.filter((x) => x.isDirectory).map((x) => x.file?.name ?? '');
    if (folders.length > 0) notify({ kind: 'error', text: t('dropFolders', { names: folders.join(', ') }) });
    add(target.id, target.name, entries.flatMap((x) => (!x.isDirectory && x.file ? [x.file] : [])));
  };

  return (
    <div
      className={`drop-zone${over ? ' drop-over' : ''}${over && refused ? ' drop-refused' : ''}`}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        if (!over) setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={drop}
    >
      {children}
      <div className="drop-overlay" role="status">
        {over && <p>{message}</p>}
      </div>
    </div>
  );
}
