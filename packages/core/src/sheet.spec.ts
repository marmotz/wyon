import { describe, expect, it } from 'vitest';
import { readFrontMatter } from './front-matter';
import { parseSheet, serializeSheet, type Sheet } from './sheet';

function read(source: string): Sheet {
  const parsed = parseSheet(source);
  if ('error' in parsed) throw new Error(parsed.error);
  return parsed.sheet;
}

const FULL = `---
id: marie
type: character
title: Marie
status: todo
tags:
  - hero
links:
  - to: paul
    label: sister of
appearances:
  - text: t1
    planned: true
role: lead
birthDate: "1950"
identities:
  - firstName: Marie
    nicknames:
      - name: Mimi
        context: family
mood-board: blue
---
Free notes.
`;

describe('parseSheet', () => {
  it('reads the common keys, the type fields, the extra keys and the body', () => {
    const sheet = read(FULL);
    expect(sheet).toMatchObject({
      id: 'marie',
      type: 'character',
      title: 'Marie',
      status: 'todo',
      tags: ['hero'],
      links: [{ to: 'paul', label: 'sister of' }],
      appearances: [{ text: 't1', planned: true }],
      fields: { role: 'lead', birthDate: '1950' },
      extra: { 'mood-board': 'blue' },
      body: 'Free notes.\n',
    });
    expect(sheet.fields['identities']).toEqual([{ firstName: 'Marie', nicknames: [{ name: 'Mimi', context: 'family' }] }]);
    expect(sheet.readIssues).toEqual([]);
  });

  it('accepts a minimal legacy sheet (id only, untyped)', () => {
    const sheet = read('---\nid: a\nlinks: [{to: b}]\n---\nBody');
    expect(sheet).toMatchObject({ id: 'a', type: '', title: '', links: [{ to: 'b' }], body: 'Body' });
  });

  it('is entirely unreadable without front matter or without an id', () => {
    expect(parseSheet('no front matter')).toEqual({ error: 'no readable front matter' });
    expect(parseSheet('---\ntitle: x\n---\n')).toEqual({ error: 'no id' });
    expect(parseSheet('---\nid: ""\n---\n')).toEqual({ error: 'no id' });
  });

  it('keeps unusable values in extra and reports them', () => {
    const sheet = read('---\nid: a\ntype: place\ntags: oops\ntitle: 12\nlinks: [{label: x}, {to: b}]\nappearances: [3, {text: t}]\n---\n');
    expect(sheet.tags).toEqual([]);
    expect(sheet.extra).toMatchObject({ tags: 'oops', title: 12 });
    expect(sheet.links).toEqual([{ to: 'b' }]);
    expect(sheet.appearances).toEqual([{ text: 't' }]);
    expect(sheet.readIssues.map((i) => i.field).sort()).toEqual(['appearances', 'links', 'tags', 'title']);
  });

  it('keeps every key as extra when the type is unknown', () => {
    const sheet = read('---\nid: a\ntype: spaceship\nspeed: 9\n---\n');
    expect(sheet.type).toBe('spaceship');
    expect(sheet.fields).toEqual({});
    expect(sheet.extra).toEqual({ speed: 9 });
  });

  it('reads a bare number as a date string for dates', () => {
    expect(read('---\nid: a\ntype: character\nbirthDate: 1950\n---\n').fields['birthDate']).toBe('1950');
  });
});

describe('serializeSheet (deterministic writing, T40)', () => {
  it('writes the canonical key order and is stable', () => {
    const once = serializeSheet(read(FULL));
    expect(once.split('\n').slice(0, 12)).toEqual([
      '---', 'id: marie', 'type: character', 'title: Marie', 'status: todo', 'tags:', '  - hero', 'links:', '  - to: paul', '    label: sister of', 'appearances:', '  - text: t1',
    ]);
    expect(serializeSheet(read(once))).toBe(once);
  });

  it('puts type fields in registry order whatever the file order', () => {
    const a = serializeSheet(read('---\nid: a\ntype: place\nhistory: h\nplaceType: city\n---\n'));
    const b = serializeSheet(read('---\nid: a\ntype: place\nplaceType: city\nhistory: h\n---\n'));
    expect(a).toBe(b);
    expect(a.indexOf('placeType')).toBeLessThan(a.indexOf('history'));
  });

  it('preserves unknown keys and unusable values through a rewrite (T12)', () => {
    const source = '---\nid: a\ntype: place\ntags: oops\nmystery:\n  deep: [1, 2]\n---\nBody\n';
    const out = serializeSheet(read(source));
    expect(readFrontMatterData(out)).toMatchObject({ id: 'a', tags: 'oops', mystery: { deep: [1, 2] } });
    expect(out.endsWith('---\nBody\n')).toBe(true);
  });

  describe('avatar', () => {
    const withAvatar = (avatar: string): string => `---\nid: marie\ntype: character\n${avatar}\nrole: lead\n---\n`;

    it('reads a color and an image avatar and writes them back between appearances and the fields', () => {
      const color = read(withAvatar('avatar: { color: "#1c7ed6" }'));
      expect(color.avatar).toEqual({ color: '#1c7ed6' });
      expect(color.readIssues).toEqual([]);
      expect(color.extra).toEqual({});
      const image = read(withAvatar('avatar: { image: avatars/marie.png }'));
      expect(image.avatar).toEqual({ image: 'avatars/marie.png' });
      const out = serializeSheet(read('---\nid: marie\ntype: character\nappearances: [t1]\navatar: { color: "#1c7ed6" }\nrole: lead\n---\n'));
      expect(out.indexOf('appearances')).toBeLessThan(out.indexOf('avatar'));
      expect(out.indexOf('avatar')).toBeLessThan(out.indexOf('role'));
      expect(read(out).avatar).toEqual({ color: '#1c7ed6' });
    });

    it.each([
      ['a bad shape', 'avatar: red'],
      ['a color that is not #rrggbb', 'avatar: { color: "#ABCDEF" }'],
      ['both keys', 'avatar: { color: "#1c7ed6", image: avatars/marie.png }'],
      ['an image path of another sheet', 'avatar: { image: avatars/paul.png }'],
      ['an image path outside avatars/', 'avatar: { image: ../marie.png }'],
    ])('ignores %s, reports it and keeps the value in extra', (_name, line) => {
      const sheet = read(withAvatar(line));
      expect(sheet.avatar).toBeUndefined();
      expect(sheet.readIssues.map((i) => i.field)).toEqual(['avatar']);
      expect(sheet.extra).toHaveProperty('avatar');
      expect(readFrontMatterData(serializeSheet(sheet))).toHaveProperty('avatar');
    });

    it('keeps the exact same bytes for a sheet without avatar (T40)', () => {
      const source = serializeSheet(read('---\nid: a\ntype: place\nplaceType: city\n---\nBody\n'));
      expect(source).not.toContain('avatar');
      expect(serializeSheet(read(source))).toBe(source);
    });
  });

  it('leaves the body untouched (CRLF, spaces)', () => {
    const out = serializeSheet(read('---\nid: a\n---\r\nline 1\r\n  line 2 \r\n'));
    expect(out.endsWith('line 1\r\n  line 2 \r\n')).toBe(true);
  });

  it('omits empty lists and untyped/untitled markers', () => {
    expect(serializeSheet({ id: 'a', type: '', title: '', tags: [], links: [], appearances: [], fields: {}, body: '', extra: {}, readIssues: [] })).toBe('---\nid: a\n---\n');
  });

  it('keeps fields the type does not know after a type change, so nothing is lost', () => {
    const sheet = { ...read('---\nid: a\ntype: place\nplaceType: city\n---\n'), type: 'object' };
    const out = serializeSheet(sheet);
    expect(out).toContain('placeType: city');
    expect(read(out).extra).toEqual({ placeType: 'city' });
  });
});

function readFrontMatterData(source: string): Record<string, unknown> | undefined {
  return readFrontMatter(source)?.data;
}
