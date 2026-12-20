import { buildAiGuide } from '@wyon/core';
import { lstat, mkdtemp, readFile, readlink, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { exposeAiGuide } from './agent-guide';

describe('the AI guide files of a project', () => {
  let folder: string;
  let outside: string;
  const guide = buildAiGuide('0.2.0');
  const expose = () => exposeAiGuide(folder, '0.2.0', { platform: 'linux' });
  const read = (name: string) => readFile(join(folder, name), 'utf8');
  const write = (name: string, content: string) => writeFile(join(folder, name), content);
  const isLink = async (name: string) => (await lstat(join(folder, name))).isSymbolicLink();

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'wyon-guide-'));
    outside = await mkdtemp(join(tmpdir(), 'wyon-outside-'));
  });
  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  });

  it('writes AGENTS.md and links CLAUDE.md to it', async () => {
    await expose();
    await expose();
    expect(await read('AGENTS.md')).toBe(guide);
    expect(await readlink(join(folder, 'CLAUDE.md'))).toBe('AGENTS.md');
  });

  it('copies on Windows and when links are not available', async () => {
    await exposeAiGuide(folder, '0.2.0', { platform: 'win32' });
    expect(await isLink('CLAUDE.md')).toBe(false);
    expect(await read('CLAUDE.md')).toBe(guide);

    await rm(join(folder, 'CLAUDE.md'));
    await exposeAiGuide(folder, '0.2.0', { platform: 'linux', link: () => Promise.reject(new Error('no links')) });
    expect(await read('CLAUDE.md')).toBe(guide);
  });

  it('keeps what the author wrote in both files', async () => {
    await write('AGENTS.md', 'Agents rules.\n');
    await write('CLAUDE.md', 'Claude rules.\n');
    await expose();
    expect(await read('AGENTS.md')).toBe(`Agents rules.\n\n${guide}`);
    expect(await read('CLAUDE.md')).toBe(`Claude rules.\n\n${guide}`);
  });

  it('leaves a CLAUDE.md that imports AGENTS.md', async () => {
    await write('CLAUDE.md', '@AGENTS.md\n');
    await expose();
    expect(await read('CLAUDE.md')).toBe('@AGENTS.md\n');
  });

  it('replaces the plain file a synchronisation made of the link', async () => {
    await write('CLAUDE.md', 'AGENTS.md');
    await expose();
    expect(await read('CLAUDE.md')).toBe(guide);
  });

  it('writes through an AGENTS.md linked to CLAUDE.md without breaking the link', async () => {
    await write('CLAUDE.md', 'Claude rules.\n');
    await symlink('CLAUDE.md', join(folder, 'AGENTS.md'));
    await expose();
    expect(await isLink('AGENTS.md')).toBe(true);
    expect(await read('CLAUDE.md')).toBe(`Claude rules.\n\n${guide}`);
  });

  it('writes nothing through a link leading outside the project', async () => {
    await writeFile(join(outside, 'rules.md'), 'Outside.\n');
    await symlink(join(outside, 'rules.md'), join(folder, 'AGENTS.md'));
    await expose();
    expect(await readFile(join(outside, 'rules.md'), 'utf8')).toBe('Outside.\n');
    await expect(lstat(join(folder, 'CLAUDE.md'))).rejects.toThrow();
  });
});
