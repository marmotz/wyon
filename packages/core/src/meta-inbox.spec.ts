import { describe, expect, it } from 'vitest';
import { noteExcerpt, noteTitle, parseNote, serializeNote } from './inbox';
import { DEFAULT_PROJECT_STATUSES, FORMAT_VERSION, parseMeta, projectStatuses, serializeMeta } from './meta';
import { freshId, randomId } from './ids';
import { WyonError } from './errors';

describe('wyon.yaml', () => {
  const SOURCE = 'format: 1\ntitle: My novel\nlanguage: en-GB\nfootnotes: end\ntypographyProfile:\n  quotes: english\nsync: later\n';

  it('reads the marker, keeps unknown keys, round-trips', () => {
    const meta = parseMeta(SOURCE)!;
    expect(meta).toMatchObject({ format: 1, title: 'My novel', language: 'en-GB', footnotes: 'end', typographyProfile: { quotes: 'english' }, extra: { sync: 'later' } });
    expect(serializeMeta(meta)).toBe(SOURCE);
  });

  it('applies defaults to a sparse file', () => {
    expect(parseMeta('title: x\n')).toMatchObject({ format: FORMAT_VERSION, title: 'x', language: 'fr' });
    expect(parseMeta('')).toBeNull();
    expect(parseMeta(': [')).toBeNull();
    expect(parseMeta('- a')).toBeNull();
  });

  it('keeps unusable values and reports them', () => {
    const meta = parseMeta('title: [x]\nlanguage: 4\ntypographyProfile: nope\n')!;
    expect(meta.readIssues.map((i) => i.field).sort()).toEqual(['language', 'title', 'typographyProfile']);
    expect(meta.extra).toMatchObject({ title: ['x'], language: 4, typographyProfile: 'nope' });
    expect(serializeMeta(meta)).toContain('typographyProfile: nope');
  });
});

describe('wyon.yaml statuses', () => {
  const WITH = 'format: 1\ntitle: x\nlanguage: fr\nstatuses:\n  - id: todo\n    color: orange\n  - id: review\n    name: In review\n    color: blue\n';

  it('round-trips the ordered statuses', () => {
    const meta = parseMeta(WITH)!;
    expect(meta.statuses).toEqual([
      { id: 'todo', color: 'orange' },
      { id: 'review', name: 'In review', color: 'blue' },
    ]);
    expect(meta.readIssues).toEqual([]);
    expect(serializeMeta(meta)).toBe(WITH);
  });

  it('falls back on the defaults without the key, and does not write them back', () => {
    const meta = parseMeta('format: 1\ntitle: x\nlanguage: fr\n')!;
    expect(meta.statuses).toBeUndefined();
    expect(projectStatuses(meta)).toBe(DEFAULT_PROJECT_STATUSES);
    expect(serializeMeta(meta)).not.toContain('statuses');
  });

  it('reports invalid values and keeps the usable entries', () => {
    const meta = parseMeta('title: x\nstatuses:\n  - nope\n  - id: ""\n    color: red\n  - id: a\n    color: red\n  - id: a\n    color: blue\n  - id: b\n')!;
    expect(meta.statuses).toEqual([
      { id: 'a', color: 'red' },
      { id: 'b', color: 'orange' },
    ]);
    expect(meta.readIssues.map((i) => i.field)).toEqual(['statuses[0]', 'statuses[1]', 'statuses[3]', 'statuses[4]']);
  });

  it('keeps a value that is not a list', () => {
    const meta = parseMeta('title: x\nstatuses: nope\n')!;
    expect(meta.statuses).toBeUndefined();
    expect(meta.readIssues.map((i) => i.field)).toEqual(['statuses']);
    expect(serializeMeta(meta)).toContain('statuses: nope');
  });
});

describe('notes', () => {
  it('derives a title and an excerpt', () => {
    expect(noteTitle('\n\n# A title\nmore')).toBe('A title');
    expect(noteTitle('   \n')).toBe('');
    expect(noteExcerpt('Title\nFirst   line\nsecond')).toBe('First line second');
    expect(noteExcerpt('Only title')).toBe('');
    expect(noteExcerpt(`T\n${'x'.repeat(300)}`, 20)).toHaveLength(20);
  });

  it('round-trips a note, with the trash date and unknown keys', () => {
    const parsed = parseNote('---\nid: n1\ncreated: 2026-12-15T10:00:00.000Z\ndeleted: 2026-12-16T10:00:00.000Z\nmood: calm\n---\nText\n');
    if ('error' in parsed) throw new Error(parsed.error);
    expect(parsed.note).toMatchObject({ id: 'n1', created: '2026-12-15T10:00:00.000Z', deleted: '2026-12-16T10:00:00.000Z', extra: { mood: 'calm' }, body: 'Text\n' });
    const out = serializeNote(parsed.note);
    expect(out).toBe('---\nid: n1\ncreated: 2026-12-15T10:00:00.000Z\ndeleted: 2026-12-16T10:00:00.000Z\nmood: calm\n---\nText\n');
  });

  it('refuses unreadable notes', () => {
    expect(parseNote('plain')).toEqual({ error: 'no readable front matter' });
    expect(parseNote('---\ncreated: x\n---\n')).toEqual({ error: 'no id' });
  });
});

describe('identifiers and errors', () => {
  it('generates random, distinct, readable identifiers', () => {
    const seen = new Set(Array.from({ length: 500 }, randomId));
    expect(seen.size).toBe(500);
    for (const id of seen) expect(id).toMatch(/^[0-9a-hjkmnp-tv-z]{12}$/);
  });

  it('freshId skips taken identifiers and gives up on a stuck generator', () => {
    let n = 0;
    expect(freshId(new Set(['a1', 'a2']), () => `a${++n}`)).toBe('a3');
    expect(() => freshId(new Set(['x']), () => 'x')).toThrow(/free identifier/);
  });

  it('WyonError carries a code', () => {
    const error = new WyonError('not-found', 'nope');
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({ code: 'not-found', message: 'nope', name: 'WyonError' });
  });
});
