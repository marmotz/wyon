import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { addComment, appendParagraph, load, save, silentReplace, stripMarkers, trackInsert, trackReplace } from '../../exchange/test/reviewer-sim';
import { bookProject, HARBOUR } from '../test/support';

/** A project, its Word export, and the file the reviewers send back. */
async function reviewedProject(extra?: (zip: JSZip) => Promise<void>) {
  const project = await bookProject();
  const { content, exportId } = await project.service.buildExport({ format: 'docx' });
  const zip = await load(content as Uint8Array);
  await trackReplace(zip, 'old lighthouse', 'ancient lighthouse', 'Alice');
  await trackInsert(zip, 'slowly', ' and quietly', 'Alice');
  await trackReplace(zip, 'without ever opening it', '', 'Bob');
  await addComment(zip, 'counting the boats', 'Why does she count them?', 'Bob');
  await addComment(zip, 'crumbled', 'Lovely image.', 'Alice');
  await extra?.(zip);
  return { ...project, exportId: exportId!, file: await save(zip) };
}

describe('importing a Word file (D93)', () => {
  it('keeps the feedback of a round in a readable file, attached to its texts', async () => {
    const { service, store, file, harbour, letter, exportId } = await reviewedProject();
    const round = await service.importWordFeedback(file, 'review.docx');
    expect(round).toMatchObject({ fileName: 'review.docx', exportId, snapshotUsed: true, items: 5, open: 5, unattached: 0 });
    expect(round.authors).toEqual([
      { name: 'Alice', changes: 2, comments: 1 },
      { name: 'Bob', changes: 1, comments: 1 },
    ]);
    expect(store.files.get(`retours/${round.id}.yaml`)).toContain('author: Alice');
    expect(await service.listFeedbackRounds()).toEqual([round]);
    const items = await service.listFeedback();
    expect(items.filter((i) => i.textId === harbour.id)).toHaveLength(3);
    expect(items.filter((i) => i.textId === letter.id)).toHaveLength(2);
    expect(items.find((i) => i.kind === 'replacement')).toMatchObject({ author: 'Alice', before: 'old lighthouse', after: 'ancient lighthouse', status: 'open', how: 'bookmark' });
    expect(items.find((i) => i.kind === 'comment' && i.author === 'Bob')).toMatchObject({ anchor: 'counting the boats', text: 'Why does she count them?' });
  });

  it('filters by person, type, status and text', async () => {
    const { service, file, harbour } = await reviewedProject();
    const round = await service.importWordFeedback(file, 'review.docx');
    expect((await service.listFeedback({ person: 'Alice' })).map((i) => i.author)).toEqual(['Alice', 'Alice', 'Alice']);
    expect(await service.listFeedback({ type: 'comment' })).toHaveLength(2);
    expect(await service.listFeedback({ type: 'change' })).toHaveLength(3);
    expect(await service.listFeedback({ textId: harbour.id, type: 'comment' })).toHaveLength(1);
    expect(await service.listFeedback({ status: 'accepted' })).toEqual([]);
    expect(await service.listFeedback({ roundId: 'other' })).toEqual([]);
    const mapped = await service.mapFeedbackAuthor(round.id, 'Bob', 'Editor');
    expect(mapped.authors).toContainEqual({ name: 'Bob', person: 'Editor', changes: 1, comments: 1 });
    expect((await service.listFeedback({ person: 'Editor' })).map((i) => i.author)).toEqual(['Bob', 'Bob']);
    const unmapped = await service.mapFeedbackAuthor(round.id, 'Bob', null);
    expect(unmapped.authors.find((a) => a.name === 'Bob')).not.toHaveProperty('person');
    await expect(service.mapFeedbackAuthor(round.id, 'Nobody', 'x')).rejects.toMatchObject({ code: 'not-found' });
  });

  it('accepting a change writes it into the text, after a version of the text as it was', async () => {
    const { service, file, harbour } = await reviewedProject();
    await service.importWordFeedback(file, 'review.docx');
    const replacement = (await service.listFeedback({ type: 'change', person: 'Alice' })).find((i) => i.kind === 'replacement')!;
    const accepted = await service.acceptFeedback(replacement.id);
    expect(accepted.status).toBe('accepted');
    const body = (await service.getText(harbour.id)).body;
    expect(body).toContain('the ancient lighthouse appeared');
    expect(body).toContain('[^n1]: The harbour was rebuilt in 1953.');
    const [version] = await service.listTextVersions(harbour.id);
    const previous = await service.compareTextVersion(harbour.id, version.id);
    expect(previous.previous).toBe(HARBOUR);
  });

  it('accepts an insertion, a deletion, and a proposal the author edited', async () => {
    const { service, file, harbour, letter } = await reviewedProject();
    await service.importWordFeedback(file, 'review.docx');
    const items = await service.listFeedback({ type: 'change' });
    const insertion = items.find((i) => i.kind === 'insertion')!;
    const deletion = items.find((i) => i.kind === 'deletion')!;
    const replacement = items.find((i) => i.kind === 'replacement')!;
    await service.acceptFeedback(insertion.id);
    await service.acceptFeedback(deletion.id);
    await service.acceptFeedback(replacement.id, { after: 'weathered lighthouse' });
    const body = (await service.getText(harbour.id)).body;
    expect(body).toContain('The fog lifted slowly and quietly and the weathered lighthouse appeared');
    expect((await service.getText(letter.id)).body).toContain('Paul had kept the letter for twenty years .');
    expect((await service.listFeedback({ status: 'accepted' })).map((i) => i.id).sort()).toEqual([insertion.id, deletion.id, replacement.id].sort());
  });

  it('refuses a change whose passage is gone, and leaves it open', async () => {
    const { service, file, harbour } = await reviewedProject();
    await service.importWordFeedback(file, 'review.docx');
    const replacement = (await service.listFeedback({ type: 'change', person: 'Alice' })).find((i) => i.kind === 'replacement')!;
    await service.saveText(harbour.id, 'Entirely rewritten.\n');
    await expect(service.acceptFeedback(replacement.id)).rejects.toMatchObject({ code: 'conflict' });
    expect((await service.getText(harbour.id)).body).toBe('Entirely rewritten.\n');
    expect((await service.listFeedback({ status: 'open' })).map((i) => i.id)).toContain(replacement.id);
  });

  it('refuses, resolves, reopens and replies', async () => {
    const { service, file } = await reviewedProject();
    await service.importWordFeedback(file, 'review.docx');
    await service.updateProjectSettings({ author: 'Ann' });
    const [comment] = await service.listFeedback({ type: 'comment', person: 'Bob' });
    expect((await service.refuseFeedback(comment.id)).status).toBe('refused');
    expect((await service.resolveFeedback(comment.id)).status).toBe('resolved');
    expect((await service.reopenFeedback(comment.id)).status).toBe('open');
    const replied = await service.replyToFeedback(comment.id, { text: ' Because she is lonely. ' });
    expect(replied.replies).toEqual([{ author: 'Ann', date: expect.any(String), text: 'Because she is lonely.', own: true }]);
    await expect(service.replyToFeedback(comment.id, { text: '  ' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.acceptFeedback('nope')).rejects.toMatchObject({ code: 'not-found' });
    expect((await service.acceptFeedback(comment.id)).status).toBe('accepted');
  });

  it('brings the untracked edits as proposals (T24) and applies them', async () => {
    const { service, file, letter } = await reviewedProject(async (zip) => silentReplace(zip, 'twenty', 'ten'));
    const round = await service.importWordFeedback(file, 'review.docx');
    expect(round.snapshotUsed).toBe(true);
    const untracked = (await service.listFeedback()).filter((i) => i.kind === 'untracked');
    expect(untracked).toEqual([expect.objectContaining({ before: 'twenty', after: 'ten', textId: letter.id, how: 'text-match' })]);
    await service.acceptFeedback(untracked[0].id);
    expect((await service.getText(letter.id)).body).toContain('for ten years');
  });

  it('without the snapshot, only tracked feedback is found', async () => {
    const { service, store, file, exportId } = await reviewedProject(async (zip) => silentReplace(zip, 'twenty', 'ten'));
    await service.deleteExportSnapshot(exportId);
    expect([...store.files.keys()].some((p) => p.startsWith('.exports'))).toBe(false);
    const round = await service.importWordFeedback(file, 'review.docx');
    expect(round.snapshotUsed).toBe(false);
    expect((await service.listFeedback()).some((i) => i.kind === 'untracked')).toBe(false);
  });

  it('puts what it cannot attach in the unattached list, the author places it by hand', async () => {
    const { service, file, letter } = await reviewedProject(async (zip) => {
      await stripMarkers(zip);
      await appendParagraph(zip, 'A brand new paragraph nobody can find.', 'Alice');
    });
    const round = await service.importWordFeedback(file, 'review.docx');
    const unattached = await service.listFeedback({ unattached: true });
    expect(round.unattached).toBe(unattached.length);
    const lost = unattached.find((i) => i.after === 'A brand new paragraph nobody can find.')!;
    await expect(service.acceptFeedback(lost.id)).rejects.toMatchObject({ code: 'invalid' });
    const placed = await service.attachFeedback(lost.id, letter.id);
    expect(placed).toMatchObject({ textId: letter.id, how: 'manual' });
    await expect(service.attachFeedback(lost.id, 'nope')).rejects.toMatchObject({ code: 'not-found' });
  });

  it('rejects a file that is not a Word document, and keeps nothing', async () => {
    const { service, store } = await bookProject();
    await expect(service.importWordFeedback(new TextEncoder().encode('plain'), 'x.docx')).rejects.toMatchObject({ code: 'invalid' });
    expect([...store.files.keys()].some((p) => p.startsWith('retours'))).toBe(false);
  });

  it('deletes a round', async () => {
    const { service, store, file } = await reviewedProject();
    const round = await service.importWordFeedback(file, 'review.docx');
    await service.deleteFeedbackRound(round.id);
    expect(await service.listFeedbackRounds()).toEqual([]);
    expect([...store.files.keys()].some((p) => p.startsWith('retours'))).toBe(false);
    await expect(service.deleteFeedbackRound(round.id)).rejects.toMatchObject({ code: 'not-found' });
  });
});

describe('re-export for the same person (D36)', () => {
  it('carries the earlier comments, the replies and their state into the next Word file', async () => {
    const { service, file } = await reviewedProject();
    await service.importWordFeedback(file, 'review.docx');
    await service.updateProjectSettings({ author: 'Ann' });
    const comment = (await service.listFeedback({ type: 'comment', person: 'Bob' }))[0];
    await service.replyToFeedback(comment.id, { text: 'Because she is lonely.' });
    await service.resolveFeedback(comment.id);
    const second = await service.buildExport({ format: 'docx', targets: ['Bob'] });
    const zip = await JSZip.loadAsync(second.content as Uint8Array);
    const comments = await zip.file('word/comments.xml')!.async('string');
    expect(comments).toContain('Why does she count them?');
    expect(comments).toContain('Because she is lonely.');
    expect(comments).toContain('w:author="Ann"');
    expect(comments).not.toContain('Lovely image.');
    const again = await service.importWordFeedback(second.content as Uint8Array, 'round-two.docx');
    expect(again.exportId).toBe(second.exportId);
    const threads = (await service.listFeedback({ roundId: again.id, type: 'comment' }));
    expect(threads).toHaveLength(1);
    expect(threads[0]).toMatchObject({ author: 'Bob', status: 'resolved', replies: [{ author: 'Ann', text: 'Because she is lonely.' }] });
  });

  it('a person mapped to a name receives the comments of that name', async () => {
    const { service, file } = await reviewedProject();
    const round = await service.importWordFeedback(file, 'review.docx');
    await service.mapFeedbackAuthor(round.id, 'Alice', 'Proofreader');
    const second = await service.buildExport({ format: 'docx', targets: ['Proofreader'] });
    const comments = await (await JSZip.loadAsync(second.content as Uint8Array)).file('word/comments.xml')!.async('string');
    expect(comments).toContain('Lovely image.');
    expect(comments).not.toContain('Why does she count them?');
    const none = await service.buildExport({ format: 'docx' });
    expect(await (await JSZip.loadAsync(none.content as Uint8Array)).file('word/comments.xml')?.async('string')).toBeUndefined();
  });
});
