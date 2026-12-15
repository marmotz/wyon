const PREFIX = 'wyon_';

/** Word bookmark names allow letters, digits and underscore. Any other character is escaped reversibly. */
export function bookmarkName(textId: string): string {
  return PREFIX + textId.replace(/[^A-Za-z0-9]/g, (c) => `_x${c.charCodeAt(0).toString(16)}_`);
}

export function textIdFromBookmark(name: string): string | null {
  if (!name.startsWith(PREFIX)) {
    return null;
  }
  return name.slice(PREFIX.length).replace(/_x([0-9a-f]+)_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

export const EXPORT_ID_PROPERTY = 'WyonExportId';
