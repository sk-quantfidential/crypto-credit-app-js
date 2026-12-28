/** GUI-03 Clear digits (TSE ui_screen_api_specification_standard.md v1.5.0 §6): set once, bypassed nowhere. */

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';

const SRC = path.join(__dirname, '../../../src');
const read = (file: string) => readFileSync(path.join(SRC, file), 'utf8');

describe('GUI-03 Clear digits', () => {
  it('limits the digit font to 0 to 9 and loads it for the whole page', () => {
    const layout = read('app/layout.tsx');
    expect(layout).toContain("{ prop: 'unicode-range', value: 'U+30-39' }");
    expect(layout).toMatch(/<html [^>]*\$\{digits\.variable\}/);
  });

  it('puts the digit font first in every font style', () => {
    const css = read('app/globals.css');
    const stacks = [...css.matchAll(/--font-(?:sans|mono): ([^;]+);/g)].map((m) => m[1]);
    expect(stacks).toHaveLength(2);
    for (const stack of stacks) expect(stack).toMatch(/^var\(--font-digits\), /);
    for (const [, family] of css.matchAll(/font-family: ([^;]+);/g)) expect(family).toMatch(/^var\(--font-(sans|mono)\)$/);
  });

  it('nothing else names a font of its own', () => {
    const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
      (f) => /\.(tsx?|css)$/.test(f) && !['app/layout.tsx', 'app/globals.css'].includes(f),
    );
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) expect([file, /fontFamily|font-family|\bfont: |font-\[|font-serif/.test(read(file))]).toEqual([file, false]);
  });
});
