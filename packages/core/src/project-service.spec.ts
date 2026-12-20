import { describe, expect, it, vi } from 'vitest';
import { createMemoryStore } from '../src/memory-store';
import { ProjectService } from './project-service';
import { PROJECT_OPERATION_NAMES } from './ops';
import { readFrontMatter } from './front-matter';
import { newProject, reopen, sequentialIds, steppingClock } from '../test/support';

const frontOf = (source: string): Record<string, unknown> => readFrontMatter(source)!.data;

describe('create and open', () => {
  it('creates wyon.yaml and an empty plan', async () => {
    const { store } = await newProject('My novel');
    expect(store.files.get('wyon.yaml')).toBe('format: 2\ntitle: My novel\nlanguage: fr\nstatuses:\n  - id: todo\n    color: orange\n  - id: done\n    color: green\n');
    expect(store.files.get('plan.yaml')).toBe('version: 1\nitems: []\n');
  });

  it('refuses to overwrite an existing project and validates the input', async () => {
    const { store } = await newProject();
    await expect(ProjectService.create(store, { title: 'Other' })).rejects.toMatchObject({ code: 'project-exists' });
    expect(store.files.get('wyon.yaml')).toContain('My novel');
    await expect(ProjectService.create(createMemoryStore(), { title: '   ' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(ProjectService.create(createMemoryStore(), { title: 'x', language: ' ' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(ProjectService.create(createMemoryStore(), { title: 'x', language: 'en-US' })).resolves.toBeDefined();
  });

  it('opens a project and returns its meta and a clean report', async () => {
    const { store } = await newProject();
    const { meta, report } = await reopen(store);
    expect(meta).toMatchObject({ title: 'My novel', language: 'fr', format: 2 });
    expect(report).toEqual({ sheets: 0, texts: 0, notes: 0, issues: [], unreadable: [], problems: [] });
  });

  it('refuses a folder that is not a project, with a stable code', async () => {
    await expect(ProjectService.open(createMemoryStore({ 'fiches/a.md': '---\nid: a\n---\n' }))).rejects.toMatchObject({ code: 'not-a-project' });
    await expect(ProjectService.open(createMemoryStore({ 'wyon.yaml': ': [' }))).rejects.toMatchObject({ code: 'not-a-project' });
  });

  it('opens a damaged project anyway and lists the problems (never blocking, D55)', async () => {
    const store = createMemoryStore({
      'wyon.yaml': 'format: 1\ntitle: T\n',
      'fiches/ok.md': '---\nid: ok\ntype: idea\n---\n',
      'fiches/broken.md': 'garbage',
      'textes/t.md': '---\nid: t\n---\n',
    });
    const { report } = await ProjectService.open(store);
    expect(report.sheets).toBe(1);
    expect(report.unreadable).toEqual([{ path: 'fiches/broken.md', reason: 'no readable front matter' }]);
    expect(report.problems.map((p) => p.kind)).toEqual(['unreadable-file']);
    expect(report.problems[0].severity).toBe('error');
  });

  it('updates the meta, keeps unknown keys, writes nothing when nothing changes', async () => {
    const store = createMemoryStore({ 'wyon.yaml': 'format: 2\ntitle: T\nlanguage: fr\nfuture: soon\n' });
    const { service } = await ProjectService.open(store);
    store.writes.length = 0;
    await service.updateMeta({ title: 'T' });
    expect(store.writes).toEqual([]);
    const meta = await service.updateMeta({ title: ' New ', language: 'en-GB', footnotes: 'end', typographyProfile: { quotes: 'english' } });
    expect(meta).toMatchObject({ title: 'New', language: 'en-GB', footnotes: 'end' });
    expect(store.files.get('wyon.yaml')).toBe('format: 2\ntitle: New\nlanguage: en-GB\nfootnotes: end\ntypographyProfile:\n  quotes: english\nfuture: soon\n');
    const cleared = await service.updateMeta({ footnotes: null, typographyProfile: null });
    expect(cleared.footnotes).toBeUndefined();
    expect(cleared.typographyProfile).toBeUndefined();
    expect(store.files.get('wyon.yaml')).not.toContain('typographyProfile');
    await expect(service.updateMeta({ title: '' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.updateMeta({ language: '' })).rejects.toMatchObject({ code: 'invalid' });
    expect(await service.getMeta()).toMatchObject({ title: 'New', extra: { future: 'soon' } });
  });

  it('exposes every operation by name for the shell', () => {
    expect(new Set(PROJECT_OPERATION_NAMES).size).toBe(PROJECT_OPERATION_NAMES.length);
    const proto = ProjectService.prototype as unknown as Record<string, unknown>;
    for (const name of PROJECT_OPERATION_NAMES) {
      expect(typeof proto[name], name).toBe('function');
    }
  });
});

describe('migration on open', () => {
  const old = () => createMemoryStore({ 'wyon.yaml': 'format: 1\ntitle: T\nlanguage: fr\n', 'plan.yaml': 'version: 1\nitems: []\n' });
  const bump = {
    from: 1,
    async run(ctx: { store: { write(p: string, c: string): Promise<void> }; app: { statuses: readonly { id: string }[] } }) {
      await ctx.store.write('fiches/seen.md', `---\nid: s\n---\n${ctx.app.statuses.map((x) => x.id).join(',')}\n`);
    },
  };

  it('migrates an older project, reports it and hands over the app data', async () => {
    const store = old();
    const migrationData = vi.fn(async () => ({ statuses: [{ id: 'todo' }, { id: 'done' }] }));
    const { meta, migrated } = await ProjectService.open(store, { migrationData, migrate: { target: 2, migrations: [bump] } } as never);
    expect(migrated).toEqual({ from: 1, to: 2, backupPath: '.wyon-backup' });
    expect(meta.format).toBe(2);
    expect(migrationData).toHaveBeenCalledTimes(1);
    expect(store.files.get('fiches/seen.md')).toContain('todo,done');
    expect(store.files.get('.wyon-backup/FORMAT')).toBeDefined();
  });

  it('propagates a failed migration and returns no service', async () => {
    const store = old();
    const failing = { from: 1, run: async () => { throw new Error('boom'); } };
    await expect(ProjectService.open(store, { migrate: { target: 2, migrations: [failing] } } as never)).rejects.toMatchObject({ code: 'migration-failed' });
    expect(store.files.get('wyon.yaml')).toBe('format: 1\ntitle: T\nlanguage: fr\n');
  });

  it('never reads the backup folder as project content', async () => {
    const store = old();
    await ProjectService.open(store, { migrate: { target: 2, migrations: [bump] } } as never);
    expect([...store.files.keys()].some((path) => path.startsWith('.wyon-backup/'))).toBe(true);
    const { service, report } = await ProjectService.open(store, { migrate: { target: 2, migrations: [bump] } } as never);
    expect(report.problems).toEqual([]);
    expect(report.unreadable).toEqual([]);
    expect(await service.listSheets()).toHaveLength(1); // only fiches/seen.md, not its backup copy
  });

  it('leaves an up-to-date or newer project untouched and reports nothing', async () => {
    const migrationData = vi.fn(async () => ({ statuses: [] }));
    for (const format of [2, 7]) {
      const store = createMemoryStore({ 'wyon.yaml': `format: ${format}\ntitle: T\nlanguage: fr\n` });
      const before = new Map(store.files);
      const result = await ProjectService.open(store, { migrationData });
      expect(result.migrated).toBeUndefined();
      expect(store.files).toEqual(before);
    }
    expect(migrationData).not.toHaveBeenCalled();
  });
});

describe('sheets', () => {
  it('creates a sheet file with a stable id, a slug name and canonical content', async () => {
    const { store, service } = await newProject();
    const sheet = await service.createSheet({ type: 'character', title: 'Marie Dubois', tags: ['hero'], fields: { role: 'lead', birthDate: '1950' }, body: 'Notes' });
    expect(sheet).toMatchObject({ id: 'p1', type: 'character', title: 'Marie Dubois' });
    expect(store.files.get('fiches/marie-dubois.md')).toBe('---\nid: p1\ntype: character\ntitle: Marie Dubois\ntags:\n  - hero\nrole: lead\nbirthDate: "1950"\n---\nNotes\n');
    expect(await service.getSheet('p1')).toEqual({ ...sheet, updatedAt: expect.any(String) });
  });

  it('stamps returned sheets with the file modification time and never writes it', async () => {
    const { store, service } = await newProject();
    const created = await service.createSheet({ type: 'idea', title: 'Spark' });
    expect(Number.isNaN(Date.parse(created.updatedAt ?? ''))).toBe(false);
    expect((await service.getSheet(created.id)).updatedAt).toBe(created.updatedAt);
    const updated = await service.updateSheet(created.id, { title: 'Spark 2' });
    expect(updated.updatedAt).toBeDefined();
    expect([...store.files.values()].some((text) => text.includes('updatedAt'))).toBe(false);
  });

  it('creates untitled sheets with distinct file names and never overwrites a file', async () => {
    const { store, service } = await newProject();
    await service.createSheet({ type: 'idea' });
    await service.createSheet({ type: 'idea' });
    await service.createSheet({ type: 'idea', title: 'Untitled' });
    expect([...store.files.keys()].filter((p) => p.startsWith('fiches/')).sort()).toEqual(['fiches/untitled-2.md', 'fiches/untitled-3.md', 'fiches/untitled.md']);
  });

  it('renaming a sheet keeps its file and id (links survive, T12)', async () => {
    const { store, service } = await newProject();
    await service.createSheet({ type: 'place', title: 'Paris' });
    const renamed = await service.updateSheet('p1', { title: 'Lutetia' });
    expect(renamed.id).toBe('p1');
    expect(store.files.has('fiches/paris.md')).toBe(true);
    expect(store.files.get('fiches/paris.md')).toContain('title: Lutetia');
  });

  it('refuses unknown types, unknown fields and wrong formats when writing (strict)', async () => {
    const { service } = await newProject();
    // @ts-expect-error runtime guard for data coming through IPC
    await expect(service.createSheet({ type: 'spaceship' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.createSheet({ type: 'place', fields: { colour: 'red' } })).rejects.toThrow(/not a field of a place/);
    await expect(service.createSheet({ type: 'character', fields: { birthDate: '1950-13' } })).rejects.toThrow(/birthDate/);
    await expect(service.createSheet({ type: 'documentation', fields: { docType: 'novel' } })).rejects.toThrow(/docType/);
    await expect(service.createSheet({ type: 'place', fields: { parent: 'missing' } })).rejects.toThrow(/no sheet missing/);
    await expect(service.createSheet({ type: 'place', tags: [''] })).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.createSheet({ type: 'idea', appearances: [{ text: 'nope' }] })).rejects.toThrow(/no text nope/);
    expect(await service.listSheets()).toEqual([]);
  });

  it('checks references on write, forbids self reference, and writes order relations only through the order API', async () => {
    const { service } = await newProject();
    const city = await service.createSheet({ type: 'place', title: 'City' });
    await expect(service.updateSheet(city.id, { fields: { parent: city.id } })).rejects.toThrow(/no sheet/);
    const quarter = await service.createSheet({ type: 'place', title: 'Quarter', fields: { parent: city.id } });
    expect(quarter.fields).toEqual({ parent: city.id });
    const event = await service.createSheet({ type: 'event', title: 'Fire' });
    await expect(service.updateSheet(event.id, { fields: { after: [city.id] } })).rejects.toThrow(/setOrderRelation/);
  });

  it('updates fields (null clears), status, tags, body, type; keeps what it does not touch', async () => {
    const { store, service } = await newProject();
    await service.createSheet({ type: 'object', title: 'Ring', fields: { description: 'gold', powers: 'invisibility' }, status: 'todo' });
    const updated = await service.updateSheet('p1', { fields: { powers: null, history: 'forged' }, status: null, tags: ['magic', 'magic'], body: 'Line\r\n' });
    expect(updated.fields).toEqual({ description: 'gold', history: 'forged' });
    expect(updated.status).toBeUndefined();
    expect(updated.tags).toEqual(['magic']);
    expect(updated.body).toBe('Line\n');
    const retyped = await service.updateSheet('p1', { type: 'idea' });
    expect(retyped.type).toBe('idea');
    expect(store.files.get('fiches/ring.md')).toContain('description: gold');
    const { report } = await reopen(store);
    expect(report.problems.filter((p) => p.kind === 'unknown-field').map((p) => p.field).sort()).toEqual(['description', 'history']);
  });

  it('refuses to edit fields of an untyped legacy sheet but still edits its title', async () => {
    const store = createMemoryStore({ 'wyon.yaml': 'title: T\n', 'fiches/a.md': '---\nid: a\n---\nBody\n' });
    const { service } = await ProjectService.open(store);
    await expect(service.updateSheet('a', { fields: { role: 'x' } })).rejects.toThrow(/no known type/);
    expect((await service.updateSheet('a', { title: 'A' })).title).toBe('A');
  });

  it('preserves unknown header keys and unknown field values through every update (T12)', async () => {
    const store = createMemoryStore({
      'wyon.yaml': 'title: T\n',
      'fiches/a.md': '---\nid: a\ntype: place\ntitle: A\nmystery:\n  deep: [1, 2]\nplaceType: city\n---\nBody\n',
    });
    const { service } = await ProjectService.open(store);
    await service.updateSheet('a', { title: 'B' });
    await service.updateSheet('a', { fields: { history: 'old' } });
    expect(frontOf(store.files.get('fiches/a.md')!)).toMatchObject({ mystery: { deep: [1, 2] }, placeType: 'city', history: 'old', title: 'B' });
  });

  it('writes only when the content changes (T40)', async () => {
    const { store, service } = await newProject();
    await service.createSheet({ type: 'idea', title: 'X', body: 'Hello' });
    store.writes.length = 0;
    await service.updateSheet('p1', { title: 'X', body: 'Hello' });
    await service.updateSheet('p1', {});
    expect(store.writes).toEqual([]);
    await service.updateSheet('p1', { body: 'Hello!' });
    expect(store.writes).toEqual(['fiches/x.md']);
  });

  it('lists sheets sorted by title and reports not-found with a code', async () => {
    const { service } = await newProject();
    await service.createSheet({ type: 'idea', title: 'b' });
    await service.createSheet({ type: 'place', title: 'a', status: 'done' });
    const list = await service.listSheets();
    expect(list.map((s) => s.title)).toEqual(['a', 'b']);
    expect(list[0]).toMatchObject({ type: 'place', status: 'done', path: 'fiches/a.md' });
    await expect(service.getSheet('nope')).rejects.toMatchObject({ code: 'not-found' });
    await expect(service.updateSheet('nope', {})).rejects.toMatchObject({ code: 'not-found' });
    await expect(service.getSheet('')).rejects.toMatchObject({ code: 'invalid' });
  });

  it('exposes the avatar in the summaries and keeps it through an update', async () => {
    const { store, service } = await newProject();
    await service.createSheet({ type: 'idea', title: 'a' });
    await service.createSheet({ type: 'idea', title: 'b' });
    store.files.set('fiches/a.md', store.files.get('fiches/a.md')!.replace('type: idea', 'type: idea\navatar:\n  color: "#1c7ed6"'));
    const list = await service.listSheets();
    expect(list[0]!.avatar).toEqual({ color: '#1c7ed6' });
    expect(list[1]).not.toHaveProperty('avatar');
    await service.updateSheet('p1', { body: 'Hello' });
    expect(store.files.get('fiches/a.md')).toContain('#1c7ed6');
  });

  it('finds a sheet again after its file was renamed or moved outside WYON', async () => {
    const { store, service } = await newProject();
    await service.createSheet({ type: 'idea', title: 'Old' });
    store.files.set('fiches/renamed.md', store.files.get('fiches/old.md')!);
    store.files.delete('fiches/old.md');
    expect((await service.getSheet('p1')).title).toBe('Old');
    await service.updateSheet('p1', { title: 'New' });
    expect(store.files.get('fiches/renamed.md')).toContain('title: New');
    expect(store.files.has('fiches/old.md')).toBe(false);
  });

  it('keeps writes in order when called rapidly (continuous save)', async () => {
    const { store, service } = await newProject();
    await service.createSheet({ type: 'idea', title: 'X' });
    await Promise.all(Array.from({ length: 20 }, (_, i) => service.updateSheet('p1', { body: `v${i}` })));
    expect(store.files.get('fiches/x.md')).toContain('v19');
  });

  it('keeps the queue alive after a failed operation', async () => {
    const { service } = await newProject();
    await expect(service.getSheet('nope')).rejects.toBeDefined();
    await expect(service.createSheet({ type: 'idea', title: 'ok' })).resolves.toMatchObject({ title: 'ok' });
  });
});

describe('sheet avatar', () => {
  const png = (extra = 8) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array.from({ length: extra }, (_, i) => i)]);

  async function withSheet() {
    const ctx = await newProject();
    await ctx.service.createSheet({ type: 'character', title: 'Robert' });
    return ctx;
  }

  it('sets a color, exposes it in the summary and the sheet', async () => {
    const { store, service } = await withSheet();
    const sheet = await service.setSheetAvatar('p1', { color: '#1c7ed6' });
    expect(sheet.avatar).toEqual({ color: '#1c7ed6' });
    expect(frontOf(store.files.get('fiches/robert.md')!)['avatar']).toEqual({ color: '#1c7ed6' });
    expect((await service.listSheets())[0].avatar).toEqual({ color: '#1c7ed6' });
    expect((await service.getSheet('p1')).avatar).toEqual({ color: '#1c7ed6' });
    expect(await service.getSheetAvatarImage('p1')).toBeNull();
  });

  it('refuses a malformed color or input', async () => {
    const { service } = await withSheet();
    for (const color of ['red', '#ABCDEF', '#abc', '#1c7ed6ff', '']) {
      await expect(service.setSheetAvatar('p1', { color })).rejects.toMatchObject({ code: 'invalid' });
    }
    // @ts-expect-error runtime guard for data coming through IPC
    await expect(service.setSheetAvatar('p1', {})).rejects.toMatchObject({ code: 'invalid' });
    // @ts-expect-error runtime guard for data coming through IPC
    await expect(service.setSheetAvatar('p1', { color: '#1c7ed6', image: png() })).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.setSheetAvatar('nope', { color: '#1c7ed6' })).rejects.toMatchObject({ code: 'not-found' });
    expect((await service.getSheet('p1')).avatar).toBeUndefined();
  });

  it('stores an image under avatars/<id>.png and reads it back', async () => {
    const { store, service } = await withSheet();
    const bytes = png();
    const sheet = await service.setSheetAvatar('p1', { image: bytes });
    expect(sheet.avatar).toEqual({ image: 'avatars/p1.png' });
    expect(frontOf(store.files.get('fiches/robert.md')!)['avatar']).toEqual({ image: 'avatars/p1.png' });
    expect(await store.readBytes('avatars/p1.png')).toEqual(bytes);
    expect(await service.getSheetAvatarImage('p1')).toEqual(bytes);
    expect((await service.listSheets())[0].avatar).toEqual({ image: 'avatars/p1.png' });
  });

  it('replaces an image by a new one, and an image by a color (the file goes)', async () => {
    const { store, service } = await withSheet();
    await service.setSheetAvatar('p1', { image: png(4) });
    const next = png(12);
    await service.setSheetAvatar('p1', { image: next });
    expect(await service.getSheetAvatarImage('p1')).toEqual(next);
    const colored = await service.setSheetAvatar('p1', { color: '#e8590c' });
    expect(colored.avatar).toEqual({ color: '#e8590c' });
    expect(await store.exists('avatars/p1.png')).toBe(false);
    expect(await service.getSheetAvatarImage('p1')).toBeNull();
  });

  it('removes the avatar with null: key and file', async () => {
    const { store, service } = await withSheet();
    await service.setSheetAvatar('p1', { image: png() });
    const sheet = await service.setSheetAvatar('p1', null);
    expect(sheet.avatar).toBeUndefined();
    expect(frontOf(store.files.get('fiches/robert.md')!)).not.toHaveProperty('avatar');
    expect(await store.exists('avatars/p1.png')).toBe(false);
    await expect(service.setSheetAvatar('p1', null)).resolves.toMatchObject({ id: 'p1' });
    await service.setSheetAvatar('p1', { color: '#1c7ed6' });
    expect((await service.setSheetAvatar('p1', null)).avatar).toBeUndefined();
  });

  it('refuses an image that is not a PNG or is too big, and changes nothing', async () => {
    const { store, service } = await withSheet();
    await service.setSheetAvatar('p1', { color: '#1c7ed6' });
    await expect(service.setSheetAvatar('p1', { image: new Uint8Array([1, 2, 3]) })).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.setSheetAvatar('p1', { image: new Uint8Array(0) })).rejects.toMatchObject({ code: 'invalid' });
    const big = png(64 * 1024 - 8 + 1);
    expect(big.length).toBe(64 * 1024 + 1);
    await expect(service.setSheetAvatar('p1', { image: big })).rejects.toMatchObject({ code: 'invalid' });
    expect(await store.exists('avatars/p1.png')).toBe(false);
    expect((await service.getSheet('p1')).avatar).toEqual({ color: '#1c7ed6' });
    const max = png(64 * 1024 - 8);
    await expect(service.setSheetAvatar('p1', { image: max })).resolves.toMatchObject({ avatar: { image: 'avatars/p1.png' } });
  });

  it('deleting a sheet deletes its image too', async () => {
    const { store, service } = await withSheet();
    await service.setSheetAvatar('p1', { image: png() });
    await service.deleteSheet('p1');
    expect(await store.exists('avatars/p1.png')).toBe(false);
    await service.createSheet({ type: 'idea', title: 'Other' });
    await expect(service.deleteSheet('p2')).resolves.toBeUndefined();
  });

  it('reads a missing image file as the default avatar, without writing', async () => {
    const { store, service } = await withSheet();
    await service.setSheetAvatar('p1', { image: png() });
    await store.remove('avatars/p1.png');
    const before = store.files.get('fiches/robert.md');
    expect((await service.listSheets())[0].avatar).toBeUndefined();
    expect((await service.getSheet('p1')).avatar).toBeUndefined();
    expect(await service.getSheetAvatarImage('p1')).toBeNull();
    expect(store.files.get('fiches/robert.md')).toBe(before);
    // the key goes away at the next save
    await service.updateSheet('p1', { title: 'Bob' });
    expect(frontOf(store.files.get('fiches/robert.md')!)).not.toHaveProperty('avatar');
  });

  it('keeps the avatar when the sheet is edited otherwise', async () => {
    const { service } = await withSheet();
    await service.setSheetAvatar('p1', { color: '#1c7ed6' });
    expect((await service.updateSheet('p1', { title: 'Bob' })).avatar).toEqual({ color: '#1c7ed6' });
  });
});

describe('links between sheets (T16)', () => {
  async function twoSheets() {
    const ctx = await newProject();
    await ctx.service.createSheet({ type: 'character', title: 'Robert' });
    await ctx.service.createSheet({ type: 'character', title: 'Paul' });
    return { ...ctx, a: 'p1', b: 'p2' };
  }

  it('writes the link in both sheets, each with its own label', async () => {
    const { service, store, a, b } = await twoSheets();
    await service.linkSheets(a, b, { fromA: 'father of', fromB: 'son of' });
    expect(frontOf(store.files.get('fiches/robert.md')!)['links']).toEqual([{ to: b, label: 'father of' }]);
    expect(frontOf(store.files.get('fiches/paul.md')!)['links']).toEqual([{ to: a, label: 'son of' }]);
    expect((await service.check()).problems).toEqual([]);
  });

  it('is idempotent, replaces a label, keeps it when undefined and clears it with null', async () => {
    const { service, a, b } = await twoSheets();
    await service.linkSheets(a, b, { fromA: 'x' });
    await service.linkSheets(a, b);
    expect((await service.getSheet(a)).links).toEqual([{ to: b, label: 'x' }]);
    expect((await service.getSheet(b)).links).toEqual([{ to: a }]);
    await service.linkSheets(a, b, { fromA: 'y' });
    expect((await service.getSheet(a)).links).toEqual([{ to: b, label: 'y' }]);
    await service.linkSheets(a, b, { fromA: null });
    expect((await service.getSheet(a)).links).toEqual([{ to: b }]);
  });

  it('refuses a self link and unknown sheets without writing anything', async () => {
    const { service, store, a } = await twoSheets();
    store.writes.length = 0;
    await expect(service.linkSheets(a, a)).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.linkSheets(a, 'nope')).rejects.toMatchObject({ code: 'not-found' });
    expect(store.writes).toEqual([]);
  });

  it('removes the link from both sheets and tolerates a one-sided one', async () => {
    const { service, a, b } = await twoSheets();
    await service.linkSheets(a, b);
    await service.unlinkSheets(b, a);
    expect((await service.getSheet(a)).links).toEqual([]);
    expect((await service.getSheet(b)).links).toEqual([]);
    await service.unlinkSheets(a, b);
  });

  it('a cut between the two writes leaves a one-sided link that check detects and repair fixes', async () => {
    const { service, store, a, b } = await twoSheets();
    store.failWritesWhen((p) => p === 'fiches/paul.md');
    await expect(service.linkSheets(a, b)).rejects.toThrow(/write failed/);
    store.failWritesWhen(null);
    const before = await service.check();
    expect(before.problems.map((p) => [p.kind, p.entityId, p.repairable])).toEqual([['missing-reverse', a, true]]);
    expect(await service.repair()).toEqual({ filesRewritten: 1 });
    expect((await service.check()).problems).toEqual([]);
    expect((await service.getSheet(b)).links).toEqual([{ to: a }]);
    expect(await service.repair()).toEqual({ filesRewritten: 0 });
  });

  it('deleting a sheet removes the file and every reference to it', async () => {
    const { service, store, a, b } = await twoSheets();
    const place = await service.createSheet({ type: 'place', title: 'Paris' });
    const org = await service.createSheet({ type: 'organization', title: 'Guild', fields: { members: [a, b], places: [place.id] } });
    const object = await service.createSheet({ type: 'object', title: 'Ring', fields: { currentOwner: a } });
    const text = await service.createText({ title: 'T', attach: false });
    await service.updateText(text.id, { location: place.id, characters: [a, b] });
    await service.linkSheets(a, b);
    await service.deleteSheet(a);
    expect(store.files.has('fiches/robert.md')).toBe(false);
    expect((await service.getSheet(b)).links).toEqual([]);
    expect((await service.getSheet(org.id)).fields).toEqual({ members: [b], places: [place.id] });
    expect((await service.getSheet(object.id)).fields).toEqual({});
    expect((await service.getText(text.id)).characters).toEqual([b]);
    await service.deleteSheet(place.id);
    expect((await service.getText(text.id)).location).toBeUndefined();
    expect((await service.getSheet(org.id)).fields).toEqual({ members: [b] });
    expect((await service.check()).problems).toEqual([]);
    await expect(service.deleteSheet(a)).rejects.toMatchObject({ code: 'not-found' });
  });
});

describe('text file names', () => {
  const files = (store: { files: ReadonlyMap<string, unknown> }) => [...store.files.keys()].filter((f) => f.startsWith('textes/') && !f.includes('.versions')).sort();

  it('renames the file after the title, keeping the text and its versions', async () => {
    const { service, store } = await newProject();
    const text = await service.createText({ attach: false });
    expect(files(store)).toEqual(['textes/untitled.md']);
    await service.saveText(text.id, 'Words.');
    await service.recordTextVersion(text.id);
    await service.updateText(text.id, { title: 'Le phare' });
    expect(files(store)).toEqual(['textes/le-phare.md']);
    expect((await service.getText(text.id)).body).toBe('Words.\n');
    expect(await service.listTextVersions(text.id)).toHaveLength(1);
    await service.updateText(text.id, { title: '' });
    expect(files(store)).toEqual(['textes/untitled.md']);
  });

  it('never takes the name of another text, and keeps its own name when the slug does not change', async () => {
    const { service, store } = await newProject();
    await service.createText({ title: 'Alpha', attach: false });
    const other = await service.createText({ title: 'Beta', attach: false });
    await service.updateText(other.id, { title: 'Alpha' });
    expect(files(store)).toEqual(['textes/alpha-2.md', 'textes/alpha.md']);
    await service.updateText(other.id, { title: 'ALPHA' });
    expect(files(store)).toEqual(['textes/alpha-2.md', 'textes/alpha.md']);
  });
});
