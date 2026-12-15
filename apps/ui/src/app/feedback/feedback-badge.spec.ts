import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ProjectState } from '../core/project/project-state';
import { setupHarness } from '../../testing/harness';
import { FeedbackBadge } from './feedback-badge';
import { createWordDesk } from '../../testing/word-desk';
import { addComment, trackReplace } from '../../testing/word-reviewer';

const wait = (ms = 30): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('FeedbackBadge', () => {
  it('is zero without a project and without feedback', async () => {
    await setupHarness();
    const badge = TestBed.inject(FeedbackBadge);
    await wait();
    expect(badge.open()).toBe(0);
  });

  it('counts the open items of every round and follows the project', async () => {
    const desk = createWordDesk();
    const h = await setupHarness({ project: true, ...desk.options });
    const badge = TestBed.inject(FeedbackBadge);
    await wait();
    expect(badge.open()).toBe(0);
    await desk.review(h.api, async (zip) => {
      await trackReplace(zip, 'rain', 'storm', 'Alice');
      await addComment(zip, 'three days', 'How long exactly?', 'Bob');
    });
    const round = await h.api.importWord();
    expect(round!.open).toBeGreaterThan(0);
    TestBed.inject(ProjectState).touch();
    await wait();
    expect(badge.open()).toBe(round!.open);
    await TestBed.inject(ProjectState).close();
    await wait();
    expect(badge.open()).toBe(0);
  });
});
