import { describe, expect, it } from 'vitest';
import { keepMessages, MAX_MESSAGES } from './messages';

const m = (id: number) => ({ id });

describe('keepMessages', () => {
  it('puts the newest first, whatever order they arrive in', () => {
    expect(keepMessages([m(2), m(1)], [m(3), m(5), m(4)]).map((x) => x.id)).toEqual([5, 4, 3, 2, 1]);
  });

  it('keeps at most ten, dropping the oldest', () => {
    const old = Array.from({ length: MAX_MESSAGES }, (_, i) => m(MAX_MESSAGES - i));
    expect(keepMessages(old, [m(11), m(12)]).map((x) => x.id)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
  });

  it('never holds the same message twice', () => {
    expect(keepMessages([m(1)], [m(1)]).map((x) => x.id)).toEqual([1]);
  });
});
