import { TestBed } from '@angular/core/testing';
import type { WyonApi } from '@wyon/core';
import { FeedbackStore } from '../app/feedback/feedback-store';
import { setupHarness, type HarnessOptions } from './harness';
import { createWordDesk } from './word-desk';
import { addComment, trackReplace, type JSZip } from './word-reviewer';

/**
 * The demo project, exported to Word and reviewed there: Alice replaces "rain" with "storm", Bob comments on
 * "three days". `extra` adds more annotations. The reviewed file waits behind the import dialog.
 */
export async function reviewed(extra?: (zip: JSZip) => Promise<void>, harness: Pick<HarnessOptions, 'providers' | 'routes'> = {}) {
  const desk = createWordDesk();
  const h = await setupHarness({ project: true, ...desk.options, ...harness });
  const api = h.api as WyonApi;
  const text = (await api.listTexts())[0]!;
  await desk.review(api, async (zip) => {
    await trackReplace(zip, 'rain', 'storm', 'Alice');
    await addComment(zip, 'three days', 'How long exactly?', 'Bob');
    await extra?.(zip);
  });
  return { api, desk, text, store: TestBed.inject(FeedbackStore) };
}
