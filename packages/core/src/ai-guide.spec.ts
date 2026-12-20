import { describe, expect, it } from 'vitest';
import { buildAiSkills } from './ai-docs';
import { buildAiGuide, withAiGuide } from './ai-guide';

describe('the AI guide of a project', () => {
  it('describes the project and lists every skill', () => {
    const guide = buildAiGuide('0.2.0');
    expect(guide).toContain('plan.yaml');
    for (const path of Object.keys(buildAiSkills())) {
      expect(guide).toContain(`\`${path.split('/')[0]}\``);
    }
  });

  it('is the whole file when there is none, and is not written twice', () => {
    const file = withAiGuide('', '0.2.0')!;
    expect(file).toBe(buildAiGuide('0.2.0'));
    expect(withAiGuide(file, '0.2.0')).toBeNull();
  });

  it('is added after what the author wrote', () => {
    expect(withAiGuide('My rules.\n', '0.2.0')).toBe(`My rules.\n\n${buildAiGuide('0.2.0')}`);
  });

  it('is updated in place without touching the rest', () => {
    const file = `Before\n\n<!-- wyon:start 0.1.0 -->\nold\n<!-- wyon:end -->\n\nAfter\n`;
    expect(withAiGuide(file, '0.2.0')).toBe(`Before\n\n${buildAiGuide('0.2.0')}\nAfter\n`);
  });

  it('is left alone when a newer WYON wrote it or the end marker is gone', () => {
    expect(withAiGuide(buildAiGuide('0.3.0'), '0.2.0')).toBeNull();
    expect(withAiGuide('<!-- wyon:start 0.1.0 -->\nbroken\n', '0.2.0')).toBeNull();
  });
});
