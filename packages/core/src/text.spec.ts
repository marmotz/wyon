import { describe, expect, it } from 'vitest';
import { readFrontMatter } from './front-matter';
import { parseText, serializeText, type WyonText } from './text';

function read(source: string): WyonText {
  const parsed = parseText(source);
  if ('error' in parsed) throw new Error(parsed.error);
  return parsed.text;
}

const SOURCE = `---
id: t1
title: Chapter one
label: chapter
status: draft
summary: It begins.
objective: Introduce Marie
stakes: Her secret
location: paris
characters:
  - marie
tags:
  - opening
date: 1950
after:
  - t0
same-time:
  - e1
custom: kept
---
Prose.
`;

describe('texts', () => {
  it('reads every header field, including the T17 timeline keys', () => {
    expect(read(SOURCE)).toMatchObject({
      id: 't1',
      title: 'Chapter one',
      label: 'chapter',
      status: 'draft',
      summary: 'It begins.',
      objective: 'Introduce Marie',
      stakes: 'Her secret',
      location: 'paris',
      characters: ['marie'],
      tags: ['opening'],
      date: '1950',
      after: ['t0'],
      before: [],
      sameTime: ['e1'],
      extra: { custom: 'kept' },
      body: 'Prose.\n',
    });
  });

  it('rejects a file without front matter or id', () => {
    expect(parseText('Prose')).toEqual({ error: 'no readable front matter' });
    expect(parseText('---\ntitle: x\n---\n')).toEqual({ error: 'no id' });
  });

  it('reports wrongly typed values and keeps them', () => {
    const text = read('---\nid: t\nsummary: [a]\ncharacters: nope\n---\n');
    expect(text.summary).toBeUndefined();
    expect(text.extra).toMatchObject({ summary: ['a'], characters: 'nope' });
    expect(text.readIssues.map((i) => i.field).sort()).toEqual(['characters', 'summary']);
  });

  it('writes deterministically with same-time under its documented key and round-trips', () => {
    const out = serializeText(read(SOURCE));
    expect(readFrontMatter(out)?.data).toMatchObject({ 'same-time': ['e1'], date: '1950', custom: 'kept' });
    expect(Object.keys(readFrontMatter(out)!.data).slice(0, 4)).toEqual(['id', 'title', 'label', 'status']);
    expect(serializeText(read(out))).toBe(out);
  });

  it('keeps the prose byte for byte', () => {
    const body = '\n# Heading\r\n\r\n  indented  \n';
    expect(read(serializeText({ ...read('---\nid: t\n---\n'), body })).body).toBe(body);
  });

  it('keeps unusable values across a rewrite', () => {
    const out = serializeText(read('---\nid: t\nsummary: [a]\n---\n'));
    expect(readFrontMatter(out)?.data['summary']).toEqual(['a']);
  });
});
