import DOMPurify from 'isomorphic-dompurify';
import type { Config } from 'isomorphic-dompurify';

/**
 * Sanitize HTML that the application's own texts or a project's administrators supply, for displaying with Svelte `@html`. Text that a contestant can write goes through {@link sanitizeContentHtml} or {@link sanitizeAnswerHtml} instead: this profile keeps images, forms, media and `style` attributes.
 * @param html - Dirty HTML
 * @returns Sanitized HTML
 */
export function sanitizeHtml(html?: string): string {
  if (!html) return '';
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}

const CONTENT_CONFIG: Config = {
  ALLOWED_TAGS: ['h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'a', 'strong', 'em', 'b', 'i', 'br', 'blockquote'],
  ALLOWED_ATTR: ['href', 'lang', 'rel', 'target'],
  // DOMPurify tests the value of every other attribute against `ALLOWED_URI_REGEXP`, which no language code matches.
  ADD_URI_SAFE_ATTR: ['lang'],
  ALLOW_DATA_ATTR: false,
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:|\/(?![/\\])|#)/i
};

function forceLinkAttributes(node: Node): void {
  if (node.nodeName !== 'A') return;
  const link = node as Element;
  link.setAttribute('rel', 'noopener noreferrer');
  if (/^https?:/i.test(link.getAttribute('href') ?? '')) link.setAttribute('target', '_blank');
  else link.removeAttribute('target');
}

/**
 * Sanitize the HTML of a project content text, such as a page body rendered from Markdown, for displaying with Svelte `@html`.
 *
 * Keeps only `h2`-`h4`, `p`, `ul`, `ol`, `li`, `a`, `strong`, `em`, `b`, `i`, `br` and `blockquote`, the attributes `href`, `lang`, `rel` and `target`, and links to `http:`, `https:`, `mailto:`, `tel:`, a root-relative path or a fragment. Every link gets `rel="noopener noreferrer"`; an absolute `http(s)` link opens in a new tab and any other link loses its `target`. A removed element's text is kept.
 *
 * The link rule is a DOMPurify hook that is added for this call only and removed before it returns, so {@link sanitizeHtml} and every other user of the shared instance keep their own behaviour.
 * @param html - Dirty HTML
 * @returns Sanitized HTML
 */
export function sanitizeContentHtml(html?: string): string {
  return sanitizeWithLinkRule(html, CONTENT_CONFIG);
}

function sanitizeWithLinkRule(html: string | undefined, config: Config): string {
  if (!html) return '';
  DOMPurify.addHook('afterSanitizeAttributes', forceLinkAttributes);
  try {
    return DOMPurify.sanitize(html, config) as string;
  } finally {
    DOMPurify.removeHook('afterSanitizeAttributes', forceLinkAttributes);
  }
}

const ANSWER_CONFIG: Config = {
  ALLOWED_TAGS: ['a', 'span', 'img'],
  ALLOWED_ATTR: ['alt', 'class', 'data-dark-src', 'href', 'rel', 'src', 'target'],
  // DOMPurify tests the value of every other attribute against `ALLOWED_URI_REGEXP`.
  ADD_URI_SAFE_ATTR: ['alt', 'class'],
  ALLOW_DATA_ATTR: false,
  ALLOWED_URI_REGEXP: /^(?:https?:|\/(?![/\\]))/i
};

/**
 * Sanitize the markup the application builds around a contestant's answer (tags, links of a link list, the image of an image answer) for displaying with Svelte `@html`.
 *
 * Keeps only `a`, `span` and `img`, the attributes `alt`, `class`, `data-dark-src`, `href`, `rel`, `src` and `target`, and URLs that are `http:`, `https:` or a root-relative path. Links get the same `rel` and `target` as in {@link sanitizeContentHtml}. A removed element's text is kept.
 * @param html - Dirty HTML
 * @returns Sanitized HTML
 */
export function sanitizeAnswerHtml(html?: string): string {
  return sanitizeWithLinkRule(html, ANSWER_CONFIG);
}
