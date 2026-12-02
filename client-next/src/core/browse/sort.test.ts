import { describe, expect, it } from 'vitest';
import { DEFAULT_SORT, parseSort, sortToOrderBy } from './sort';

describe('sort', () => {
  it('maps the sort value to the API orderBy', () => {
    expect(sortToOrderBy('name:asc', 'files')).toEqual(['name ASC']);
    expect(sortToOrderBy('modified:desc', 'files')).toEqual(['modifiedAt DESC']);
    expect(sortToOrderBy('size:desc', 'files')).toEqual(['sizeInBytes DESC']);
  });
  it('sorts folders by name when the sort is by size', () => {
    expect(sortToOrderBy('size:desc', 'folders')).toEqual(['name DESC']);
    expect(sortToOrderBy('modified:asc', 'folders')).toEqual(['modifiedAt ASC']);
  });
  it('falls back to the default for unknown stored values', () => {
    expect(parseSort('size:asc')).toBe('size:asc');
    expect(parseSort('bogus')).toBe(DEFAULT_SORT);
    expect(parseSort(null)).toBe(DEFAULT_SORT);
  });
});
