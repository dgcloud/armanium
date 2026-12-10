import type { CategoryPaging, TagPaging } from '@alfresco/js-api';
import { describe, expect, it } from 'vitest';
import { categoryPath, mapCategoryPage } from './categories';
import { mapTagPage, tagsStartingWith } from './tags';

describe('tags', () => {
  it('maps a page of tags as GET /nodes/{id}/tags answers it', () => {
    const res = {
      list: {
        pagination: { count: 2, hasMoreItems: true, totalItems: 120, skipCount: 100, maxItems: 100 },
        entries: [{ entry: { tag: 'project plan', id: '64a8' } }, { entry: { tag: 'q3-report', id: 'f9f9' } }],
      },
    } as TagPaging;
    expect(mapTagPage(res, 100)).toEqual({
      items: [{ id: '64a8', tag: 'project plan' }, { id: 'f9f9', tag: 'q3-report' }], totalItems: 120, hasMoreItems: true, skipCount: 100,
    });
    expect(mapTagPage({} as TagPaging, 0)).toEqual({ items: [], totalItems: 0, hasMoreItems: false, skipCount: 0 });
  });

  it('looks for tags starting with the typed text, lower case, cut before anything that could leave the literal', () => {
    expect(tagsStartingWith('  Proj ')).toBe("(tag MATCHES ('proj*'))");
    expect(tagsStartingWith("o'reilly")).toBe("(tag MATCHES ('o*'))");
    expect(tagsStartingWith('a\\b')).toBe("(tag MATCHES ('a*'))");
    expect(tagsStartingWith('fin*x')).toBe("(tag MATCHES ('fin*'))");
    expect(tagsStartingWith("'x")).toBeNull();
    expect(tagsStartingWith('   ')).toBeNull();
  });
});

describe('categories', () => {
  it('turns the parent path into names and adds the category itself', () => {
    expect(categoryPath('/categories/General/Regions', 'AFRICA')).toEqual(['General', 'Regions', 'AFRICA']);
    expect(categoryPath('/categories', 'General')).toEqual(['General']);
    expect(categoryPath(undefined, 'Regions')).toEqual(['Regions']);
    // Only the leading segment named exactly "categories" goes.
    expect(categoryPath('/categoriesX/A', 'B')).toEqual(['categoriesX', 'A', 'B']);
  });

  it('maps a page of subcategories or links, with paging', () => {
    const res = {
      list: {
        pagination: { count: 1, hasMoreItems: true, totalItems: 30, skipCount: 25, maxItems: 25 },
        entries: [{ entry: { path: '/categories/General/Regions', hasChildren: true, name: 'AFRICA', count: 0, id: '31f3', parentId: '8493' } }],
      },
    } as CategoryPaging;
    expect(mapCategoryPage(res, 25)).toEqual({
      items: [{ id: '31f3', name: 'AFRICA', hasChildren: true, path: ['General', 'Regions', 'AFRICA'] }], totalItems: 30, hasMoreItems: true, skipCount: 25,
    });
    const top = { list: { entries: [{ entry: { hasChildren: false, name: 'Tags', id: 'x', parentId: '-root-' } }] } } as CategoryPaging;
    expect(mapCategoryPage(top, 0)).toEqual({ items: [{ id: 'x', name: 'Tags', hasChildren: false, path: ['Tags'] }], totalItems: 1, hasMoreItems: false, skipCount: 0 });
  });
});
