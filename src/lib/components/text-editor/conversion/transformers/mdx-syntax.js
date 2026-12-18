/**
 * The MDX syntax of the text editor: the one that reads the tokens, with what the editor needs to
 * escape text that looks like them.
 */

import { mdxSyntax as mdxTokenSyntax } from '../../syntaxes/mdx/syntax.js';
import { escapeMdxText, needsMdxEscape } from '../../syntaxes/mdx/escape.js';

/**
 * @import { TextEditorSyntax, TextEditorSyntaxEscape } from '#lib/typedefs.js';
 */

/**
 * Escape the text of the given node for MDX.
 * @type {TextEditorSyntaxEscape}
 */
const escape = (markdown, node) => escapeMdxText(node, markdown);

/**
 * MDX, as the editor uses it with the `mdx` format.
 * @type {TextEditorSyntax}
 * @see https://mdxjs.com/docs/what-is-mdx/
 */
export const mdxSyntax = {
  ...mdxTokenSyntax,
  needsEscape: needsMdxEscape,
  escape,
  hasHtml: false,
};
