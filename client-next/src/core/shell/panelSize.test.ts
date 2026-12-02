import { describe, expect, it } from 'vitest';
import { clampWidth, nextWidth, PANELS, parsePanelState } from './panelSize';

const { left, right, rightDoc } = PANELS;

describe('panel sizes', () => {
  it('uses the specified defaults, minimums and maximums', () => {
    expect([left.default, left.min, left.max]).toEqual([264, 200, 440]);
    expect([right.default, right.min, right.max]).toEqual([360, 280, 600]);
    expect([rightDoc.default, rightDoc.min, rightDoc.max]).toEqual([380, 280, 640]);
  });
});

describe('clampWidth', () => {
  it('clamps to min and max', () => {
    expect(clampWidth(left, 10)).toBe(200);
    expect(clampWidth(left, 9999)).toBe(440);
    expect(clampWidth(left, 300)).toBe(300);
  });
});

describe('nextWidth', () => {
  it('steps 16px per arrow key and 48px with Shift', () => {
    expect(nextWidth(left, 264, { type: 'key', key: 'ArrowRight', shift: false })).toBe(280);
    expect(nextWidth(left, 264, { type: 'key', key: 'ArrowLeft', shift: false })).toBe(248);
    expect(nextWidth(left, 264, { type: 'key', key: 'ArrowRight', shift: true })).toBe(312);
    expect(nextWidth(left, 264, { type: 'key', key: 'ArrowLeft', shift: true })).toBe(216);
  });

  it('inverts the direction for a right panel (separator moves right = panel shrinks)', () => {
    expect(nextWidth(right, 360, { type: 'key', key: 'ArrowRight', shift: false })).toBe(344);
    expect(nextWidth(right, 360, { type: 'key', key: 'ArrowLeft', shift: false })).toBe(376);
    expect(nextWidth(right, 360, { type: 'drag', dx: 40 })).toBe(320);
  });

  it('clamps keyboard and drag results', () => {
    expect(nextWidth(left, 440, { type: 'key', key: 'ArrowRight', shift: true })).toBe(440);
    expect(nextWidth(left, 200, { type: 'key', key: 'ArrowLeft', shift: false })).toBe(200);
    expect(nextWidth(left, 264, { type: 'drag', dx: -500 })).toBe(200);
    expect(nextWidth(rightDoc, 380, { type: 'drag', dx: -500 })).toBe(640);
  });

  it('ignores other keys', () => {
    expect(nextWidth(left, 300, { type: 'key', key: 'ArrowUp', shift: false })).toBe(300);
  });

  it('resets to the default', () => {
    expect(nextWidth(left, 411, { type: 'reset' })).toBe(264);
    expect(nextWidth(rightDoc, 281, { type: 'reset' })).toBe(380);
  });
});

describe('parsePanelState', () => {
  it('falls back to defaults for missing or malformed data', () => {
    expect(parsePanelState(left, null)).toEqual({ width: 264, open: true });
    expect(parsePanelState(left, 'not json')).toEqual({ width: 264, open: true });
    expect(parsePanelState(left, '{"width":"wide","open":"no"}')).toEqual({ width: 264, open: true });
  });

  it('restores and clamps stored values', () => {
    expect(parsePanelState(left, '{"width":300,"open":false}')).toEqual({ width: 300, open: false });
    expect(parsePanelState(left, '{"width":5000}')).toEqual({ width: 440, open: true });
  });
});
