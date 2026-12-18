/**
 * MDX syntax in the rich text editor: each piece is a text node that can be moved, formatted or
 * removed as a whole, but not edited, and is exported as it was.
 */

import { $getEditor as getEditor, $setState as setState, TextNode } from 'lexical';

import { decodeMdx, encodeMdx, MASKED_MDX_REGEX } from '../markdown/custom-syntax/mask.js';
import { isCodeBlockSource } from '../markdown/custom-syntax/source.js';
import { mdxSyntax } from '../../syntaxes/mdx/syntax.js';
import { findSyntaxTokens } from '../markdown/custom-syntax/tokens.js';
import { CODE_TAB_PLACEHOLDER } from '../placeholder-chars.js';
import { rawSyntaxState } from './raw-syntax.js';

/**
 * @import { EditorConfig, ElementNode, LexicalEditor, LexicalNode, TextFormatType } from 'lexical';
 * @import { TextMatchTransformer, Transformer } from '@lexical/markdown';
 * @import { TextEditorSyntax } from '#lib/typedefs.js';
 */

/**
 * Syntax of each editor, which is MDX unless the editor has been given another one; see
 * {@link $getEditorSyntax}.
 * @type {WeakMap<LexicalEditor, TextEditorSyntax>}
 */
export const editorSyntaxes = new WeakMap();

/**
 * Cache for {@link MdxNode.getTagKind}, as the kind is checked again for each change in the text
 * around the tag. A changed node is a new object.
 * @type {WeakMap<LexicalNode, 'open' | 'close' | undefined>}
 */
const tagKindCache = new WeakMap();
/**
 * Get the syntax of the editor that’s being read or updated. Call this within a read or an update
 * of the editor. Any other editor, or none, has MDX, which is what `$createMdxNode()` has always
 * used.
 * @returns {TextEditorSyntax} Syntax.
 */
const $getEditorSyntax = () => editorSyntaxes.get(getEditor()) ?? mdxSyntax;
/**
 * Whether a Markdown shortcut is running; see {@link runShortcut}.
 */
let isShortcutRunning = false;

/**
 * Run a Markdown shortcut without letting it look into MDX syntax; see {@link MdxNode.hasFormat}.
 * @param {() => void} shortcut Function that runs the shortcut.
 */
export const runShortcut = (shortcut) => {
  isShortcutRunning = true;

  try {
    shortcut();
  } finally {
    isShortcutRunning = false;
  }
};

/**
 * Text node holding the source of a piece of MDX syntax. It’s raw syntax, so the source is exported
 * as is; see `BLOCK_SYNTAX_ESCAPE`.
 */
export class MdxNode extends TextNode {
  /**
   * Get the node type.
   * @returns {string} Type.
   */
  static getType() {
    return 'sui-mdx';
  }

  /**
   * Clone the given node.
   * @param {MdxNode} node Node.
   * @returns {MdxNode} New node.
   */
  static clone(node) {
    return new MdxNode(node.__text, node.__key);
  }

  /**
   * Import JSON, for example when the node is pasted.
   * @param {any} serializedNode Input.
   * @returns {MdxNode} New node.
   */
  static importJSON(serializedNode) {
    return new MdxNode('').updateFromJSON(serializedNode);
  }

  /**
   * Create a DOM node.
   * @param {EditorConfig} config Editor configuration.
   * @param {LexicalEditor} [editor] Editor.
   * @returns {HTMLElement} New element.
   */
  createDOM(config, editor) {
    const element = super.createDOM(config, editor);

    element.classList.add('mdx');
    element.translate = false;
    element.spellcheck = false;
    // Code is always left-to-right
    element.dir = 'ltr';

    return element;
  }

  /**
   * Set the text format, unless the node is a block of `import` and `export` statements or a code
   * block, which can’t have any Markdown syntax around it.
   * @param {Parameters<TextNode['setFormat']>[0]} format Format.
   * @returns {this} Node.
   */
  setFormat(format) {
    return this.isStatement() || isCodeBlockSource(this.getTextContent())
      ? this
      : super.setFormat(format);
  }

  /**
   * Check if the node has the given text format. While a Markdown shortcut is running, the node
   * counts as code, where Lexical doesn’t look for the opening marker, like the `*` in `{a * b}`.
   * @param {TextFormatType} type Format.
   * @returns {boolean} Result.
   */
  hasFormat(type) {
    return (type === 'code' && isShortcutRunning) || super.hasFormat(type);
  }

  /**
   * Check if the node is a statement of the syntax, like a block of `import` and `export`
   * statements in MDX.
   * @returns {boolean} Result.
   */
  isStatement() {
    const text = this.getTextContent();
    const syntax = $getEditorSyntax();

    return syntax.isStatement
      ? syntax.isStatement(text)
      : findSyntaxTokens(text, syntax).tokens[0]?.type === 'statement';
  }

  /**
   * Check if the node is a block of `import` and `export` statements.
   * @returns {boolean} Result.
   * @deprecated Use `isStatement()`.
   */
  isEsm() {
    return this.isStatement();
  }

  /**
   * Get the kind of a tag that has a counterpart.
   * @returns {'open' | 'close' | undefined} Kind, or `undefined` for any other syntax.
   */
  getTagKind() {
    const node = this.getLatest();

    if (!tagKindCache.has(node)) {
      const text = node.getTextContent();
      const { kind, end } = findSyntaxTokens(text, $getEditorSyntax()).tokens[0] ?? {};

      // A whole element can be a piece of syntax as well; see `maskMdx()`
      tagKindCache.set(node, kind !== 'self-closing' && end === text.length ? kind : undefined);
    }

    return tagKindCache.get(node);
  }
}

/**
 * Create a node for a piece of syntax, like a tag, an expression or a statement. The node is
 * exported as the given source, though the lines can be joined or indented to fit in the block it’s
 * in. Call this within an update of a rich text editor with the `mdx` format or a `syntax`. The
 * node is inline, so it goes in a paragraph or another block. Statements need a paragraph of
 * their own at the top level.
 * @param {string} source Source of the syntax, which isn’t checked; see `findSyntaxIssue()`.
 * @returns {MdxNode} Node.
 * @example
 * $getRoot().append($createParagraphNode().append($createSyntaxNode("import A from './a.js'")));
 */
export const $createSyntaxNode = (source) =>
  setState(new MdxNode(source).setMode('token'), rawSyntaxState, source);

/**
 * Check if the given node is a piece of syntax in a rich text editor with the `mdx` format or a
 * `syntax`. Its text content is the source of the syntax.
 * @param {LexicalNode | null | undefined} node Node.
 * @returns {node is MdxNode} Result.
 */
export const $isSyntaxNode = (node) => node instanceof MdxNode;

/**
 * Create a node for a piece of MDX syntax; see {@link $createSyntaxNode}.
 * @deprecated Use `$createSyntaxNode()`.
 */
export const $createMdxNode = $createSyntaxNode;

/**
 * Check if the given node is a piece of MDX syntax; see {@link $isSyntaxNode}.
 * @deprecated Use `$isSyntaxNode()`.
 */
export const $isMdxNode = $isSyntaxNode;

/**
 * Text match transformer that carries the syntax of the editor.
 * @typedef {TextMatchTransformer & { syntax: TextEditorSyntax }} SyntaxTransformer
 */

/**
 * Create the import-only transformer that creates a node for each piece of syntax replaced with
 * `maskMdx()`. It also tells the other transformers that the editor has the syntax; see
 * {@link getTransformerSyntax}.
 * @param {TextEditorSyntax} syntax Syntax.
 * @returns {SyntaxTransformer} Transformer.
 */
export const createSyntaxTransformer = (syntax) => ({
  syntax,
  dependencies: [MdxNode],
  /**
   * Leave the export to `MDX_SYNTAX_ESCAPE`.
   * @returns {null} Nothing.
   */
  export: () => null,
  importRegExp: MASKED_MDX_REGEX,
  // Never used as a shortcut
  regExp: /(?!)/,
  /**
   * Replace the encoded source with a node.
   * @param {TextNode} node Text node with the matched text.
   * @param {RegExpMatchArray} match Match, with the encoded source.
   */
  replace: (node, [, letters]) => {
    // Lexical splits the imported text at each tab, so the tabs are only restored once it’s done;
    // see `removeImportPlaceholders()`
    const source = decodeMdx(letters).replaceAll('\t', CODE_TAB_PLACEHOLDER);

    node.replace($createMdxNode(source).setFormat(node.getFormat()));
  },
  type: 'text-match',
});

/**
 * Export-only transformer that keeps the MDX syntax in a table cell encoded, as the text of a cell
 * goes through some processing, like escaping pipes. The syntax is then restored with
 * `unmaskMdxInTableCell()`.
 * @type {TextMatchTransformer}
 */
export const MDX_TABLE_CELL = {
  dependencies: [MdxNode],
  /**
   * Export a node.
   * @param {LexicalNode} node Node.
   * @param {(node: ElementNode) => string} _exportChildren Function to export the children of an
   * element, unused.
   * @param {(node: TextNode, textContent: string) => string} exportFormat Function to export a text
   * node with its format.
   * @returns {string | null} Encoded source with its format, or `null` for any other node.
   */
  export: (node, _exportChildren, exportFormat) =>
    $isMdxNode(node) ? exportFormat(node, encodeMdx(node.getTextContent())) : null,
  // Never used to import Markdown or as a shortcut
  regExp: /(?!)/,
  type: 'text-match',
};

/**
 * Get the syntax of the editor the given transformers are for, which is the one of the transformer
 * created with {@link createSyntaxTransformer}. The transformer is found by its property, which the
 * other transformers don’t have; see `prepareMarkdown()`.
 * @param {Transformer[]} transformers Transformers.
 * @returns {TextEditorSyntax | undefined} Syntax, or `undefined` if the editor has none.
 */
export const getTransformerSyntax = (transformers) =>
  /** @type {SyntaxTransformer | undefined} */ (
    transformers.find((transformer) => 'syntax' in transformer && transformer.syntax)
  )?.syntax;
