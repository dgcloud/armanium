import ReactMarkdown, { type Components } from 'react-markdown';

const SAFE_URL = /^(https?:|mailto:)/i;

/** Only http, https and mailto links; anything else (javascript:, data:, relative) is dropped. */
export const safeUrl = (url: string): string => (SAFE_URL.test(url.trim()) ? url.trim() : '');

// A heading inside a description must not become a heading of the page.
const heading: Components['h1'] = ({ children }) => <p className="md-heading">{children}</p>;

const components: Components = {
  h1: heading, h2: heading, h3: heading, h4: heading, h5: heading, h6: heading,
  a: ({ href, children }) => (href ? <a href={href} rel="noopener noreferrer">{children}</a> : <span>{children}</span>),
  // Images are not loaded from descriptions: their alt text stands in.
  img: ({ alt }) => (alt ? <span>{alt}</span> : null),
};

// For a tooltip, which the keyboard cannot enter: a link there could be neither reached nor followed.
const withoutLinks: Components = { ...components, a: ({ children }) => <span>{children}</span> };

/**
 * A description (cm:description, a site's description) as markdown. Raw HTML is never rendered
 * (react-markdown shows it as text without rehype-raw). `links={false}` shows links as their text.
 */
export function Markdown({ text, links = true }: { text: string; links?: boolean }) {
  return (
    <div className="markdown">
      <ReactMarkdown components={links ? components : withoutLinks} urlTransform={safeUrl}>{text}</ReactMarkdown>
    </div>
  );
}
