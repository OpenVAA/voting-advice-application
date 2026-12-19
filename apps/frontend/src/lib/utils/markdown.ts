import { Marked } from 'marked';
import { sanitizeContentHtml } from './sanitize';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ESCAPES[character]);
}

const marked = new Marked({
  gfm: true,
  breaks: false,
  async: false,
  renderer: {
    heading({ tokens, depth }) {
      const level = Math.min(depth + 1, 4);
      return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`;
    },
    image({ text }) {
      return escapeHtml(text);
    }
  }
});

/**
 * Render a project content text, written in Markdown, to safe HTML for displaying with Svelte `@html`.
 *
 * Headings shift down one level (a `#` becomes an `h2`, because every page owns its `h1`), clamped at `h4`. An image becomes its alt text. Raw HTML in the text is allowed and limited to the same elements. The result always goes through {@link sanitizeContentHtml}.
 * @param text - The Markdown text.
 * @returns Sanitized HTML, or `''` for a missing or empty text.
 */
export function renderMarkdown(text?: string): string {
  if (!text) return '';
  return sanitizeContentHtml(marked.parse(text, { async: false }) as string);
}
