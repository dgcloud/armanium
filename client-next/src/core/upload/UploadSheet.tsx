import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { Button } from 'react-aria-components';
import type { AppNode } from '../api/nodes';
import { useActions } from '../actions/ActionMenu';
import { useRunAction } from '../actions/ActionHost';
import { CameraIcon, FileIcon, FolderIcon, ImageIcon, UploadIcon } from '../browse/icons';
import { useT } from '../i18n';
import { Sheet } from '../shell/Sheet';
import type { UploadTarget } from './UploadControls';
import { useUploads } from './UploadProvider';

/**
 * Mobile: the floating Upload button and the sheet it opens, with the ways to add to `target` (the folder
 * shown, where the user may create): the camera, the photo library, any file, a new folder. Files go
 * through the upload queue, as picked or dropped ones do on a desktop.
 */
export function UploadFab({ target, folder }: { target: UploadTarget; folder: AppNode }) {
  const t = useT();
  const { add } = useUploads();
  const run = useRunAction();
  const newFolder = useActions(folder, 'create', false).find((a) => a.id === 'newFolder');
  const [open, setOpen] = useState(false);
  const fab = useRef<HTMLButtonElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const photos = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);

  const input = (ref: RefObject<HTMLInputElement | null>, props: { accept?: string; capture?: 'environment'; multiple?: boolean }) => (
    <input
      ref={ref}
      type="file"
      hidden
      {...props}
      onChange={(e) => {
        add(target.id, target.name, [...(e.target.files ?? [])]);
        // The same files can be picked again.
        e.target.value = '';
        setOpen(false);
      }}
    />
  );
  // Plain buttons: a file picker opens only from the click itself (user activation), on every browser.
  const entry = (icon: ReactNode, label: string, onClick: () => void) => (
    <li>
      <button type="button" className="sheet-action" onClick={onClick}>
        {icon}
        {label}
      </button>
    </li>
  );

  return (
    <>
      <Button ref={fab} className="fab" onPress={() => setOpen(true)}>
        <UploadIcon />
        {t('actionUpload')}
      </Button>
      <Sheet side="bottom" isOpen={open} onClose={() => setOpen(false)} title={t('actionUpload')}>
        <p className="muted">{t('uploadTo', { folder: target.name })}</p>
        <ul className="sheet-actions">
          {entry(<CameraIcon />, t('uploadTakePhoto'), () => camera.current?.click())}
          {entry(<ImageIcon />, t('uploadPhotos'), () => photos.current?.click())}
          {entry(<FileIcon />, t('uploadChooseFile'), () => files.current?.click())}
          {newFolder &&
            entry(<FolderIcon />, t('actionNewFolder'), () => {
              setOpen(false);
              run(newFolder, folder, fab.current);
            })}
        </ul>
        {/* In the sheet: the rest of the page is inert while it is open. */}
        {input(camera, { accept: 'image/*', capture: 'environment' })}
        {input(photos, { accept: 'image/*,video/*', multiple: true })}
        {input(files, { multiple: true })}
      </Sheet>
    </>
  );
}
