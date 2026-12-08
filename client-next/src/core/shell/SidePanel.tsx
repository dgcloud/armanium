import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Button } from 'react-aria-components';
import { confirmLeave } from '../forms/leaveGuard';
import { adoptable, currentDraft } from '../forms/draft';
import { useT } from '../i18n';
import { readStored, writeStored } from '../storage';
import { nextWidth, parsePanelState, type PanelSpec, type PanelState, type ResizeInput } from './panelSize';

const RAIL_WIDTH = 44;

function Chevron({ points }: { points: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points={points} />
    </svg>
  );
}

interface Props {
  spec: PanelSpec;
  title: string;
  /** A named region instead of the side's landmark (nav or aside), for a panel of form controls. */
  region?: boolean;
  children: ReactNode;
}

export function SidePanel({ spec, title, region = false, children }: Props) {
  const t = useT();
  const [{ width, open }, setState] = useState<PanelState>(() =>
    parsePanelState(spec, readStored(`panel.${spec.id}`)),
  );
  const drag = useRef<{ x: number; width: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    writeStored(`panel.${spec.id}`, JSON.stringify({ width, open }));
  }, [spec.id, width, open]);

  const resize = (from: number, input: ResizeInput) =>
    setState((s) => ({ ...s, width: nextWidth(spec, from, input) }));
  // Hide/show swap one button for another, so focus would fall to <body> without this.
  const toggleRef = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  useEffect(() => {
    if (moveFocus.current) toggleRef.current?.focus();
    moveFocus.current = false;
  }, [open]);
  const setOpen = (next: boolean) => {
    moveFocus.current = true;
    setState((s) => ({ ...s, open: next }));
  };

  // Crossing to the desktop layout with unsaved properties in the details sheet: the hidden panel opens to show them.
  useEffect(() => {
    if (spec.side === 'right' && adoptable(currentDraft()?.nodeId)) setState((s) => ({ ...s, open: true }));
  }, [spec.side]);

  // Hiding the details panel drops a properties form being edited: ask first.
  const hide = () => void (spec.side === 'right' ? confirmLeave() : Promise.resolve(true)).then((ok) => ok && setOpen(false));

  const onKeyDown = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'].includes(e.key)) return;
    e.preventDefault();
    resize(width, { type: 'key', key: e.key, shift: e.shiftKey });
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault(); // no text selection while dragging
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, width };
    setDragging(true);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (drag.current) resize(drag.current.width, { type: 'drag', dx: e.clientX - drag.current.x });
  };
  const endDrag = () => {
    drag.current = null;
    setDragging(false);
  };

  const Landmark = region ? 'section' : spec.side === 'left' ? 'nav' : 'aside';
  const hideIcon = <Chevron points={spec.side === 'left' ? '15 18 9 12 15 6' : '9 18 15 12 9 6'} />;
  const showIcon = <Chevron points={spec.side === 'left' ? '9 18 15 12 9 6' : '15 18 9 12 15 6'} />;

  if (!open) {
    return (
      <Landmark className={`rail rail-${spec.side}`} aria-label={title} style={{ width: RAIL_WIDTH }}>
        <Button ref={toggleRef} className="icon-btn" aria-label={t('showPanel', { name: title })} onPress={() => setOpen(true)}>
          {showIcon}
        </Button>
        <span className="rail-label" aria-hidden="true">{title}</span>
      </Landmark>
    );
  }

  const panel = (
    <Landmark className={`panel panel-${spec.side}`} aria-label={title} style={{ width }}>
      <div className="panel-header">
        <h2>{title}</h2>
        <Button ref={toggleRef} className="icon-btn" aria-label={t('hidePanel', { name: title })} onPress={hide}>
          {hideIcon}
        </Button>
      </div>
      <div className="panel-body">{children}</div>
    </Landmark>
  );
  const handle = (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t('resizePanel', { name: title })}
      aria-valuenow={width}
      aria-valuemin={spec.min}
      aria-valuemax={spec.max}
      tabIndex={0}
      className={`resize-handle${dragging ? ' dragging' : ''}`}
      onKeyDown={onKeyDown}
      onDoubleClick={() => resize(width, { type: 'reset' })}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    />
  );

  return spec.side === 'left' ? (
    <>
      {panel}
      {handle}
    </>
  ) : (
    <>
      {handle}
      {panel}
    </>
  );
}
