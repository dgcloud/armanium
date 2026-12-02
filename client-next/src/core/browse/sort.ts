import type { ChildKind } from '../api/nodes';

export const SORT_FIELDS = ['name', 'modified', 'size'] as const;
export type SortField = (typeof SORT_FIELDS)[number];
export type SortDir = 'asc' | 'desc';
/** Stored and used as the `<select>` value, e.g. `modified:desc`. */
export type SortValue = `${SortField}:${SortDir}`;

export const DEFAULT_SORT: SortValue = 'name:asc';
export const SORT_VALUES: SortValue[] = SORT_FIELDS.flatMap((f) => [`${f}:asc` as const, `${f}:desc` as const]);

export const parseSort = (raw: string | null): SortValue => (SORT_VALUES.includes(raw as SortValue) ? (raw as SortValue) : DEFAULT_SORT);

// `sizeInBytes` is what the server sorts by; it silently ignores unknown fields such as `content.sizeInBytes`.
const API_FIELD: Record<SortField, string> = { name: 'name', modified: 'modifiedAt', size: 'sizeInBytes' };

/** Alfresco `orderBy` for a list of folders or files. Folders have no size, so they fall back to name. */
export function sortToOrderBy(value: SortValue, kind: ChildKind): string[] {
  const [field, dir] = value.split(':') as [SortField, SortDir];
  const apiField = kind === 'folders' && field === 'size' ? 'name' : API_FIELD[field];
  return [`${apiField} ${dir.toUpperCase()}`];
}
