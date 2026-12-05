import { describe, expect, it } from 'vitest';
import { filterByName, folderName, locationText, trashError, uniqueById } from './rules';

const fail = (status: number, briefSummary = '') => ({ status, message: JSON.stringify({ error: { statusCode: status, briefSummary } }) });
const crumbs = (...names: string[]) => names.map((name, i) => ({ id: `id${i}`, name }));

describe('filterByName', () => {
  const items = [{ name: 'Report.pdf' }, { name: 'budget.xlsx' }, { name: 'Annual REPORT 2024.docx' }];
  it('keeps the names that contain the term, in any letter case', () => {
    expect(filterByName(items, 'report').map((i) => i.name)).toEqual(['Report.pdf', 'Annual REPORT 2024.docx']);
    expect(filterByName(items, '.XLSX').map((i) => i.name)).toEqual(['budget.xlsx']);
  });
  it('ignores spaces around the term and keeps everything for an empty one', () => {
    expect(filterByName(items, '  budget ')).toHaveLength(1);
    expect(filterByName(items, ' ')).toBe(items);
    expect(filterByName(items, 'nothing like it')).toEqual([]);
  });
});

describe('locationText', () => {
  it('is the path of the original folder, without the item itself', () => {
    expect(locationText(crumbs('Demo Site', 'Alpha', 'notes.txt'))).toBe('Demo Site / Alpha');
    expect(locationText(crumbs('Demo Site', 'notes.txt'))).toBe('Demo Site');
  });
  it('is empty when the original folder is gone', () => {
    expect(locationText(crumbs('notes.txt'))).toBe('');
    expect(locationText([])).toBe('');
  });
  it('names the folder the item was in', () => {
    expect(folderName(crumbs('Demo Site', 'Alpha', 'notes.txt'))).toBe('Alpha');
    expect(folderName(crumbs('notes.txt'))).toBe('');
  });
});

describe('trashError', () => {
  it('reads 409 as a name taken in the target', () => {
    expect(trashError(fail(409, '11020349 Name already exists in target'))).toBe('conflict');
  });
  it('tells a missing folder from an item that is not in the trashcan by the 404 summary', () => {
    expect(trashError(fail(404, '11020350 Invalid parent id null'))).toBe('noFolder');
    expect(trashError(fail(404, 'Invalid parent id workspace://SpacesStore/abc'))).toBe('noFolder');
    expect(trashError(fail(404, '11020340 The entity with id: abc was not found'))).toBe('gone');
    expect(trashError({ status: 404, message: 'not json' })).toBe('gone');
  });
  it('maps refusals, a dropped connection and the rest', () => {
    expect(trashError(fail(403, 'Permission was denied'))).toBe('forbidden');
    expect(trashError({ error: new Error('Network request failed') })).toBe('network');
    expect(trashError(fail(500))).toBe('failed');
    expect(trashError(fail(409, '11021356 Cannot perform operation since the node (id:1b84) is locked.'))).toBe('failed');
  });
});

describe('uniqueById', () => {
  it('keeps the first occurrence and the order', () => {
    const items = [{ id: 'a', n: 1 }, { id: 'b', n: 2 }, { id: 'a', n: 3 }, { id: 'c', n: 4 }, { id: 'b', n: 5 }];
    expect(uniqueById(items).map((i) => i.n)).toEqual([1, 2, 4]);
  });

  it('leaves a list without repeats as it is', () => {
    expect(uniqueById([])).toEqual([]);
    expect(uniqueById([{ id: 'x' }, { id: 'y' }])).toEqual([{ id: 'x' }, { id: 'y' }]);
  });
});
