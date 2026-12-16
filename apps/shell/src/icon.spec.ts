import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const buildDir = join(__dirname, '..', 'build');

describe('application icon', () => {
  const png = readFileSync(join(buildDir, 'icon.png'));

  it('is a PNG of at least 512x512 pixels (the size electron-builder needs for every platform)', () => {
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(png.readUInt32BE(16)).toBeGreaterThanOrEqual(512);
    expect(png.readUInt32BE(20)).toBeGreaterThanOrEqual(512);
  });

  it('is square', () => {
    expect(png.readUInt32BE(16)).toBe(png.readUInt32BE(20));
  });

  it('has an SVG source next to it', () => {
    expect(readFileSync(join(buildDir, 'icon.svg'), 'utf8')).toContain('<svg');
  });
});
