import { describe, expect, it } from 'vitest';
import { bookProject, HARBOUR } from '../test/support';

/** A clock the test moves by hand, at midday UTC so the local day is the same in every time zone. */
function manualClock(start = '2026-12-15T12:00:00Z') {
  let time = new Date(start).getTime();
  return { now: () => new Date(time), setDay: (day: string) => void (time = new Date(`${day}T12:00:00Z`).getTime()) };
}

describe('progress (progress.md)', () => {
  it('counts manuscript words: prose and footnotes, not author notes or comments', async () => {
    const { service, harbour } = await bookProject();
    await service.saveText(
      harbour.id,
      ['Marie [see](wyon:fiche/x) walked {==far==}{>>too vague, say where<<} away[^a].', '', '[^a]: A footnote of five words.', '[^b]: {author} never counted at all', ''].join('\n'),
    );
    const progress = await service.getProgress();
    const text = progress.items[0].kind === 'section' ? progress.items[0].children[0] : null;
    // Marie see walked far away + 5
    expect(text).toMatchObject({ kind: 'text', title: 'The harbour', words: 5 + 5 });
  });

  it('gives totals, sections, statuses and texts outside the plan', async () => {
    const { service, harbour, letter, draft, part } = await bookProject();
    await service.updateText(harbour.id, { status: 'done' });
    await service.updateText(letter.id, { status: 'todo' });
    await service.updateText(draft.id, { status: 'done' });
    const progress = await service.getProgress();
    expect(progress.textCount).toBe(3);
    const section = progress.items[0];
    expect(section).toMatchObject({ kind: 'section', id: part.id, textCount: 2, byStatus: { done: 1, todo: 1 } });
    expect(progress.byStatus).toEqual({ done: 2, todo: 1 });
    expect(progress.unplaced.map((t) => t.title)).toEqual(['Loose draft']);
    const sum = progress.items.concat(progress.unplaced).reduce((n, node) => n + node.words, 0);
    expect(progress.totalWords).toBe(sum);
    expect(progress.totalWords).toBeGreaterThan(30);
  });

  it('logs the words of each save, net of deletions, in a readable file', async () => {
    const clock = manualClock();
    const { service, store, harbour } = await bookProject({ now: clock.now });
    await service.getProgress();
    const creation = (await service.getProgress()).today; // the texts created by the fixture count too
    await service.saveText(harbour.id, `${HARBOUR}one two three\n`);
    await service.saveText(harbour.id, `${HARBOUR}one two three four five\n`);
    await service.saveText(harbour.id, `${HARBOUR}one\n`);
    const today = (await service.getProgress()).today;
    expect(today.added - creation.added).toBe(5);
    expect(today.removed - creation.removed).toBe(4);
    expect(today.net - creation.net).toBe(1);
    expect(store.files.get('progress.yaml')).toMatch(/^days:\n {2}2026-12-15:\n {4}added: \d+\n {4}removed: 4\n$/);
  });

  it('writes nothing when a save changes no words, and the session counts since opening', async () => {
    const { service, store, harbour } = await bookProject();
    const before = store.files.get('progress.yaml');
    await service.saveText(harbour.id, HARBOUR.replace('dawn', 'dusk'));
    expect(store.files.get('progress.yaml')).toBe(before);
    const session = (await service.getProgress()).session;
    await service.saveText(harbour.id, `${HARBOUR}plus four more words\n`);
    expect((await service.getProgress()).session.net - session.net).toBe(4);
  });

  it('keeps goals, validates them, and reports the gap without penalty', async () => {
    const clock = manualClock();
    const { service, store, harbour, part } = await bookProject({ now: clock.now });
    const base = (await service.getProgress()).today.net;
    const goals = await service.updateProgressGoals({
      daily: base + 10,
      project: { words: 1000, date: '2027-06-01' },
      texts: { [harbour.id]: 500 },
      sections: { [part.id]: 2000 },
    });
    expect(goals).toMatchObject({ daily: base + 10, project: { words: 1000, date: '2027-06-01' }, display: { counter: true, streak: true } });
    const progress = await service.getProgress();
    expect(progress.goals.daily).toEqual({ target: base + 10, done: base, remaining: 10 }); // the typed figure wins
    expect(progress.computedDaily).toBeGreaterThan(0);
    await service.updateProgressGoals({ daily: null });
    const auto = await service.getProgress();
    expect(auto.goals.daily).toMatchObject({ computed: true, target: auto.computedDaily });
    await service.updateProgressGoals({ daily: base + 10 });
    expect(progress.goals.project).toMatchObject({ target: 1000, date: '2027-06-01', remaining: 1000 - progress.totalWords });
    expect(progress.items[0]).toMatchObject({ goal: { target: 2000 } });
    await service.updateProgressGoals({ project: { words: 1000 } });
    expect((await service.getProgress()).goals.daily).toEqual({ target: base + 10, done: base, remaining: 10 });
    await service.saveText(harbour.id, `${HARBOUR}${'word '.repeat(30)}\n`);
    expect((await service.getProgress()).goals.daily).toMatchObject({ remaining: 0 });
    await expect(service.updateProgressGoals({ daily: 0 })).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.updateProgressGoals({ project: { words: 5, date: 'tomorrow' } })).rejects.toMatchObject({ code: 'invalid' });
    const cleared = await service.updateProgressGoals({ daily: null, project: null, texts: { [harbour.id]: null }, sections: { [part.id]: null }, display: { streak: false } });
    expect(cleared).toMatchObject({ texts: {}, sections: {}, display: { streak: false } });
    expect(store.files.get('progress.yaml')).toContain('display:');
  });

  it('computes the writing streak and the calendar', async () => {
    const clock = manualClock('2026-12-10T12:00:00Z');
    const { service, harbour } = await bookProject({ now: clock.now });
    let body = HARBOUR;
    for (const day of ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-14']) {
      clock.setDay(day);
      body += 'more words here\n';
      await service.saveText(harbour.id, body);
    }
    clock.setDay('2026-12-14');
    expect((await service.getProgress()).streak).toEqual({ current: 1, longest: 3, wroteToday: true });
    clock.setDay('2026-12-15'); // today not written yet: yesterday keeps the streak alive
    expect((await service.getProgress()).streak).toEqual({ current: 1, longest: 3, wroteToday: false });
    clock.setDay('2026-12-17');
    expect((await service.getProgress()).streak.current).toBe(0);
    const calendar = await service.getWritingCalendar({ from: '2026-12-11', to: '2026-12-14' });
    expect(calendar.map((d) => d.date)).toEqual(['2026-12-11', '2026-12-12', '2026-12-14']);
    expect(calendar[0]).toMatchObject({ added: 3, removed: 0, net: 3 });
    expect((await service.getWritingCalendar()).map((d) => d.date)).toContain('2026-12-10');
  });
});
