// A link destination: one level of balanced parentheses, as in `(https://x/Foo_(bar))` or `(javascript:f(1))`.
const DEST = String.raw`\((?:[^()]|\([^()]*\))*\)`;
const IMAGE = new RegExp(String.raw`!\[([^\]]*)\]` + DEST, 'g');
const LINK = new RegExp(String.raw`\[([^\]]*)\]` + DEST, 'g');

/**
 * The text of a markdown description without its markup, on one line (for a tooltip or a one-line
 * summary): link and image text kept, heading, list, quote and emphasis markers dropped.
 * shortcut: a line-based approximation, not a markdown parser; nested or unusual markup may leave a marker.
 */
export function plainText(markdown: string): string {
  return markdown
    .replace(IMAGE, '$1')
    .replace(LINK, '$1')
    .replace(/^ {0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+)/gm, '')
    .replace(/^ {0,3}([-*_])(\s*\1){2,}\s*$/gm, '')
    .replace(/(\*\*|__|~~)(.+?)\1/g, '$2')
    .replace(/(^|\W)[*_](\S(?:.*?\S)?)[*_](?=\W|$)/g, '$1$2')
    .replace(/`+([^`]*)`+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** `text` cut at about `max` characters, on a word boundary when there is one, with an ellipsis. */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
