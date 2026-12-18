/**
 * Reading and writing the JSX tags of MDX, for editor components written as JSX elements.
 */

import { readAttributes, readSource, writeAttribute } from './attributes.js';
import { escapeText, unescapeText } from './text.js';
import { readToken } from './token.js';

/**
 * @import { TextEditorSyntaxTags } from '#lib/typedefs.js';
 */

/**
 * Read the source of a JSX element: a self-closing tag, or an opening tag and its closing tag.
 * @type {TextEditorSyntaxTags['read']}
 */
const read = (source) => {
  const token = readToken(source, 0, { isBlockStart: true });
  const tag = token?.type === 'tag' ? readSource(source) : undefined;
  const name = token?.name ?? '';
  const attributes = tag ? readAttributes(tag, name) : undefined;

  if (!tag || !attributes) {
    return undefined;
  }

  if (tag === source) {
    return token?.kind === 'self-closing' ? { name, kind: 'self-closing', attributes } : undefined;
  }

  const closingIndex = source.lastIndexOf('</');

  return closingIndex < tag.length
    ? undefined
    : { name, kind: 'open', attributes, content: source.slice(tag.length, closingIndex) };
};

/**
 * Write a JSX element. A string value is an attribute in quotes, `true` one without a value, and
 * any other value an expression, like `{5}`.
 * @type {TextEditorSyntaxTags['write']}
 */
const write = ({ name, attributes, children, inline = false }) => {
  const source = Object.entries(attributes)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => writeAttribute(key, /** @type {any} */ (value)))
    .join('');

  if (!children) {
    return `<${name}${source} />`;
  }

  return inline
    ? `<${name}${source}>${children}</${name}>`
    : `<${name}${source}>\n\n${children}\n\n</${name}>`;
};

/**
 * Tags of MDX.
 * @type {TextEditorSyntaxTags}
 */
export const tags = {
  read,
  write,
  escapeContent: escapeText,
  unescapeContent: unescapeText,
};
