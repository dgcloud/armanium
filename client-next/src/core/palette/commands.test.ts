import { describe, expect, it } from 'vitest';
import { filterGroups, isPaletteShortcut, type CommandGroup } from './commands';

const run = () => {};
const groups: CommandGroup[] = [
  { id: 'goto', title: 'Go to', commands: [{ id: 'favourites', label: 'Favourites', run }, { id: 'trashcan', label: 'Trashcan', run }] },
  { id: 'sites', title: 'Sites', commands: [{ id: 'site:s1', label: 'Project Room', keep: true, run }] },
  { id: 'other', title: 'Other', commands: [{ id: 'logout', label: 'Log out', run }] },
];
const contains = (label: string, text: string) => label.toLowerCase().includes(text.toLowerCase());
const ids = (g: CommandGroup[]) => g.map((x) => `${x.id}: ${x.commands.map((c) => c.id).join(' ')}`);

describe('filterGroups', () => {
  it('keeps everything without typed text (blanks count as none)', () => {
    expect(ids(filterGroups(groups, '  ', contains))).toEqual(['goto: favourites trashcan', 'sites: site:s1', 'other: logout']);
  });

  it('keeps the matching commands and those marked keep, and drops empty groups', () => {
    expect(ids(filterGroups(groups, ' TRASH ', contains))).toEqual(['goto: trashcan', 'sites: site:s1']);
  });

  it('can leave nothing', () => {
    expect(filterGroups(groups.filter((g) => g.id !== 'sites'), 'zzz', contains)).toEqual([]);
  });
});

describe('isPaletteShortcut', () => {
  const key = (k: Partial<KeyboardEvent>) => ({ key: 'k', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...k });

  it('is Cmd+K on macOS and Ctrl+K elsewhere', () => {
    expect(isPaletteShortcut(key({ metaKey: true }), true)).toBe(true);
    expect(isPaletteShortcut(key({ ctrlKey: true }), true)).toBe(false);
    expect(isPaletteShortcut(key({ ctrlKey: true }), false)).toBe(true);
    expect(isPaletteShortcut(key({ metaKey: true }), false)).toBe(false);
    expect(isPaletteShortcut(key({ ctrlKey: true, key: 'K' }), false)).toBe(true);
  });

  it('ignores other keys and other modifiers', () => {
    expect(isPaletteShortcut(key({}), false)).toBe(false);
    expect(isPaletteShortcut(key({ ctrlKey: true, key: 'j' }), false)).toBe(false);
    expect(isPaletteShortcut(key({ ctrlKey: true, shiftKey: true }), false)).toBe(false);
    expect(isPaletteShortcut(key({ ctrlKey: true, altKey: true }), false)).toBe(false);
    expect(isPaletteShortcut(key({ ctrlKey: true, metaKey: true }), false)).toBe(false);
  });
});
