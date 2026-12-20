export interface Notice {
  name: string;
  license: string;
  text: string;
}
export interface Metafile {
  inputs: Record<string, unknown>;
}
export function parseAngularNotices(content: string): Notice[];
export function collectBundledPackages(metafile: Metafile, baseDir: string): Notice[];
export function renderNotices(entries: Notice[]): string;
export function buildNotices(options: { angularFile: string; metafile: Metafile; baseDir: string }): string;
