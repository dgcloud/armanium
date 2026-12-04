import type { ReactNode } from 'react';
import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { confirmLeave } from '../forms/leaveGuard';
import { useT } from '../i18n';
import { CloseIcon } from '../notifications';

/** `close` once unsaved properties may be dropped: a sheet with the details asks first, as hiding the side panel does. */
export function closeAsking(close: () => void) {
  void confirmLeave().then((ok) => ok && close());
}

/**
 * A modal panel of the mobile layout: `left` is the navigation drawer, `bottom` a sheet over most of the
 * screen. react-aria traps focus, closes on Escape and a tap on the scrim, and returns focus on close.
 * Not `.modal-overlay`: the action dialogs opened from a sheet put focus back into it (see ActionHost).
 */
export function Sheet({ side, isOpen, onClose, title, children, footer }: {
  side: 'left' | 'bottom';
  isOpen: boolean;
  /** Escape, the scrim and the close button; the caller may ask first (unsaved changes). */
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Below the scrolling content, always in view (e.g. a button that shows the results). */
  footer?: ReactNode;
}) {
  const t = useT();
  return (
    <ModalOverlay className="sheet-overlay" isOpen={isOpen} isDismissable onOpenChange={(open) => !open && onClose()}>
      <Modal className={`sheet sheet-${side}`}>
        <Dialog className="sheet-dialog">
          <div className="sheet-head">
            <Heading slot="title" className="sheet-title">{title}</Heading>
            <Button className="icon-btn" aria-label={t('close')} onPress={onClose}>
              <CloseIcon />
            </Button>
          </div>
          <div className="sheet-body">{children}</div>
          {footer && <div className="sheet-footer">{footer}</div>}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
