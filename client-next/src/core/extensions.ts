import type { DocumentAction } from './documentActions';
import type { Messages } from './i18n/en';
import type { Language } from './i18n/languages';

/** Everything a customer fork can register from src/custom/index.ts. */
export interface CustomExtensions {
  /** Overrides for core UI strings, per language. */
  messages: Partial<Record<Language, Partial<Messages>>>;
  /** Extra quick actions in the document panel, shown after the core ones (View, Download). */
  documentActions?: DocumentAction[];
}
