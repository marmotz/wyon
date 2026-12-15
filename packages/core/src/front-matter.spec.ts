import { describe, expect, it } from 'vitest';
import { dumpYaml, normalizeBody, readFrontMatter, writeFrontMatter } from './front-matter';

describe('front matter', () => {
  it('reads data and body', () => {
    const fm = readFrontMatter('---\nid: a\ntags: [x]\n---\nBody\n');
    expect(fm).toEqual({ data: { id: 'a', tags: ['x'] }, body: 'Body\n' });
  });

  it('returns null without front matter, with broken YAML, or when it is not a mapping', () => {
    expect(readFrontMatter('Body only')).toBeNull();
    expect(readFrontMatter('---\n: : :\n  - [\n---\nx')).toBeNull();
    expect(readFrontMatter('---\n- a\n- b\n---\nx')).toBeNull();
  });

  it('writes keys in the given order, skips undefined and never folds long strings', () => {
    const long = 'word '.repeat(60).trim();
    const out = writeFrontMatter({ z: 1, a: long, skipped: undefined, m: ['x', 'y'] }, 'Body\n');
    expect(out.startsWith('---\nz: 1\na: ')).toBe(true);
    expect(out).toContain(long);
    expect(out).not.toContain('skipped');
    expect(out.endsWith('---\nBody\n')).toBe(true);
  });

  it('round-trips data (including awkward strings) and the body byte for byte', () => {
    const data = { id: 'a', title: 'Colon: here', year: '1950', multi: 'line1\nline2', empty: '', yes: 'yes', nested: { k: [1, 2] } };
    const body = '\n  leading blank and  spaces \r\nlast line';
    const fm = readFrontMatter(writeFrontMatter(data, body));
    expect(fm?.data).toEqual(data);
    expect(fm?.body).toBe(body);
  });

  it('is deterministic', () => {
    const data = { id: 'a', list: [{ to: 'b', label: 'x' }] };
    expect(writeFrontMatter(data, 'x\n')).toBe(writeFrontMatter({ ...data }, 'x\n'));
  });

  it('dumps an empty mapping as nothing', () => {
    expect(dumpYaml({})).toBe('');
    expect(dumpYaml({ a: undefined })).toBe('');
  });

  it('normalises a body: LF, one final newline, empty stays empty', () => {
    expect(normalizeBody('a\r\nb\r\n\r\n\r\n')).toBe('a\nb\n');
    expect(normalizeBody('a')).toBe('a\n');
    expect(normalizeBody('\n\n')).toBe('');
    expect(normalizeBody('')).toBe('');
    expect(normalizeBody('  \n')).toBe('  \n');
  });
});
