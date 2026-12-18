/**
 * The names of the MDX functions before the syntax was a parameter, kept as aliases.
 */

import { findSyntaxIssue } from '../../conversion/markdown/custom-syntax/issues.js';
import { findSyntaxTokens } from '../../conversion/markdown/custom-syntax/tokens.js';
import { $createSyntaxNode, $isSyntaxNode } from '../../conversion/transformers/syntax-node.js';
import { mdxSyntax } from './index.js';

/**
 * @import { TextEditorSyntaxIssue, TextEditorSyntaxToken } from '#lib/typedefs.js';
 */

/**
 * Find the MDX syntax in the given Markdown; see `findSyntaxTokens()`. A block of `import` and
 * `export` statements has the type `esm`, as it had before `statement` was the generic name.
 * @param {string} markdown Markdown.
 * @returns {{ tokens: (Omit<TextEditorSyntaxToken, 'type'> & {
 * type: TextEditorSyntaxToken['type'] | 'esm' })[], errorIndex?: number }} Tokens.
 * @deprecated Use `findSyntaxTokens()`.
 */
export const findMdxTokens = (markdown) => {
  const { tokens, errorIndex } = findSyntaxTokens(markdown, mdxSyntax);

  return {
    tokens: tokens.map((token) =>
      token.type === 'statement' ? { ...token, type: /** @type {const} */ ('esm') } : token,
    ),
    ...(errorIndex === undefined ? {} : { errorIndex }),
  };
};

/**
 * Find the first problem with the MDX syntax in the given value; see `findSyntaxIssue()`.
 * @param {string} value MDX.
 * @returns {TextEditorSyntaxIssue | undefined} Problem, if any.
 * @deprecated Use `findSyntaxIssue()`.
 */
export const findMdxIssue = (value) => findSyntaxIssue(value, mdxSyntax);

/**
 * Create a node for a piece of MDX syntax; see `$createSyntaxNode()`.
 * @deprecated Use `$createSyntaxNode()`.
 */
export const $createMdxNode = $createSyntaxNode;

/**
 * Check if the given node is a piece of MDX syntax; see `$isSyntaxNode()`.
 * @deprecated Use `$isSyntaxNode()`.
 */
export const $isMdxNode = $isSyntaxNode;
