/**
 * Sanitising of the SVG files the Admin App's branding editor accepts, for the logo, the favicon and the partner logos.
 *
 * The file is parsed as XML, cleaned by DOMPurify's SVG profile and serialised as XML again. Whether it is accepted is then decided on that output alone, parsed once more, never on what DOMPurify reports as removed: the output must be one `<svg>` root in the SVG namespace holding only SVG elements, every reference must be a same-document `#id`, and nothing may load or run anything. The output, not the upload, is what is stored.
 */

import DOMPurify from 'isomorphic-dompurify';
import { JSDOM } from 'jsdom';
import type { Config, DOMPurify as Purifier } from 'isomorphic-dompurify';

/**
 * The result of {@link sanitizeSvg}: the sanitised SVG, or a refusal.
 */
export type SanitizeSvgResult = { type: 'ok'; svg: string } | { type: 'unsafe' };

/**
 * Sanitise an uploaded SVG. Scripts, event-handler attributes, `<foreignObject>`, `<style>` and anything DOMPurify's SVG profile does not allow are removed; the result is refused when it still holds a reference other than a same-document `#id`, a `url(` to anything but `#`, a `javascript:` URL, a non-SVG element, or nothing to draw.
 * @param source - The uploaded SVG source.
 * @returns The sanitised SVG to store, or `unsafe`.
 */
export function sanitizeSvg(source: string): SanitizeSvgResult {
  const document = parseSvgDocument(source);
  if (!document) return { type: 'unsafe' };
  const { window, purifier } = svgEnvironment();
  const fragment = purifier.sanitize(document.documentElement, { ...PURIFY_CONFIG, RETURN_DOM_FRAGMENT: true });
  if (!fragment) return { type: 'unsafe' };
  const strayText = [...fragment.childNodes].some(
    (node) => node.nodeType === window.Node.TEXT_NODE && (node.textContent ?? '').trim() !== ''
  );
  if (strayText || fragment.children.length !== 1) return { type: 'unsafe' };
  const svg = new window.XMLSerializer().serializeToString(fragment.children[0]);
  return isSafeSvgOutput(svg) ? { type: 'ok', svg } : { type: 'unsafe' };
}

/**
 * Parse a source as an SVG document: well-formed XML whose root is `<svg>` in the SVG namespace. A source declaring entities is refused unparsed, so no entity expansion takes place.
 * @param source - The SVG source.
 * @returns The document, or `undefined` when the source is not an SVG document.
 */
function parseSvgDocument(source: string): Document | undefined {
  if (/<!ENTITY/i.test(source)) return undefined;
  const document = new (svgEnvironment().window.DOMParser)().parseFromString(source, 'image/svg+xml');
  if (document.getElementsByTagName('parsererror').length > 0) return undefined;
  const root = document.documentElement;
  if (!root || root.localName !== 'svg' || root.namespaceURI !== SVG_NAMESPACE) return undefined;
  return document;
}

let environment: { window: Window & typeof globalThis; purifier: Purifier } | undefined;

/**
 * The DOM window the sanitiser parses and serialises in, and a DOMPurify instance of its own, so that no other caller's hooks or configuration apply. Created on first use.
 */
function svgEnvironment(): { window: Window & typeof globalThis; purifier: Purifier } {
  if (!environment) {
    const { window } = new JSDOM('');
    environment = { window, purifier: DOMPurify(window) };
  }
  return environment;
}

/**
 * DOMPurify's options. The input reaches DOMPurify as an XML-parsed node, so camel-cased SVG names (`viewBox`, `linearGradient`) keep their case while DOMPurify matches its lower-case allowlist against them. `<use>`, which DOMPurify leaves out by default, is allowed because a same-document `<use>` is common in exported logos; the output check refuses any other reference.
 */
const PURIFY_CONFIG: Config = {
  USE_PROFILES: { svg: true, svgFilters: true },
  FORBID_TAGS: ['foreignObject', 'style', 'script'],
  ADD_TAGS: ['use']
};

/**
 * The check the sanitised output must pass, on the output parsed again.
 * @param svg - The serialised output.
 * @returns `true` when the output may be stored.
 */
function isSafeSvgOutput(svg: string): boolean {
  const document = parseSvgDocument(svg);
  if (!document) return false;
  const root = document.documentElement;
  const elements = [...root.getElementsByTagName('*')];
  if (!elements.some((element) => element.parentNode === root && !NON_RENDERING_ELEMENTS.has(element.localName)))
    return false;
  for (const element of [root, ...elements]) {
    if (element.namespaceURI !== SVG_NAMESPACE || FORBIDDEN_ELEMENTS.has(element.localName)) return false;
    for (const attribute of element.attributes) {
      if (attribute.localName.toLowerCase().startsWith('on')) return false;
      if (attribute.localName === 'href' && !attribute.value.startsWith('#')) return false;
      if (attribute.localName === 'style' && /\\|@import|expression\s*\(/i.test(attribute.value)) return false;
      if (!isInertValue(attribute.value)) return false;
    }
  }
  return isInertValue(root.textContent ?? '');
}

/**
 * Whether an attribute value or text loads and runs nothing: no `javascript:` and no `url(` other than `url(#…)`, read with whitespace and control characters removed and case ignored.
 * @param value - The value.
 * @returns `true` for an inert value.
 */
function isInertValue(value: string): boolean {
  // eslint-disable-next-line no-control-regex -- control characters are what this strips
  const normalised = value.replace(/[\s\u0000-\u001f]/g, '').toLowerCase();
  return !normalised.includes('javascript:') && !/url\((?!['"]?#)/.test(normalised);
}

/** Elements the output may never hold, whatever DOMPurify kept. */
const FORBIDDEN_ELEMENTS: ReadonlySet<string> = new Set(['script', 'style', 'foreignObject']);

/** Elements that draw nothing; an `<svg>` holding only these is empty. */
const NON_RENDERING_ELEMENTS: ReadonlySet<string> = new Set(['title', 'desc', 'metadata']);

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/**
 * Whether a source is an SVG document: well-formed XML with an `<svg>` root in the SVG namespace. It says nothing about whether the SVG is safe.
 * @param source - The source to test.
 * @returns `true` for an SVG document.
 */
export function isSvgDocument(source: string): boolean {
  return parseSvgDocument(source) !== undefined;
}
