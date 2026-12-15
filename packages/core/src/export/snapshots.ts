import { parse, stringify } from 'yaml';
import type { ExportSnapshot } from './engine';
import { WyonError } from '../errors';
import type { ProjectStore } from '../ports';

/** `.exports/` keeps what each Word export contained (T24), readable and deletable by the author. */
export const EXPORTS_DIR = '.exports';

export interface ExportSnapshotInfo {
  readonly exportId: string;
  readonly createdAt: string;
  readonly format: string;
  /** People the export was made for (D36). */
  readonly targets: readonly string[];
  readonly texts: readonly { readonly id: string; readonly title: string }[];
}

const manifestPath = (exportId: string): string => `${EXPORTS_DIR}/${exportId}.yaml`;
const folder = (exportId: string): string => `${EXPORTS_DIR}/${exportId}`;

const SAFE = /^[\w.-]+$/;

function safeId(exportId: string): string {
  if (!SAFE.test(exportId) || exportId.startsWith('.')) {
    throw new WyonError('invalid', `not a valid export id: ${exportId}`);
  }
  return exportId;
}

const oneLine = (text: string): string => text.replace(/\s*\n\s*/g, ' ');

/** Writes the manifest and one Markdown file per text: the title line, then the paragraphs separated by blank lines. */
export async function saveExportSnapshot(
  store: ProjectStore,
  snapshot: ExportSnapshot,
  extra: { format: string; targets: readonly string[] },
): Promise<void> {
  const id = safeId(snapshot.exportId);
  // a text whose identifier cannot name a file (hand-edited header) is simply not compared later
  const entries = Object.entries(snapshot.texts).filter(([textId]) => SAFE.test(textId) && !textId.startsWith('.'));
  for (const [textId, text] of entries) {
    const body = text.paragraphs.map(oneLine).join('\n\n');
    await store.write(`${folder(id)}/${textId}.md`, `# ${oneLine(text.title)}\n\n${body}${body === '' ? '' : '\n'}`);
  }
  const info = {
    exportId: id,
    createdAt: snapshot.createdAt,
    format: extra.format,
    ...(extra.targets.length > 0 ? { targets: [...extra.targets] } : {}),
    texts: entries.map(([textId, text]) => ({ id: textId, title: oneLine(text.title) })),
  };
  await store.write(manifestPath(id), stringify(info, { lineWidth: 0 }));
}

function readInfo(source: string, fileId: string): ExportSnapshotInfo | null {
  let data: unknown;
  try {
    data = parse(source);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) {
    return null;
  }
  const d = data as Record<string, unknown>;
  const texts = Array.isArray(d['texts']) ? d['texts'] : [];
  return {
    exportId: typeof d['exportId'] === 'string' ? d['exportId'] : fileId,
    createdAt: typeof d['createdAt'] === 'string' ? d['createdAt'] : '',
    format: typeof d['format'] === 'string' ? d['format'] : 'docx',
    targets: Array.isArray(d['targets']) ? d['targets'].filter((t): t is string => typeof t === 'string') : [],
    texts: texts
      .filter((t): t is { id: string; title?: unknown } => typeof t === 'object' && t !== null && typeof (t as { id?: unknown }).id === 'string')
      .map((t) => ({ id: t.id, title: typeof t.title === 'string' ? t.title : '' })),
  };
}

/** Newest first. Unreadable manifests are skipped. */
export async function listExportSnapshots(store: ProjectStore): Promise<ExportSnapshotInfo[]> {
  const result: ExportSnapshotInfo[] = [];
  for (const name of await store.list(EXPORTS_DIR)) {
    if (!name.endsWith('.yaml')) continue;
    const info = readInfo(await store.read(`${EXPORTS_DIR}/${name}`), name.slice(0, -5));
    if (info) result.push(info);
  }
  return result.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
}

/** The snapshot of an export, or null when it was deleted or never kept. */
export async function loadExportSnapshot(store: ProjectStore, exportId: string): Promise<ExportSnapshot | null> {
  const id = safeId(exportId);
  if (!(await store.exists(manifestPath(id)))) {
    return null;
  }
  const info = readInfo(await store.read(manifestPath(id)), id);
  if (!info) {
    return null;
  }
  const texts: Record<string, { title: string; paragraphs: string[] }> = {};
  for (const entry of info.texts) {
    const path = `${folder(id)}/${entry.id}.md`;
    if (!(await store.exists(path))) continue;
    const source = (await store.read(path)).replace(/\r\n?/g, '\n');
    const rest = source.replace(/^# [^\n]*\n?/, '').replace(/^\n+/, '').replace(/\n+$/, '');
    texts[entry.id] = { title: entry.title, paragraphs: rest === '' ? [] : rest.split('\n\n') };
  }
  return { exportId: info.exportId, createdAt: info.createdAt, texts };
}

export async function deleteExportSnapshot(store: ProjectStore, exportId: string): Promise<void> {
  const id = safeId(exportId);
  for (const name of await store.list(folder(id))) {
    await store.remove(`${folder(id)}/${name}`);
  }
  await store.remove(manifestPath(id));
}
