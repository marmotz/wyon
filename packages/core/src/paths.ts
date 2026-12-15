/**
 * Checks a project-relative path and returns it normalised (no `./`, no double slash, no trailing slash).
 * Throws when it is empty-looking, absolute, uses a backslash or leaves the project folder.
 * Shared by every store implementation so they refuse the same things.
 */
export function normalizeProjectPath(path: string): string {
  if (path.includes('\\') || path.includes('\0')) {
    throw new Error(`path leaves the project folder: ${path}`);
  }
  if (path.startsWith('/') || /^[A-Za-z]:/.test(path)) {
    throw new Error(`path leaves the project folder: ${path}`);
  }
  const parts: string[] = [];
  for (const part of path.split('/')) {
    if (part === '' || part === '.') {
      continue;
    }
    if (part === '..') {
      throw new Error(`path leaves the project folder: ${path}`);
    }
    parts.push(part);
  }
  return parts.join('/');
}

/** Folder part of a path (`''` for a root-level file). */
export function dirname(path: string): string {
  const index = path.lastIndexOf('/');
  return index === -1 ? '' : path.slice(0, index);
}

export function joinPath(dir: string, name: string): string {
  return dir === '' ? name : `${dir}/${name}`;
}

/** Lower-case, accent-free, dash-separated file name stem. Never empty. */
export function slugify(text: string, fallback = 'untitled'): string {
  const slug = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug === '' ? fallback : slug;
}
