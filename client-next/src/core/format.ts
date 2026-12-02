import type { Language } from './i18n/languages';

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/** Binary units (1 KB = 1024 B), decimal separator by UI language: "1.5 MB" / "1,5 MB". */
export function formatSize(bytes: number | null, language: Language): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return '';
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(value);
  return `${number} ${UNITS[unit]}`;
}

/** Date and time for the UI language, in the viewer's time zone unless `timeZone` is given. */
export function formatDateTime(iso: string | null, language: Language, timeZone?: string): string {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(date);
}

export type FileKind = 'pdf' | 'word' | 'excel' | 'powerpoint' | 'image' | 'generic';

const BY_MIME: [RegExp, FileKind][] = [
  [/^application\/pdf$/, 'pdf'],
  [/^application\/(msword|vnd\.openxmlformats-officedocument\.wordprocessingml|vnd\.ms-word|vnd\.oasis\.opendocument\.text)/, 'word'],
  [/^application\/(vnd\.ms-excel|vnd\.openxmlformats-officedocument\.spreadsheetml|vnd\.oasis\.opendocument\.spreadsheet)/, 'excel'],
  [/^application\/(vnd\.ms-powerpoint|vnd\.openxmlformats-officedocument\.presentationml|vnd\.oasis\.opendocument\.presentation)/, 'powerpoint'],
  [/^image\//, 'image'],
];

/** File-type chip: `kind` picks the CSS class (`chip-<kind>`), `label` is the text on it. */
export function fileChip(mimeType: string | null, name: string): { kind: FileKind; label: string } {
  const kind = BY_MIME.find(([re]) => re.test(mimeType ?? ''))?.[1] ?? 'generic';
  if (kind !== 'generic') return { kind, label: { pdf: 'PDF', word: 'DOC', excel: 'XLS', powerpoint: 'PPT', image: 'IMG' }[kind] };
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '';
  return { kind, label: (ext.slice(0, 4) || 'FILE').toUpperCase() };
}
