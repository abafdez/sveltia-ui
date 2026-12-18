// @vitest-environment happy-dom

import { $getRoot as getRoot, $createTextNode as createTextNode } from 'lexical';
import { afterEach, describe, expect, it } from 'vitest';

import { createEditor, disposeEditors } from '#lib/test-utils/html-editor.js';
import { findSyntaxTokens } from './markdown/mdx/tokens.js';
import { convertMarkdownToLexical } from './import.js';
import { exportMarkdown } from './update.js';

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
const readToken = (text, start) => {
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
 * `{# comment #}`. The HTML is left alone, unlike MDX.
 * @type {TextEditorSyntax}
 */
const liquidSyntax = {
  name: 'liquid',
  startCharacters: '{',
  escapeCharacters: '{',
  readToken,
};

/**
 * Import the given Markdown to a new editor with the Liquid syntax, and export the content.
 * @param {string} markdown Markdown.
 * @returns {Promise<string | undefined>} Markdown.
 */
const roundTrip = async (markdown) => {
  const { editor, enabledTransformers } = createEditor({
    format: 'markdown',
    syntax: liquidSyntax,
  });

  return convertMarkdownToLexical(editor, markdown, enabledTransformers);
};

/**
 * Create an editor with the given Markdown and the Liquid syntax.
 * @param {string} markdown Markdown.
 * @returns {Promise<{ update: (callback: () => void) => void, getMarkdown: () => string }>} Editor
 * functions to update it and to export the content.
 */
const openEditor = async (markdown) => {
  const { editor, enabledTransformers } = createEditor({
    format: 'markdown',
    syntax: liquidSyntax,
  });

  await convertMarkdownToLexical(editor, markdown, enabledTransformers);

  return {
    /**
     * Update the editor right away.
     * @param {() => void} callback Function to change the content.
     */
    update: (callback) => {
      editor.update(callback, { discrete: true });
    },
    /**
     * Export the content.
     * @returns {string} Markdown.
     */
    getMarkdown: () => editor.read(() => exportMarkdown(enabledTransformers)),
  };
};

afterEach(() => {
  disposeEditors();
});

describe('A syntax other than MDX', () => {
  it('is read by the token finder', () => {
    const markdown = '{% if a %}{{ b }}{% else %}{# c #}{% endif %}\n\n`{{ d }}` \\{{ e }}';

    expect(findSyntaxTokens(markdown, liquidSyntax)).toEqual({
      tokens: [
        { type: 'tag', start: 0, end: 10, name: 'if', kind: 'open' },
        { type: 'expression', start: 10, end: 17 },
        { type: 'tag', start: 17, end: 27, name: 'else', kind: 'self-closing' },
        { type: 'comment', start: 27, end: 34 },
        { type: 'tag', start: 34, end: 45, name: 'if', kind: 'close' },
      ],
    });
    expect(findSyntaxTokens('a {% if', liquidSyntax)).toEqual({ tokens: [], errorIndex: 2 });
  });

  it('is locked and exported as written', async () => {
    const markdown = [
      '{% assign title = page.title | upcase %}',
      '# {{ title }}',
      'Hello, {{   user.name }}! {# a note #}',
      '{% for item in items %}\n\n- {{ item }}\n\n{% endfor %}',
    ].join('\n\n');

    await expect(roundTrip(markdown)).resolves.toBe(markdown);
  });

  it('keeps tags over lines, in quotes, lists and tables', async () => {
    const markdown = [
      '> {% if a %}\n>\n> b\n>\n> {% endif %}',
      '- {% unless c %}d{% endunless %}\n- {{ e |\n    upcase }}',
      '| a | b |\n| --- | --- |\n| {{ c }} | {% if d %}e{% endif %} |',
    ].join('\n\n');

    await expect(roundTrip(markdown)).resolves.toBe(markdown);
  });

  it('nests a tag in itself', async () => {
    const markdown =
      '{% if a %}\n\n{% if b %}\n\n{% for c in d %}\n\n{% for e in f %}\n\ng\n\n{% endfor %}\n\n{% endfor %}\n\n{% endif %}\n\n{% endif %}';

    await expect(roundTrip(markdown)).resolves.toBe(markdown);
  });

  it('leaves the HTML and the statements of MDX alone', async () => {
    const markdown = 'a <b>c</b> {% if d %}e{% endif %}\n\nimport duties don’t fall';

    await expect(roundTrip(markdown)).resolves.toBe(markdown);
  });

  it('escapes typed text that looks like syntax', async () => {
    const { update, getMarkdown } = await openEditor('a');

    update(() => {
      getRoot().selectEnd().insertText(' {{ b }} {% c %} {# d #} {e} <f>');
    });

    expect(getMarkdown()).toBe('a \\{\\{ b }} \\{% c %} \\{# d #} \\{e} \\<f>');
    await expect(roundTrip(getMarkdown())).resolves.toBe(getMarkdown());
  });

  it('reads the kind of a tag with its own syntax, not MDX’s', async () => {
    const source = '**{% if a %}c{% endif %}**\n\n**{% if a %}c{% endif %}**';
    const { update, getMarkdown } = await openEditor(source);

    expect(getMarkdown()).toBe(source);
    update(() => {
      const [first, second] = /** @type {any[]} */ (getRoot().getChildren());

      first.getChildAtIndex(1).selectEnd().insertLineBreak();
      second.getChildAtIndex(1).insertAfter(createTextNode('d'));
    });
    expect(getMarkdown()).toBe('{% if a %}**c**\n{% endif %}\n\n{% if a %}**c**d{% endif %}');
  });
});
