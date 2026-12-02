import type { Language, Translate } from '../i18n';

const ID = 'data-l10n-id';
const ARGS = 'data-l10n-args';

/**
 * Localisation for the pdf.js viewer component, with the same methods as pdf.js's `L10n`.
 * pdfjs-dist ships no translations (the Fluent files belong to the full pdf.js app), and the
 * component only uses the ids below, so the strings come from the app's own messages.
 * Like pdf.js's DOM localisation, `translate(root)` keeps translating `data-l10n-id` elements
 * under root, also ones added later; `setLanguage` re-translates them all.
 */
export class PdfL10n {
  #roots = new Set<HTMLElement>();
  #observer = new MutationObserver((records) => this.#apply(records));
  #observing = true;
  private language: Language;
  private t: Translate;

  constructor(language: Language, t: Translate) {
    this.language = language;
    this.t = t;
  }

  setLanguage(language: Language, t: Translate) {
    this.language = language;
    this.t = t;
    for (const root of this.#roots) this.#translateTree(root);
  }

  #message(id: string, args: Record<string, unknown>): { attr: string; value: string } | { text: string } | null {
    const v = (name: string) => String(args[name] ?? '');
    switch (id) {
      case 'pdfjs-page-landmark':
        return { attr: 'aria-label', value: this.t('pdfPageLandmark', { page: v('page') }) };
      case 'pdfjs-text-annotation-type':
        return { attr: 'alt', value: this.t('pdfAnnotationType', { type: v('type') }) };
      case 'pdfjs-annotation-date-time-string':
        return {
          text: new Intl.DateTimeFormat(this.language, { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(Number(args.dateObj))),
        };
      default:
        return null; // not used by the viewer component as configured (no editing, no forms)
    }
  }

  #translateElement(el: Element) {
    const id = el.getAttribute(ID);
    if (!id) return;
    let args: Record<string, unknown> = {};
    try {
      args = JSON.parse(el.getAttribute(ARGS) ?? '{}');
    } catch {
      // keep no args
    }
    const message = this.#message(id, args);
    if (!message) return;
    if ('text' in message) el.textContent = message.text;
    else el.setAttribute(message.attr, message.value);
  }

  #translateTree(root: Element) {
    this.#translateElement(root);
    root.querySelectorAll(`[${ID}]`).forEach((el) => this.#translateElement(el));
  }

  #apply(records: MutationRecord[]) {
    for (const r of records) {
      if (r.type === 'attributes') this.#translateElement(r.target as Element);
      else r.addedNodes.forEach((node) => node instanceof Element && this.#translateTree(node));
    }
  }

  #observe() {
    for (const root of this.#roots) {
      this.#observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: [ID, ARGS] });
    }
  }

  getLanguage() {
    return this.language;
  }

  getDirection() {
    return 'ltr';
  }

  async get(ids: string | string[], args: Record<string, unknown> | null = null) {
    const one = (id: string) => {
      const message = this.#message(id, args ?? {});
      return message ? ('text' in message ? message.text : message.value) : '';
    };
    return Array.isArray(ids) ? ids.map(one) : one(ids);
  }

  async translate(element: HTMLElement) {
    this.#roots.add(element);
    this.#translateTree(element);
    if (this.#observing) this.#observe();
  }

  async translateOnce(element: HTMLElement) {
    this.#translateElement(element);
  }

  async destroy() {
    this.#observer.disconnect();
    this.#roots.clear();
  }

  /** pdf.js pauses around DOM changes that need no translation; changes made before still count. */
  pause() {
    this.#apply(this.#observer.takeRecords());
    this.#observer.disconnect();
    this.#observing = false;
  }

  resume() {
    this.#observing = true;
    this.#observe();
  }
}
