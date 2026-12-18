import { $isAutoLinkNode as isAutoLinkNode, $isLinkNode as isLinkNode } from '@lexical/link';
import { LINK as LEXICAL_LINK } from '@lexical/markdown';
import { $isLineBreakNode as isLineBreakNode, $isTextNode as isTextNode } from 'lexical';

import { unmaskSyntax } from '../markdown/custom-syntax/mask.js';
import { findDestinationTokens } from '../markdown/custom-syntax/tokens.js';
import { WHITESPACE_OR_PUNCTUATION_REGEX } from '../markdown/syntax.js';
import { neutralizePlaceholderReferences } from '../placeholder-chars.js';
import { $getEditorSyntax as getEditorSyntax } from './syntax-node.js';

/**
 * @import { TextMatchTransformer } from '@lexical/markdown';
 * @import { LinkNode } from '@lexical/link';
 * @import { ElementNode, LexicalNode, TextFormatType, TextNode } from 'lexical';
 */

/**
 * Text formats that can be moved out of a link, with the Markdown delimiters Lexical can export
 * for each. Inline code can’t, as it would make the link text code.
 * @type {Partial<Record<TextFormatType, string[]>>}
 */
const FORMAT_DELIMITERS = {
  bold: ['**', '__'],
  italic: ['_', '*'],
  strikethrough: ['~~'],
};

/**
 * Regular expression to match a format delimiter at the start of a string.
 */
const DELIMITER_REGEX = /^(?:\*\*|__|~~|\*|_)/;

/**
 * Get the text of a node as exported: inline code starts and ends with a backtick, even if its text
 * is only whitespace.
 * @param {LexicalNode | null | undefined} node Node.
 * @returns {string} Text.
 */
const getExportedText = (node) =>
  isTextNode(node) && node.hasFormat('code') ? '`' : (node?.getTextContent() ?? '');

/**
 * Get the formats a link can be wrapped with instead of having them in its text, like `**[a](b)**`
 * instead of `[**a**](b)`: the ones every text node in the link has. Lexical puts the delimiters in
 * the link text, so the Markdown would change every time it’s exported. They’re only moved out if
 * the link text is all text with no whitespace at either end, other than in inline code, and the
 * character on either side of the link is whitespace or punctuation, which the delimiters need to
 * open and close emphasis there. If the text next to the link has any of the formats, it must be
 * whitespace, or the delimiters of the link and the text would meet.
 * @param {ElementNode} node Link node.
 * @returns {TextFormatType[]} Formats.
 * @see https://spec.commonmark.org/0.31.2/#left-flanking-delimiter-run
 */
const getOuterFormats = (node) => {
  const children = node.getChildren();

  if (
    !children.length ||
    !children.every((child) => isTextNode(child) && /\S/.test(getExportedText(child))) ||
    /^\s/.test(getExportedText(children[0])) ||
    /\s$/.test(getExportedText(children.at(-1)))
  ) {
    return [];
  }

  const formats = /** @type {TextFormatType[]} */ (Object.keys(FORMAT_DELIMITERS)).filter(
    (format) => children.every((child) => /** @type {TextNode} */ (child).hasFormat(format)),
  );

  /**
   * Check if the given sibling of the link allows the delimiters next to the link.
   * @param {LexicalNode | null} sibling Previous or next sibling.
   * @param {(text: string) => string | undefined} getChar Function to get the character next to
   * the link from the sibling’s text.
   * @returns {boolean} Result.
   */
  const isSeparated = (sibling, getChar) => {
    if (!sibling || isLineBreakNode(sibling)) {
      return true;
    }

    if (!isTextNode(sibling)) {
      return false;
    }

    const char = getChar(getExportedText(sibling)) ?? '';

    // Lexical puts the delimiters of the text inside its whitespace, which keeps them apart
    return formats.some((format) => sibling.hasFormat(format))
      ? /\s/.test(char)
      : WHITESPACE_OR_PUNCTUATION_REGEX.test(char);
  };

  return formats.length &&
    isSeparated(node.getPreviousSibling(), (text) => text.at(-1)) &&
    isSeparated(node.getNextSibling(), (text) => text[0])
    ? formats
    : [];
};

/**
 * Remove the given formats’ delimiters from either end of the exported link text, where Lexical
 * puts them when every text node in the link has the formats.
 * @param {string} markdown Exported link text.
 * @param {TextFormatType[]} formats Formats.
 * @returns {{ text: string, delimiters: string } | undefined} The text without the delimiters, and
 * the opening delimiters, or `undefined` if the text doesn’t start and end with them.
 */
const stripDelimiters = (markdown, formats) => {
  const remaining = [...formats];
  let delimiters = '';

  while (remaining.length) {
    const [delimiter] = markdown.slice(delimiters.length).match(DELIMITER_REGEX) ?? [];

    const index = remaining.findIndex((format) =>
      FORMAT_DELIMITERS[format]?.includes(delimiter ?? ''),
    );

    if (!delimiter || index === -1) {
      return undefined;
    }

    remaining.splice(index, 1);
    delimiters += delimiter;
  }

  const closing = [...delimiters].reverse().join('');

  if (markdown.length < delimiters.length * 2 || !markdown.endsWith(closing)) {
    return undefined;
  }

  return { text: markdown.slice(delimiters.length, -closing.length), delimiters };
};

/**
 * Export the link with the given URL, which has syntax, as it is: the URL is the destination as
 * written, which Lexical would escape, and wrap in angle brackets if it has whitespace.
 * @param {LinkNode} node Link node.
 * @param {(node: ElementNode) => string} exportChildren Function to export the children of an
 * element.
 * @returns {string | undefined} Markdown, or `undefined` if the URL has no syntax.
 */
const exportLinkWithSyntax = (node, exportChildren) => {
  const syntax = getEditorSyntax();
  const url = node.getURL();

  if (!syntax || isAutoLinkNode(node) || !findDestinationTokens(url, syntax).length) {
    return undefined;
  }

  const title = node.getTitle();

  return `[${exportChildren(node)}](${url}${title ? ` "${title.replace(/[\\"]/g, '\\$&')}"` : ''})`;
};

/**
 * Restore the syntax in the destination of a link, which a syntax that reads it hides like any
 * other. It’s given to Lexical in a form that it reads back as it is, though it decodes the escapes
 * and the references to characters in it, which are part of the syntax.
 * @param {string[]} destination Parts of the destination from the match: the URL in angle
 * brackets, the URL without them, and the titles.
 * @returns {string[]} Parts with the URL as it was written, which is never in angle brackets.
 */
const restoreDestination = ([pointyUrl, rawUrl, ...titles]) => {
  const url = pointyUrl === undefined ? rawUrl : `<${pointyUrl}>`;
  const source = url && unmaskSyntax(url);

  return source === url
    ? [pointyUrl, rawUrl, ...titles]
    : [/** @type {any} */ (undefined), source.replace(/[\\&]/g, '\\$&'), ...titles];
};

/**
 * Link transformer that exports the formats of the whole link text outside the link, where they’re
 * imported from; see `getOuterFormats()`. The rest is Lexical’s.
 * @type {TextMatchTransformer}
 */
export const LINK = {
  ...LEXICAL_LINK,
  /**
   * Export a link node.
   * @param {LexicalNode} node Node.
   * @param {(node: ElementNode) => string} exportChildren Function to export the children of an
   * element.
   * @param {(node: TextNode, textContent: string) => string} exportFormat Function to export a text
   * node with its format.
   * @returns {string | null} Markdown, or `null` to leave the node to the other transformers.
   */
  export: (node, exportChildren, exportFormat) => {
    const formats = isLinkNode(node) ? getOuterFormats(node) : [];
    /** @type {string | undefined} */
    let delimiters;

    /**
     * Export the children of the link without the delimiters of the formats exported outside it.
     * @param {ElementNode} linkNode Link node.
     * @returns {string} Markdown.
     */
    const exportLinkChildren = (linkNode) => {
      const text = exportChildren(linkNode);
      const stripped = formats.length ? stripDelimiters(text, formats) : undefined;

      delimiters = stripped?.delimiters;

      return stripped?.text ?? text;
    };

    const markdown =
      (isLinkNode(node) ? exportLinkWithSyntax(node, exportLinkChildren) : undefined) ??
      LEXICAL_LINK.export?.(node, exportLinkChildren, exportFormat);

    return markdown && delimiters
      ? `${delimiters}${markdown}${[...delimiters].reverse().join('')}`
      : (markdown ?? null);
  },
  /**
   * Import a link. The syntax in the destination, which a syntax that reads it hides like any
   * other, is restored: it’s the URL as written, like `{{< ref "a.md" >}}`.
   * @param {TextNode} node Text node with the matched text.
   * @param {RegExpMatchArray} match Match, with the URL and the title.
   * @returns {void | TextNode} Text node Lexical goes on with, if any.
   */
  replace: (node, match) => {
    const [text, linkText, ...destination] = match;

    return LEXICAL_LINK.replace?.(
      node,
      /** @type {RegExpMatchArray} */ (
        Object.assign(
          [
            text,
            linkText,
            ...restoreDestination(
              destination.map((part) => part && neutralizePlaceholderReferences(part)),
            ),
          ],
          { index: match.index, input: match.input },
        )
      ),
    );
  },
};
