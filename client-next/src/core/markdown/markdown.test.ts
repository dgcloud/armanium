import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Markdown, safeUrl } from './Markdown';
import { plainText, truncate } from './plainText';

const html = (text: string) => renderToStaticMarkup(createElement(Markdown, { text }));

describe('Markdown', () => {
  it('renders emphasis, lists and paragraphs', () => {
    expect(html('Some **bold** and *it*\n\n- one\n- two')).toBe(
      '<div class="markdown"><p>Some <strong>bold</strong> and <em>it</em></p>\n<ul>\n<li>one</li>\n<li>two</li>\n</ul></div>',
    );
  });

  it('shows raw HTML as text, never as elements', () => {
    const out = html('<script>alert(1)</script>\n\n<img src=x onerror="alert(1)"> and <b>bold</b>');
    expect(out).not.toMatch(/<script|<img|<b>/);
    expect(out).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(out).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  });

  it('keeps http, https and mailto links with rel noopener noreferrer; drops others', () => {
    expect(html('[a](https://example.com/x)')).toContain('<a href="https://example.com/x" rel="noopener noreferrer">a</a>');
    expect(html('[m](mailto:a@example.com)')).toContain('<a href="mailto:a@example.com" rel="noopener noreferrer">m</a>');
    for (const bad of ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,x', '/relative', 'vbscript:x']) {
      const out = html(`[click](${bad})`);
      expect(out).not.toContain('<a');
      expect(out).toContain('<span>click</span>');
    }
    // Autolinks and reference links go through the same check.
    expect(html('<javascript:alert(1)>')).not.toContain('href');
    expect(html('[x][r]\n\n[r]: javascript:alert(1)')).not.toContain('href');
  });

  it('maps headings to styled paragraphs, so they never join the page outline', () => {
    const out = html('# Big\n\n###### Small');
    expect(out).not.toMatch(/<h[1-6]/);
    expect(out).toContain('<p class="md-heading">Big</p>');
    expect(out).toContain('<p class="md-heading">Small</p>');
  });

  it('shows the alt text of an image instead of loading it', () => {
    expect(html('![A chart](https://example.com/c.png)')).toBe('<div class="markdown"><p><span>A chart</span></p></div>');
    expect(html('![](https://example.com/c.png)')).toBe('<div class="markdown"><p></p></div>');
  });

  it('safeUrl', () => {
    expect(safeUrl(' https://a.example ')).toBe('https://a.example');
    expect(safeUrl('java\nscript:x')).toBe('');
  });
});

describe('plainText', () => {
  it('drops the markup and keeps the words', () => {
    expect(plainText('# Title\n\nSome **bold**, *it* and `code`.\n\n- one\n- two\n1. three\n> quoted')).toBe(
      'Title Some bold, it and code. one two three quoted',
    );
  });

  it('keeps link and image text', () => {
    expect(plainText('See [the docs](https://example.com) and ![a chart](c.png).')).toBe('See the docs and a chart.');
  });

  it('keeps parentheses inside a link destination out of the text', () => {
    expect(plainText('[link](javascript:alert(1)) after')).toBe('link after');
    expect(plainText('[wiki](https://en.wikipedia.org/wiki/Foo_(bar)) and ![pic](a_(1).png)')).toBe('wiki and pic');
    expect(plainText('(see [docs](https://example.com)) end')).toBe('(see docs) end');
  });

  it('leaves HTML as text (it is shown as text)', () => {
    expect(plainText('<script>x</script>')).toBe('<script>x</script>');
  });

  it('keeps snake_case words and lone asterisks', () => {
    expect(plainText('my_file_name costs 2 * 3')).toBe('my_file_name costs 2 * 3');
  });

  it('empty stays empty', () => {
    expect(plainText('  \n ')).toBe('');
  });
});

describe('truncate', () => {
  it('cuts at a word boundary with an ellipsis', () => {
    expect(truncate('one two three four', 10)).toBe('one two…');
    expect(truncate('short', 10)).toBe('short');
    expect(truncate('abcdefghijklmnop', 10)).toBe('abcdefghij…');
  });
});
