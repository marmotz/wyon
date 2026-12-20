import { AI_SKILLS_DIR, AI_SKILLS_MANIFEST } from '@wyon/core';
import { lstat, mkdir, mkdtemp, readFile, readlink, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { exposeAiSkills } from './skill-links';

const FILES = ['wyon-one/SKILL.md', 'wyon-one/references/format.md', 'wyon-two/SKILL.md'];

let root: string;
let outside: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'wyon-links-'));
  outside = await mkdtemp(join(tmpdir(), 'wyon-outside-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(outside, { recursive: true, force: true });
});

async function put(path: string, content = path): Promise<void> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), content);
}

/** What an installation leaves in `.agents/skills/`. */
async function install(files: readonly string[] = FILES): Promise<void> {
  for (const file of files) {
    await put(`${AI_SKILLS_DIR}/${file}`);
  }
  await put(AI_SKILLS_MANIFEST, `version: 1.0.0\nfiles:\n${files.map((file) => `  - ${file}\n`).join('')}`);
}

const read = (path: string) => readFile(join(root, path), 'utf8');
const stat = (path: string) => lstat(join(root, path)).catch(() => null);
const source = `${AI_SKILLS_DIR}/wyon-one/SKILL.md`;
/** Windows gives the target of a link back with backslashes. */
const target = async (path: string) => (await readlink(join(root, path))).replaceAll('\\', '/');

describe('exposeAiSkills', () => {
  it('links every skill, relatively, and stays quiet the next time', async () => {
    await install();
    await exposeAiSkills(root, [], { platform: 'linux' });
    await exposeAiSkills(root, FILES, { platform: 'linux' });
    expect(await target('.claude/skills/wyon-one')).toBe('../../.agents/skills/wyon-one');
    expect(await read('.claude/skills/wyon-two/SKILL.md')).toBe(`${AI_SKILLS_DIR}/wyon-two/SKILL.md`);
  });

  it('copies on Windows and removes what is no longer shipped, keeping the files of the author', async () => {
    await install();
    await exposeAiSkills(root, [], { platform: 'win32' });
    expect((await stat('.claude/skills/wyon-one'))?.isDirectory()).toBe(true);
    await put('.claude/skills/wyon-one/notes.md', 'mine');
    await rm(join(root, AI_SKILLS_DIR, 'wyon-one/references/format.md'));
    await rm(join(root, AI_SKILLS_DIR, 'wyon-two/SKILL.md'));
    await install(['wyon-one/SKILL.md']);
    await exposeAiSkills(root, FILES, { platform: 'win32' });
    expect(await stat('.claude/skills/wyon-one/references')).toBeNull();
    expect(await stat('.claude/skills/wyon-two')).toBeNull();
    expect(await stat(`${AI_SKILLS_DIR}/wyon-two`)).toBeNull();
    expect(await stat(`${AI_SKILLS_DIR}/wyon-one/references`)).toBeNull();
    expect(await read('.claude/skills/wyon-one/notes.md')).toBe('mine');
  });

  it('copies when a link cannot be created', async () => {
    await install();
    await exposeAiSkills(root, [], { link: () => Promise.reject(new Error('EPERM')) });
    expect((await stat('.claude/skills/wyon-one'))?.isDirectory()).toBe(true);
    expect(await read('.claude/skills/wyon-one/references/format.md')).toBe(`${AI_SKILLS_DIR}/wyon-one/references/format.md`);
  });

  it('replaces a real folder of a managed skill with the link', async () => {
    await install();
    await put('.claude/skills/wyon-one/SKILL.md', 'stale copy');
    await exposeAiSkills(root, [], { platform: 'linux' });
    expect((await stat('.claude/skills/wyon-one'))?.isSymbolicLink()).toBe(true);
  });

  it('removes the link of a retired skill', async () => {
    await install();
    await exposeAiSkills(root, []);
    await install(['wyon-one/SKILL.md']);
    await exposeAiSkills(root, FILES);
    expect(await stat('.claude/skills/wyon-two')).toBeNull();
  });

  it.each([
    ['.claude/skills', '../.agents/skills'],
    ['.claude/skills/wyon-one', '../../.agents/skills/wyon-one'],
  ])('keeps the source when %s already points to it', async (path, linked) => {
    await install();
    await mkdir(dirname(join(root, path)), { recursive: true });
    await symlink(linked, join(root, path), 'dir');
    for (const platform of ['linux', 'win32'] as const) {
      await exposeAiSkills(root, [], { platform });
    }
    expect(await target(path)).toBe(linked);
    expect(await read(source)).toBe(source);
  });

  it.each(['.claude', '.claude/skills'])('does nothing when %s leads outside the project', async (path) => {
    await install();
    await mkdir(dirname(join(root, path)), { recursive: true });
    await symlink(outside, join(root, path));
    await exposeAiSkills(root, []);
    expect(await lstat(join(outside, 'wyon-one')).catch(() => null)).toBeNull();
    expect(await lstat(join(outside, 'skills')).catch(() => null)).toBeNull();
  });

  it('ignores the skills of the author', async () => {
    await install();
    await put('.claude/skills/mine/SKILL.md', 'mine');
    await put('.claude/skills/wyon-own/SKILL.md', 'mine too');
    await exposeAiSkills(root, FILES);
    expect(await read('.claude/skills/mine/SKILL.md')).toBe('mine');
    expect(await read('.claude/skills/wyon-own/SKILL.md')).toBe('mine too');
  });

  it('does nothing for a folder that does not exist', async () => {
    await expect(exposeAiSkills(join(root, 'missing'), [])).resolves.toBeUndefined();
    expect(await stat('missing')).toBeNull();
  });
});
