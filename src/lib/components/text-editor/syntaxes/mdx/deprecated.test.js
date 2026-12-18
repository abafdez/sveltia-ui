import { describe, expect, it } from 'vitest';

import { findSyntaxIssue } from '#lib/components/text-editor/conversion/markdown/custom-syntax/issues.js';
import { findSyntaxTokens } from '#lib/components/text-editor/conversion/markdown/custom-syntax/tokens.js';
import {
  $createSyntaxNode,
  $isSyntaxNode,
} from '#lib/components/text-editor/conversion/transformers/syntax-node.js';
import { $createMdxNode, $isMdxNode, findMdxIssue, findMdxTokens } from './deprecated.js';
import { mdxSyntax } from './index.js';

describe('the deprecated MDX names', () => {
  it('find the MDX syntax like the functions that take a syntax', () => {
    const markdown = 'import A from "a"\n\n<A>{b}</A>\n\n<C>';

    expect(findMdxTokens(markdown)).toEqual(findSyntaxTokens(markdown, mdxSyntax));
    expect(findMdxIssue(markdown)).toEqual(findSyntaxIssue(markdown, mdxSyntax));
    expect(findMdxIssue(markdown)).toMatchObject({ type: 'unclosed_tag', tag: '<C>' });
  });

  it('are the functions that create and check a syntax node', () => {
    expect($createMdxNode).toBe($createSyntaxNode);
    expect($isMdxNode).toBe($isSyntaxNode);
  });
});
