import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId, chooseOption, fill, selectedValue, textOf, waitFor } from '../../testing/harness';
import { reviewed } from '../../testing/reviewed-project';
import { appendParagraph, stripMarkers } from '../../testing/word-reviewer';
import { Feedback } from './feedback';
import { FeedbackStore } from './feedback-store';

const wait = (ms = 30): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function render(extra?: Parameters<typeof reviewed>[0]) {
  const ctx = await reviewed(extra);
  const fixture = TestBed.createComponent(Feedback);
  await fixture.whenStable();
  const settle = async (): Promise<void> => {
    await wait();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await settle();
  const el = fixture.nativeElement as HTMLElement;
  const store = TestBed.inject(FeedbackStore);
  /** Clicks "Import" and waits for the round to be read (the Word reader loads on first use). */
  const importRound = async (): Promise<void> => {
    byTestId(el, 'import-word').click();
    await waitFor(() => !store.busy());
    await settle();
  };
  return { ...ctx, fixture, el, settle, importRound };
}

const itemOf = (el: HTMLElement, kind: string) => allByTestId(el, 'item').find((i) => i.textContent?.includes(kind))!;

describe('Feedback', () => {
  it('explains how to get feedback while there is none', async () => {
    const { el, importRound } = await render();
    expect(el.querySelector('[data-testid="feedback-empty"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="filters"]')).toBeNull();
    // the export the review started from is kept
    expect(allByTestId(el, 'snapshot')).toHaveLength(1);
  });

  it('imports a Word file: the round, the items and the kept export appear', async () => {
    const { el, settle, importRound } = await render();
    await importRound();
    expect(allByTestId(el, 'round')).toHaveLength(1);
    expect(textOf(el, '[data-testid="round-open"]')).toBe('2 open of 2');
    expect(allByTestId(el, 'item')).toHaveLength(2);
    expect(allByTestId(el, 'snapshot')).toHaveLength(1);
    expect(allByTestId(el, 'author').map((a) => a.dataset['author']).sort()).toEqual(['Alice', 'Bob']);
    expect(el.querySelector('[data-testid="detail"]')).not.toBeNull();
  });

  it('associates the author of a round with a person of the project', async () => {
    const { api, el, settle, importRound } = await render();
    await importRound();
    const bob = allByTestId(el, 'author').find((a) => a.dataset['author'] === 'Bob')!;
    fill(bob.querySelector('[data-testid="author-person"]')!, 'Editor', 'change');
    await settle();
    expect((await api.listFeedbackRounds())[0]!.authors.find((a) => a.name === 'Bob')?.person).toBe('Editor');
    expect(itemOf(el, 'Comment').textContent).toContain('Editor');
  });

  it('filters the list by person, type and status', async () => {
    const { fixture, el, settle, importRound } = await render();
    await importRound();
    await chooseOption(fixture, el, 'filter-person', 'Alice');
    await settle();
    expect(allByTestId(el, 'item')).toHaveLength(1);
    await chooseOption(fixture, el, 'filter-person', '');
    await chooseOption(fixture, el, 'filter-type', 'comment');
    await settle();
    expect(allByTestId(el, 'item')).toHaveLength(1);
    expect(itemOf(el, 'Comment')).toBeTruthy();
    expect(selectedValue(el, 'filter-type')).toBe('comment');
    await chooseOption(fixture, el, 'filter-status', 'accepted');
    await settle();
    expect(el.querySelector('[data-testid="items-empty"]')).not.toBeNull();
  });

  it('shows the passage of a proposal and takes it into the text', async () => {
    const { api, el, text, settle, importRound } = await render();
    await importRound();
    itemOf(el, 'Replacement').click();
    await settle();
    expect(textOf(el, '[data-testid="before"]')).toBe('rain');
    expect(textOf(el, '[data-testid="after"]')).toBe('storm');
    byTestId(el, 'accept').click();
    await settle();
    expect((await api.getText(text.id)).body).toContain('The storm had not stopped');
    expect(itemOf(el, 'Replacement').dataset['status']).toBe('accepted');
    expect(el.querySelector('[data-testid="accept"]')).toBeNull();
    // taking it can be reopened, nothing is final
    expect(el.querySelector('[data-testid="reopen"]')).not.toBeNull();
  });

  it('modifies a proposal before taking it', async () => {
    const { api, el, text, settle, importRound } = await render();
    await importRound();
    itemOf(el, 'Replacement').click();
    await settle();
    byTestId(el, 'modify').click();
    await settle();
    expect(byTestId<HTMLTextAreaElement>(el, 'modify-text').value).toBe('storm');
    fill(byTestId(el, 'modify-text'), 'gale');
    byTestId(el, 'modify-take').click();
    await settle();
    expect((await api.getText(text.id)).body).toContain('The gale had not stopped');
    expect(el.querySelector('[data-testid="modify-text"]')).toBeNull();
  });

  it('warns when the passage cannot be found any more and leaves the text alone', async () => {
    const { api, el, text, settle, importRound } = await render();
    await importRound();
    itemOf(el, 'Replacement').click();
    await settle();
    await api.saveText(text.id, 'Entirely rewritten.\n');
    byTestId(el, 'accept').click();
    await settle();
    expect(el.querySelector('[data-testid="item-conflict"]')).not.toBeNull();
    expect((await api.getText(text.id)).body).toBe('Entirely rewritten.\n');
    byTestId(el, 'refuse').click();
    await settle();
    expect(itemOf(el, 'Replacement').dataset['status']).toBe('refused');
  });

  it('resolves a comment, and replies to it', async () => {
    const { el, settle, importRound } = await render();
    await importRound();
    itemOf(el, 'Comment').click();
    await settle();
    expect(textOf(el, '[data-testid="comment-text"]')).toBe('How long exactly?');
    expect(textOf(el, '[data-testid="anchor"]')).toBe('three days');
    expect(el.querySelector('[data-testid="modify"]')).toBeNull();
    expect(byTestId<HTMLButtonElement>(el, 'reply-send').disabled).toBe(true);
    fill(byTestId(el, 'reply-text'), 'Three, as written.');
    await settle();
    byTestId(el, 'reply-send').click();
    await settle();
    expect(textOf(el, '[data-testid="replies"]')).toContain('Three, as written.');
    expect(byTestId<HTMLTextAreaElement>(el, 'reply-text').value).toBe('');
    byTestId(el, 'resolve').click();
    await settle();
    expect(itemOf(el, 'Comment').dataset['status']).toBe('resolved');
  });

  it('goes to the next and previous item', async () => {
    const { el, settle, importRound } = await render();
    await importRound();
    const first = byTestId(el, 'detail').dataset['item'];
    byTestId(el, 'item-next').click();
    await settle();
    expect(byTestId(el, 'detail').dataset['item']).not.toBe(first);
    byTestId(el, 'item-previous').click();
    await settle();
    expect(byTestId(el, 'detail').dataset['item']).toBe(first);
  });

  it('places an item that found no text, by hand', async () => {
    const { api, fixture, el, text, settle, importRound } = await render(async (zip) => {
      await stripMarkers(zip);
      await appendParagraph(zip, 'A brand new paragraph nobody can find.', 'Alice');
    });
    await importRound();
    expect(el.querySelector('[data-testid="round-unattached"]')).not.toBeNull();
    const lost = allByTestId(el, 'item').find((i) => i.textContent?.includes('brand new paragraph'))!;
    lost.click();
    await settle();
    expect(byTestId<HTMLButtonElement>(el, 'accept').disabled).toBe(true);
    await chooseOption(fixture, el, 'attach-text', text.id);
    byTestId(el, 'attach-button').click();
    await settle();
    expect(el.querySelector('[data-testid="attach"]')).toBeNull();
    const placed = (await api.listFeedback()).find((i) => i.after === 'A brand new paragraph nobody can find.')!;
    expect(placed).toMatchObject({ textId: text.id, how: 'manual' });
  });

  it('deletes a round and a kept export', async () => {
    const { el, settle, importRound } = await render();
    await importRound();
    byTestId(el, 'snapshot-delete').click();
    await settle();
    expect(el.querySelector('[data-testid="snapshots-empty"]')).not.toBeNull();
    byTestId(el, 'round-delete').click();
    await settle();
    expect(el.querySelector('[data-testid="feedback-empty"]')).not.toBeNull();
  });
});
