import '../../testing/dom-polyfills';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId, textOf } from '../../testing/harness';
import { reviewed } from '../../testing/reviewed-project';
import { FeedbackStore } from '../feedback/feedback-store';
import { Writing } from './writing';

const routes = [{ path: 'writing/:id', children: [] }, { path: 'writing', children: [] }, { path: 'feedback', children: [] }];

async function render() {
  localStorage.clear();
  const ctx = await reviewed(undefined, { routes });
  await ctx.store.importWord();
  const fixture = TestBed.createComponent(Writing);
  const el = fixture.nativeElement as HTMLElement;
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 3; i++) {
      await new Promise((r) => setTimeout(r, 30));
      fixture.detectChanges();
      await fixture.whenStable();
    }
  };
  fixture.componentRef.setInput('id', ctx.text.id);
  await settle();
  return { ...ctx, el, settle };
}

describe('Writing: reviewer comments', () => {
  it('shows the open comment of a reviewer in the margin, and hides it once resolved', async () => {
    const { el, api, settle } = await render();
    expect(allByTestId(el, 'margin-review')).toHaveLength(1);
    expect(textOf(el, '[data-testid="margin-review"]')).toContain('How long exactly?');
    expect(textOf(el, '[data-testid="margin-go"]')).toContain('Bob');
    byTestId(el, 'margin-resolve').click();
    await settle();
    expect(el.querySelector('[data-testid="margin-review"]')).toBeNull();
    expect((await api.listFeedback({ type: 'comment' }))[0]!.status).toBe('resolved');
  });

  it('opens the comment in the Feedback screen', async () => {
    const { el, settle } = await render();
    byTestId(el, 'margin-open-feedback').click();
    await settle();
    expect(TestBed.inject(Router).url).toBe('/feedback');
    expect(TestBed.inject(FeedbackStore).selectedId()).not.toBeNull();
  });
});
