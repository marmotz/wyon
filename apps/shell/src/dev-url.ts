/** The dev-server URL to load, only for a local, unpackaged run (`npm run dev`); otherwise null. */
export function devServerUrl(value: string | undefined, packaged: boolean): string | null {
  if (packaged || !value) return null;
  try {
    const url = new URL(value);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    return url.protocol === 'http:' && local ? url.href : null;
  } catch {
    return null;
  }
}

/** True when a navigation stays on the dev server (live reload); always false outside dev mode. */
export function isDevNavigation(target: string, devUrl: string | null): boolean {
  if (!devUrl) return false;
  try {
    return new URL(target).origin === new URL(devUrl).origin;
  } catch {
    return false;
  }
}
