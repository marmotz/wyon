import { readFrontMatter } from './front-matter';
import { checkLinks, type LinkIssue, type LinkedSheet, type SheetLink } from './links';
import type { ProjectStore } from './ports';

export interface UnreadableFile {
  readonly path: string;
  readonly reason: string;
}

export interface ProjectReport {
  readonly sheets: number;
  readonly issues: readonly LinkIssue[];
  /** Files that could not be read as sheets. Reading is tolerant: they never stop the check (T12). */
  readonly unreadable: readonly UnreadableFile[];
}

function linksOf(value: unknown): SheetLink[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const links: SheetLink[] = [];
  for (const item of value) {
    if (typeof item === 'object' && item !== null && typeof (item as { to?: unknown }).to === 'string') {
      const { to, label } = item as { to: string; label?: unknown };
      links.push(typeof label === 'string' ? { to, label } : { to });
    }
  }
  return links;
}

/** Consistency check run when a project opens (D55): reads every sheet and checks the links (T16). */
export async function checkProject(store: ProjectStore): Promise<ProjectReport> {
  const sheets: LinkedSheet[] = [];
  const unreadable: UnreadableFile[] = [];
  for (const name of await store.list('fiches')) {
    if (!name.endsWith('.md')) {
      continue;
    }
    const path = `fiches/${name}`;
    let source: string;
    try {
      source = await store.read(path);
    } catch (error) {
      unreadable.push({ path, reason: `cannot be read: ${(error as Error).message}` });
      continue;
    }
    const front = readFrontMatter(source);
    if (!front) {
      unreadable.push({ path, reason: 'no readable front matter' });
    } else if (typeof front.data['id'] !== 'string' || front.data['id'] === '') {
      unreadable.push({ path, reason: 'no id' });
    } else {
      sheets.push({ id: front.data['id'], links: linksOf(front.data['links']) });
    }
  }
  return { sheets: sheets.length, issues: checkLinks(sheets), unreadable };
}
