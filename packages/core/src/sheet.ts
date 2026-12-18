import { FieldReader, linkData, listData, withExtra, type ReadIssue } from './entity';
import { readFrontMatter, writeFrontMatter } from './front-matter';
import type { SheetLink } from './links';
import { fieldDefs, isSheetType } from './sheet-types';

/** A text where an element appears, possibly only planned so far (D41). */
export interface Appearance {
  readonly text: string;
  readonly planned?: boolean;
}

/** Custom avatar of a sheet: an initial on a colored background, or an image stored in the project. */
export type SheetAvatar = { readonly color: string } | { readonly image: string };

const AVATAR_COLOR = /^#[0-9a-f]{6}$/;

/** Project path of the image avatar of a sheet. */
export function avatarImagePath(id: string): string {
  return `avatars/${id}.png`;
}

/** A sheet of the bible (fiche). Every field is optional (D10). */
export interface Sheet {
  readonly id: string;
  /** One of {@link SHEET_TYPES}; kept as read when the file holds something else (tolerant reading). */
  readonly type: string;
  readonly title: string;
  readonly status?: string;
  readonly tags: readonly string[];
  /** Links as written in THIS file (T16). The other side lives in the other sheet. */
  readonly links: readonly SheetLink[];
  readonly appearances: readonly Appearance[];
  /** Custom avatar; absent means the default one. */
  readonly avatar?: SheetAvatar;
  /** Values of the fields known for the type, as written (possibly invalid: the check reports them). */
  readonly fields: Readonly<Record<string, unknown>>;
  /** Free prose: the notes. */
  readonly body: string;
  /** Unknown header keys, kept so that rewriting the file loses nothing (T12). */
  readonly extra: Readonly<Record<string, unknown>>;
  /** Things that could not be read as expected. Not written back. */
  readonly readIssues: readonly ReadIssue[];
  /** When the file was last saved (ISO 8601), as the store reports it. Set when a sheet is returned to a caller; never written. */
  readonly updatedAt?: string;
}

export type SheetParse = { readonly sheet: Sheet } | { readonly error: string };

function readAppearances(reader: FieldReader): Appearance[] {
  const value = reader.rest['appearances'];
  if (value === undefined || value === null) {
    delete reader.rest['appearances'];
    return [];
  }
  if (!Array.isArray(value)) {
    reader.issues.push({ field: 'appearances', reason: 'expected a list' });
    return [];
  }
  delete reader.rest['appearances'];
  const result: Appearance[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item !== '') {
      result.push({ text: item });
    } else if (typeof item === 'object' && item !== null && typeof (item as { text?: unknown }).text === 'string' && (item as { text: string }).text !== '') {
      const { text, planned } = item as { text: string; planned?: unknown };
      result.push(planned === true ? { text, planned: true } : { text });
    } else {
      reader.issues.push({ field: 'appearances', reason: 'an appearance without a text was ignored' });
    }
  }
  return result;
}

/** Reads `avatar` tolerantly: an invalid shape is reported and left in `rest` (so it survives a rewrite). */
function readAvatar(reader: FieldReader, id: string): SheetAvatar | undefined {
  const value = reader.rest['avatar'];
  if (value === undefined || value === null) {
    delete reader.rest['avatar'];
    return undefined;
  }
  const record = typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
  const keys = record ? Object.keys(record) : [];
  if (record && keys.length === 1) {
    const { color, image } = record;
    if (keys[0] === 'color' && typeof color === 'string' && AVATAR_COLOR.test(color)) {
      delete reader.rest['avatar'];
      return { color };
    }
    if (keys[0] === 'image' && typeof image === 'string' && image === avatarImagePath(id)) {
      delete reader.rest['avatar'];
      return { image };
    }
  }
  reader.issues.push({ field: 'avatar', reason: 'expected { color: "#rrggbb" } or { image: "avatars/<id>.png" }' });
  return undefined;
}

/** Reads a sheet file. An error is returned only when nothing can be made of the file (entirely unreadable). */
export function parseSheet(source: string): SheetParse {
  const front = readFrontMatter(source);
  if (!front) {
    return { error: 'no readable front matter' };
  }
  const reader = new FieldReader(front.data);
  const id = reader.string('id');
  if (id === undefined || id === '') {
    return { error: 'no id' };
  }
  const type = reader.string('type') ?? '';
  const title = reader.string('title') ?? '';
  const status = reader.string('status');
  const tags = reader.stringList('tags');
  const links = reader.links('links');
  const appearances = readAppearances(reader);
  const avatar = readAvatar(reader, id);
  const fields: Record<string, unknown> = {};
  if (isSheetType(type)) {
    for (const def of fieldDefs(type)) {
      if (def.name in reader.rest) {
        const value = reader.any(def.name);
        // `birthDate: 1950` is natural to type: read it as the text "1950".
        fields[def.name] = def.kind === 'date' && typeof value === 'number' && Number.isFinite(value) ? String(value) : value;
      }
    }
  }
  return {
    sheet: {
      id,
      type,
      title,
      ...(status === undefined ? {} : { status }),
      tags,
      links,
      appearances,
      ...(avatar === undefined ? {} : { avatar }),
      fields,
      body: front.body,
      extra: reader.rest,
      readIssues: reader.issues,
    },
  };
}

/** Deterministic text of a sheet file (T40): same sheet, same bytes. */
export function serializeSheet(sheet: Sheet): string {
  const known = isSheetType(sheet.type) ? fieldDefs(sheet.type).map((d) => d.name) : [];
  const data: Record<string, unknown> = {
    id: sheet.id,
    ...(sheet.type === '' ? {} : { type: sheet.type }),
    ...(sheet.title === '' ? {} : { title: sheet.title }),
    status: sheet.status,
    tags: listData(sheet.tags),
    links: linkData(sheet.links),
    appearances: sheet.appearances.length === 0 ? undefined : sheet.appearances.map((a) => (a.planned ? { text: a.text, planned: true } : { text: a.text })),
    avatar: sheet.avatar === undefined ? undefined : 'color' in sheet.avatar ? { color: sheet.avatar.color } : { image: sheet.avatar.image },
  };
  for (const name of known) {
    if (sheet.fields[name] !== undefined) {
      data[name] = sheet.fields[name];
    }
  }
  for (const [name, value] of Object.entries(sheet.fields)) {
    if (!known.includes(name) && value !== undefined) {
      data[name] = value;
    }
  }
  return writeFrontMatter(withExtra(data, sheet.extra), sheet.body);
}
