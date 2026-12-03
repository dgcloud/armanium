import type { InfiniteData } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import type { AppNode, Page } from '../api/nodes';
import { isAtOrBelow, mapPages, pagesContain, removeFromPages, renamed } from './cache';

const node = (id: string, path: string[] = []): AppNode =>
  ({ id, name: id, pathElements: path.map((p) => ({ id: p, name: p.toUpperCase() })) }) as AppNode;
const pages = (...lists: AppNode[][]): InfiniteData<Page<AppNode>> => ({
  pages: lists.map((items, i) => ({ items, totalItems: 4, hasMoreItems: i < lists.length - 1, skipCount: i * 2 })),
  pageParams: lists.map((_, i) => i * 2),
});

describe('renamed', () => {
  it('renames the node itself', () => {
    expect(renamed(node('a', ['root']), 'a', 'new')).toEqual({ ...node('a', ['root']), name: 'new' });
  });
  it('renames the element of a descendant path, keeping the rest', () => {
    const d = renamed(node('d', ['root', 'a', 'b']), 'a', 'new');
    expect(d.name).toBe('d');
    expect(d.pathElements.map((e) => e.name)).toEqual(['ROOT', 'new', 'B']);
  });
  it('returns an unrelated node unchanged', () => {
    const n = node('x', ['root']);
    expect(renamed(n, 'a', 'new')).toBe(n);
  });
});

describe('isAtOrBelow', () => {
  it('is the node or a descendant', () => {
    expect(isAtOrBelow(node('a'), 'a')).toBe(true);
    expect(isAtOrBelow(node('d', ['a', 'b']), 'a')).toBe(true);
    expect(isAtOrBelow(node('x', ['b']), 'a')).toBe(false);
  });
});

describe('pages', () => {
  const data = pages([node('a'), node('b')], [node('c'), node('d')]);

  it('pagesContain finds an item on any page', () => {
    expect(pagesContain(data, 'c')).toBe(true);
    expect(pagesContain(data, 'z')).toBe(false);
    expect(pagesContain(undefined, 'a')).toBe(false);
  });

  it('mapPages maps every item and keeps the object when nothing changed', () => {
    expect(mapPages(data, (n) => n)).toBe(data);
    const next = mapPages(data, (n) => renamed(n, 'c', 'see'));
    expect(next).not.toBe(data);
    expect(next.pages[1].items[0].name).toBe('see');
    expect(next.pages[0].items).toEqual(data.pages[0].items);
    expect(next.pageParams).toBe(data.pageParams);
  });

  it('removeFromPages drops the item and counts one less', () => {
    const next = removeFromPages(data, 'b');
    expect(next.pages.map((p) => p.items.map((n) => n.id))).toEqual([['a'], ['c', 'd']]);
    expect(next.pages.map((p) => p.totalItems)).toEqual([3, 3]);
    expect(removeFromPages(data, 'z')).toBe(data);
  });
});
