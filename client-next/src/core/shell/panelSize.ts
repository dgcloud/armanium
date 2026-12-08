export type PanelId = 'left' | 'right' | 'rightDoc';

export interface PanelSpec {
  id: PanelId;
  /** Which side of the main area the panel sits on. */
  side: 'left' | 'right';
  default: number;
  min: number;
  max: number;
}

// Sizes from design/README.md, "Resizable / hideable side panels".
export const PANELS: Record<PanelId, PanelSpec> = {
  left: { id: 'left', side: 'left', default: 264, min: 200, max: 440 },
  right: { id: 'right', side: 'right', default: 360, min: 280, max: 600 },
  rightDoc: { id: 'rightDoc', side: 'right', default: 380, min: 280, max: 640 },
};

export const KEY_STEP = 16;
export const KEY_STEP_SHIFT = 48;

export const clampWidth = (spec: PanelSpec, width: number): number =>
  Math.min(spec.max, Math.max(spec.min, Math.round(width)));

export type ResizeInput =
  | { type: 'key'; key: string; shift: boolean }
  | { type: 'drag'; dx: number } // pointer movement since the drag started
  | { type: 'reset' };

/**
 * Next width for a drag `startWidth` (for 'drag') or the current width (for 'key').
 * Arrow keys and dx describe the separator's movement: moving it right grows a left
 * panel and shrinks a right panel.
 */
export function nextWidth(spec: PanelSpec, width: number, input: ResizeInput): number {
  const dir = spec.side === 'left' ? 1 : -1;
  switch (input.type) {
    case 'reset':
      return spec.default;
    case 'drag':
      return clampWidth(spec, width + dir * input.dx);
    case 'key': {
      // Window splitter keys: Home/End to the smallest/largest panel, Enter back to the default (as a double-click).
      if (input.key === 'Home') return spec.min;
      if (input.key === 'End') return spec.max;
      if (input.key === 'Enter') return spec.default;
      if (input.key !== 'ArrowLeft' && input.key !== 'ArrowRight') return width;
      const step = input.shift ? KEY_STEP_SHIFT : KEY_STEP;
      return clampWidth(spec, width + dir * (input.key === 'ArrowRight' ? step : -step));
    }
  }
}

export interface PanelState {
  width: number;
  open: boolean;
}

/** Reads persisted state; anything malformed falls back to the defaults. */
export function parsePanelState(spec: PanelSpec, raw: string | null): PanelState {
  const state: PanelState = { width: spec.default, open: true };
  if (!raw) return state;
  try {
    const parsed = JSON.parse(raw) as Partial<PanelState> | null;
    if (typeof parsed?.width === 'number' && Number.isFinite(parsed.width)) {
      state.width = clampWidth(spec, parsed.width);
    }
    if (typeof parsed?.open === 'boolean') state.open = parsed.open;
  } catch {
    // keep defaults
  }
  return state;
}
