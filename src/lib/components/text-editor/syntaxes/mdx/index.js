/**
 * The MDX syntax, the one built into the text editor: the tokens of MDX, the escaping of text that
 * looks like them, and the tags of editor components.
 */

import { escapeMdxText, needsMdxEscape } from './escape.js';
import { tags } from './tags.js';
import { isStatement, readToken } from './token.js';

/**
 * @import { TextEditorSyntax, TextEditorSyntaxEscape } from '#lib/typedefs.js';
 */

/**
 * Escape the text of the given node for MDX.
 * @type {TextEditorSyntaxEscape}
 */
const escape = (markdown, node) => escapeMdxText(node, markdown);

/**
 * MDX: `import` and `export` statements, expressions, comments and JSX tags. The editor uses it
 * with the `mdx` format.
 * @type {TextEditorSyntax}
 * @see https://mdxjs.com/docs/what-is-mdx/
 */
export const mdxSyntax = {
  name: 'mdx',
  label: 'MDX',
  startCharacters: '<{',
  readToken,
  isStatement,
  needsEscape: needsMdxEscape,
  escape,
  hasHtml: false,
  tags,
};
