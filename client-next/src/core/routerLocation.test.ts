import { describe, expect, it } from 'vitest';
import { appHref, isAtHref } from './routerLocation';

const at = (pathname: string, search = '', hash = '') => ({ pathname, search, hash });

describe('isAtHref', () => {
  it('matches at the root base', () => {
    expect(isAtHref('/', at('/'))).toBe(true);
    expect(isAtHref('/browse/lib', at('/browse/lib'))).toBe(true);
  });
  it('matches the landing route under a sub-path, with and without trailing slash', () => {
    expect(isAtHref('/client', at('/client/'))).toBe(true);
    expect(isAtHref('/client', at('/client'))).toBe(true);
    expect(isAtHref('/a/b', at('/a/b/'))).toBe(true);
  });
  it('compares query and hash too', () => {
    expect(isAtHref('/client?x=1#top', at('/client/', '?x=1', '#top'))).toBe(true);
    expect(isAtHref('/client?x=1', at('/client/', '?x=2'))).toBe(false);
    expect(isAtHref('/client#top', at('/client/', '', '#end'))).toBe(false);
    expect(isAtHref('/client', at('/client/', '?x=1'))).toBe(false);
  });
  it('is false for a different path', () => {
    expect(isAtHref('/client', at('/client/search', '?q=a'))).toBe(false);
    expect(isAtHref('/', at('/search'))).toBe(false);
  });
  it('is false for a path that only shares a prefix', () => {
    expect(isAtHref('/client', at('/client-other/'))).toBe(false);
    expect(isAtHref('/client', at('/client/browse/lib'))).toBe(false);
  });
});

describe('appHref', () => {
  it('puts a route under the base path <base href> names', () => {
    expect(appHref('/edit/1', 'http://host/')).toBe('/edit/1');
    expect(appHref('/edit/1', 'http://host/client/')).toBe('/client/edit/1');
    expect(appHref('/edit/1', 'http://host/a/b/')).toBe('/a/b/edit/1');
  });
});
