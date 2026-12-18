// @vitest-environment happy-dom

import { $getRoot as getRoot } from 'lexical';
import { afterEach, describe, expect, it } from 'vitest';

import { createEditor, disposeEditors } from '#lib/test-utils/html-editor.js';
import { convertMarkdownToLexical } from '#lib/components/text-editor/conversion/import.js';

import { findSyntaxIssue } from '#lib/components/text-editor/conversion/markdown/custom-syntax/issues.js';
import { findSyntaxTokens } from '#lib/components/text-editor/conversion/markdown/custom-syntax/tokens.js';
import {
  $createSyntaxNode,
  $isSyntaxNode,
} from '#lib/components/text-editor/conversion/transformers/syntax-node.js';
import { $createMdxNode, $isMdxNode, findMdxIssue, findMdxTokens } from './deprecated.js';
import { mdxSyntax } from './index.js';

afterEach(() => {
  disposeEditors();
});

describe('the deprecated MDX names', () => {
  it('find the MDX syntax like the functions that take a syntax', () => {
    const markdown = 'import A from "a"\n\n<A>{b}</A>\n\n<C>';

    expect(findMdxTokens(markdown).tokens.slice(1)).toEqual(
      findSyntaxTokens(markdown, mdxSyntax).tokens.slice(1),
    );
    expect(findMdxIssue(markdown)).toEqual(findSyntaxIssue(markdown, mdxSyntax));
    expect(findMdxIssue(markdown)).toMatchObject({ type: 'unclosed_tag', tag: '<C>' });
  });

  it('are the functions that create and check a syntax node', () => {
    expect($createMdxNode).toBe($createSyntaxNode);
    expect($isMdxNode).toBe($isSyntaxNode);
  });

  it('find the tokens as MDX in 5.11 did, with the type `esm` for statements', () => {
    expect(
      findMdxTokens('import a from "a"\n\n<A.b c="d">{e}<f/></A.b><>{/* g */}</><!-- h -->'),
    ).toEqual({
      tokens: [
        { type: 'esm', start: 0, end: 17 },
        { type: 'tag', start: 19, end: 30, name: 'A.b', kind: 'open' },
        { type: 'expression', start: 30, end: 33 },
        { type: 'tag', start: 33, end: 37, name: 'f', kind: 'self-closing' },
        { type: 'tag', start: 37, end: 43, name: 'A.b', kind: 'close' },
        { type: 'tag', start: 43, end: 45, name: '', kind: 'open' },
        { type: 'comment', start: 45, end: 54 },
        { type: 'tag', start: 54, end: 57, name: '', kind: 'close' },
        { type: 'comment', start: 57, end: 67 },
      ],
    });
    expect(findMdxTokens('a {b')).toEqual({ tokens: [], errorIndex: 2 });
    expect(findMdxTokens('a {b}')).toEqual({
      tokens: [{ type: 'expression', start: 2, end: 5 }],
    });
  });

  it('find the issues as MDX in 5.11 did', () => {
    expect(findMdxIssue('<A>b</A>')).toBeUndefined();
    expect(findMdxIssue('</A>')).toEqual({ type: 'unopened_tag', line: 1, tag: '</A>' });
    expect(findMdxIssue('a\n\n<A>')).toEqual({ type: 'unclosed_tag', line: 3, tag: '<A>' });
    expect(findMdxIssue('a {b')).toEqual({ type: 'unreadable', line: 1 });
  });

  it('keep `isEsm()` on the node, which is `isStatement()`', async () => {
    const { editor, enabledTransformers } = createEditor({ format: 'mdx' });

    await convertMarkdownToLexical(editor, 'import a from "a"\n\n<A>b</A>', enabledTransformers);

    expect(
      editor.read(() =>
        getRoot()
          .getAllTextNodes()
          .filter((node) => $isMdxNode(node))
          .map((node) => /** @type {any} */ (node).isEsm()),
      ),
    ).toEqual([true, false, false]);
  });
});
