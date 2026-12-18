import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { NEW_ID_PLACEHOLDER, blankSheetFile, buildAiDocs } from './ai-docs';
import { checkLoaded } from './consistency';
import { loadProject } from './loader';
import { createMemoryStore } from './memory-store';
import { parseMeta } from './meta';
import { parsePlan } from './plan';
import { parseSheet } from './sheet';
import { SHEET_FIELDS, SHEET_TYPES } from './sheet-types';
import { parseText } from './text';

const OUT = join(import.meta.dirname, '..', '..', '..', 'docs', 'ai');
const docs = buildAiDocs();

function listFiles(dir: string, base = dir): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full, base) : [full.slice(base.length + 1).split(sep).join('/')];
  });
}

/** The fenced blocks of a document, by language. */
function blocks(markdown: string, lang: string): string[] {
  return [...markdown.matchAll(new RegExp('```' + lang + '\\n([\\s\\S]*?)```', 'g'))].map((m) => m[1]!);
}

describe('docs/ai is generated from the code and committed', () => {
  it('matches what the code generates (run `npm run docs:ai -w @wyon/core` to refresh it)', () => {
    if (process.env['UPDATE_AI_DOCS'] === '1') {
      rmSync(OUT, { recursive: true, force: true });
      for (const [path, content] of Object.entries(docs)) {
        mkdirSync(dirname(join(OUT, path)), { recursive: true });
        writeFileSync(join(OUT, path), content);
      }
    }
    expect(listFiles(OUT).sort()).toEqual(Object.keys(docs).sort());
    for (const [path, content] of Object.entries(docs)) {
      expect(readFileSync(join(OUT, path), 'utf8'), path).toBe(content);
    }
  });
});

describe('the sheet templates', () => {
  it.each(SHEET_TYPES)('%s: a blank sheet WYON reads without any issue', (type) => {
    const file = docs[`templates/${type}.md`]!;
    expect(file).toBe(blankSheetFile(type));
    const parsed = parseSheet(file);
    expect('sheet' in parsed).toBe(true);
    if ('sheet' in parsed) {
      expect(parsed.sheet).toMatchObject({ id: NEW_ID_PLACEHOLDER, type, title: 'TITLE', readIssues: [], extra: {} });
    }
  });

  it('give a project with no problem once the placeholders are filled in', async () => {
    const files: Record<string, string> = { 'wyon.yaml': 'format: 1\ntitle: T\nlanguage: fr\n' };
    SHEET_TYPES.forEach((type, i) => {
      files[`fiches/${type}.md`] = docs[`templates/${type}.md`]!.replace(NEW_ID_PLACEHOLDER, `id${i}`);
    });
    const report = checkLoaded(await loadProject(createMemoryStore(files)));
    expect(report.problems).toEqual([]);
  });
});

describe('format.md', () => {
  const format = docs['format.md']!;

  it('lists every field of every type with its exact name', () => {
    for (const type of SHEET_TYPES) {
      const section = format.split(`### \`${type}\``)[1]!.split('\n### ')[0]!;
      for (const field of SHEET_FIELDS[type]) {
        expect(section, `${type}.${field.name}`).toContain(`| \`${field.name}\` |`);
      }
    }
  });

  it('has a text example that WYON reads without issue, with a real non-breaking space', () => {
    const example = blocks(format, 'markdown').find((b) => b.includes('title: The storm'))!;
    const parsed = parseText(example);
    expect('text' in parsed).toBe(true);
    if ('text' in parsed) {
      expect(parsed.text).toMatchObject({ id: 'myg0q7xfvajf', title: 'The storm', date: '2024-03-01', characters: ['02631hz307xj'], readIssues: [] });
      expect(parsed.text.body).toContain('« Viens »');
    }
  });

  it('tells an AI to hand over an idea sheet, not an inbox note', () => {
    const section = format.split('## Inbox')[1]!.split('\n## ')[0]!;
    expect(section).toContain('`idea` sheet');
    expect(section).toContain('templates/idea.md');
    expect(format).not.toContain('waiting to be classified');
    expect(docs['templates/idea.md']).toBeDefined();
  });

  it('has a plan example that WYON reads as written', () => {
    const example = blocks(format, 'yaml').find((b) => b.startsWith('version: 1'))!;
    const plan = parsePlan(example);
    expect(plan.readIssues).toEqual([]);
    expect(plan.items.map((n) => n.kind)).toEqual(['section', 'text']);
  });

  it('has project marker, link and appearance examples WYON reads as written', () => {
    const meta = parseMeta(blocks(format, 'yaml').find((b) => b.startsWith('format:'))!);
    expect(meta).toMatchObject({ title: 'My novel', language: 'fr', readIssues: [] });
    const links = parse(blocks(format, 'yaml').find((b) => b.startsWith('links:'))!) as { links: { to: string; label: string }[] };
    expect(links.links).toEqual([{ to: 'p0ej9y9526xp', label: 'sister of' }]);
    const sheet = parseSheet(`---\nid: a\ntype: place\n${blocks(format, 'yaml').find((b) => b.startsWith('appearances:'))!}---\n`);
    expect('sheet' in sheet && sheet.sheet.appearances).toEqual([{ text: 'myg0q7xfvajf' }, { text: '670xs07bjg52', planned: true }]);
  });
});

describe('the skills', () => {
  const skills = Object.keys(docs).filter((p) => p.startsWith('skills/'));

  it('cover the actions and the four consistency checks of ai-integration.md', () => {
    expect(skills.map((p) => p.split('/')[1]).sort()).toEqual([
      'add-text-to-plan',
      'check-character-physical',
      'check-chronology',
      'check-settings',
      'check-story-consistency',
      'create-blank-sheet',
      'create-link',
      'edit-sheet-fields',
    ]);
  });

  it.each(skills)('%s has a name equal to its folder and a description', (path) => {
    const header = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(docs[path]!);
    expect(header).not.toBeNull();
    expect(header![1]).toBe(path.split('/')[1]);
    expect(header![2]!.length).toBeGreaterThan(20);
  });

  it('consistency skills never edit anything', () => {
    for (const path of skills.filter((p) => p.includes('check-'))) {
      expect(docs[path]).toContain('Do not edit any file');
    }
  });
});

describe('links between the generated files', () => {
  it('all point to a generated file', () => {
    for (const [path, content] of Object.entries(docs)) {
      for (const match of content.matchAll(/\]\(([^)#]+?)(?:#[^)]*)?\)/g)) {
        const target = match[1]!;
        if (/^[a-z]+:/.test(target)) continue;
        const resolved = posix.normalize(posix.join(posix.dirname(path), target));
        const known = resolved.endsWith('/') ? Object.keys(docs).some((p) => p.startsWith(resolved)) : resolved in docs;
        expect(known, `${path} -> ${target}`).toBe(true);
      }
    }
  });
});
