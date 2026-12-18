/**
 * A small syntax like Liquid, to test what a syntax other than MDX gets from the text editor.
 */

/**
 * @import { TextEditorSyntax, TextEditorSyntaxTokenReader } from '#lib/typedefs.js';
 */

/**
 * Names of the Liquid tags that come with an `end` tag.
 */
const PAIRED_TAGS = new Set(['capture', 'case', 'for', 'if', 'unless']);

/**
 * Read the token of the Liquid syntax at the given index.
 * @type {TextEditorSyntaxTokenReader}
 */
const readToken = (text, start, { isBlockStart }) => {
  const opening = text.slice(start, start + 2);
  const closing = { '{%': '%}', '{{': '}}', '{#': '#}' }[opening];

  if (!closing) {
    return null;
  }

  const end = text.indexOf(closing, start + 2);

  if (end === -1) {
    return undefined;
  }

  const source = text.slice(start, end + 2);

  if (isBlockStart && /^\{%-?\s*extends\b/.test(source)) {
    return { type: 'statement', start, end: end + 2 };
  }

  if (opening === '{{') {
    return { type: 'expression', start, end: end + 2 };
  }

  if (opening === '{#') {
    return { type: 'comment', start, end: end + 2 };
  }

  const [, isEnd, name] = /** @type {RegExpMatchArray} */ (source.match(/^\{%-?\s*(end)?(\w+)/));
  const isPaired = PAIRED_TAGS.has(name);

  return {
    type: 'tag',
    start,
    end: end + 2,
    name,
    kind: isPaired ? (isEnd ? 'close' : 'open') : 'self-closing',
  };
};

/**
 * A syntax like Liquid, to test what a syntax other than MDX gets: `{% tag %}` and its `end` tag
 * for the ones in {@link PAIRED_TAGS}, `{% tag %}` alone for the others, `{{ output }}` and
 * `{# comment #}`, and `{% extends %}` for a statement. The HTML is left alone, unlike MDX.
 * @type {TextEditorSyntax}
 */
export const liquidSyntax = {
  name: 'liquid',
  startCharacters: '{',
  escapeCharacters: '{',
  readToken,
  /**
   * Check if the source of a piece of syntax is a statement.
   * @param {string} source Source.
   * @returns {boolean} Result.
   */
  isStatement: (source) => /^\{%-?\s*extends\b/.test(source),
  /**
   * Format a tag as the Liquid code that writes it.
   * @param {string} name Name.
   * @param {'open' | 'close'} kind Kind.
   * @returns {string} Tag.
   */
  formatTag: (name, kind) => (kind === 'close' ? `{% end${name} %}` : `{% ${name} %}`),
  allowSplitTags: true,
};
