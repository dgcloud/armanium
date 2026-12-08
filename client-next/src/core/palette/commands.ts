import type { ReactNode } from 'react';

export interface Command {
  id: string;
  /** What the filter matches and the option's text value. */
  label: string;
  /** Shown instead of `label`, when parts need markup (another language, text for screen readers only). */
  content?: ReactNode;
  /** Kept whatever is typed: matched by the server already, or made from the typed text. */
  keep?: boolean;
  run: () => void;
}

export interface CommandGroup {
  id: 'goto' | 'sites' | 'actions' | 'search' | 'other';
  title: string;
  commands: Command[];
}

/** The commands whose label contains the typed text (as `contains` decides), by group; empty groups are left out. */
export function filterGroups(groups: CommandGroup[], text: string, contains: (label: string, text: string) => boolean): CommandGroup[] {
  const typed = text.trim();
  return groups
    .map((g) => ({ ...g, commands: g.commands.filter((c) => c.keep || !typed || contains(c.label, typed)) }))
    .filter((g) => g.commands.length > 0);
}

type Keys = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>;

/** Cmd+K on macOS, Ctrl+K elsewhere (on macOS Ctrl+K deletes to the end of the line in a text field). */
export const isPaletteShortcut = (e: Keys, mac: boolean): boolean =>
  e.key.toLowerCase() === 'k' && !e.altKey && !e.shiftKey && (mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey);
