import type { SheetLink } from './links';

/** Something in an entity's header that could not be read as expected. Never fatal (D23). */
export interface ReadIssue {
  readonly field: string;
  readonly reason: string;
}

/**
 * Reads known keys out of a front matter mapping. What is taken is removed from `rest`; whatever is
 * left (unknown keys, and known keys holding an unusable value) stays in `rest` so it is written back
 * untouched (T12: unknown keys are preserved).
 */
export class FieldReader {
  readonly rest: Record<string, unknown>;
  readonly issues: ReadIssue[] = [];

  constructor(data: Readonly<Record<string, unknown>>) {
    this.rest = { ...data };
  }

  /** The value of `key` as a string, undefined when absent. A wrong type is reported and left in `rest`. */
  string(key: string): string | undefined {
    const value = this.rest[key];
    if (value === undefined || value === null) {
      delete this.rest[key];
      return undefined;
    }
    if (typeof value === 'string') {
      delete this.rest[key];
      return value;
    }
    this.issues.push({ field: key, reason: 'expected text' });
    return undefined;
  }

  /** Like {@link string}, but also accepts a bare number (`date: 1950`). */
  scalar(key: string): string | undefined {
    const value = this.rest[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      delete this.rest[key];
      return String(value);
    }
    return this.string(key);
  }

  /** A list of strings. Bad items are dropped and reported; a value that is not a list stays in `rest`. */
  stringList(key: string): string[] {
    const value = this.rest[key];
    if (value === undefined || value === null) {
      delete this.rest[key];
      return [];
    }
    if (!Array.isArray(value)) {
      this.issues.push({ field: key, reason: 'expected a list' });
      return [];
    }
    delete this.rest[key];
    const items = value.filter((v): v is string => typeof v === 'string' && v !== '');
    if (items.length !== value.length) {
      this.issues.push({ field: key, reason: 'some items are not text and were ignored' });
    }
    return items;
  }

  /** `links: [{to, label?}]` (T16). Bad items are dropped and reported. */
  links(key: string): SheetLink[] {
    const value = this.rest[key];
    if (value === undefined || value === null) {
      delete this.rest[key];
      return [];
    }
    if (!Array.isArray(value)) {
      this.issues.push({ field: key, reason: 'expected a list' });
      return [];
    }
    delete this.rest[key];
    const links: SheetLink[] = [];
    for (const item of value) {
      if (typeof item === 'object' && item !== null && typeof (item as { to?: unknown }).to === 'string' && (item as { to: string }).to !== '') {
        const { to, label } = item as { to: string; label?: unknown };
        links.push(typeof label === 'string' && label !== '' ? { to, label } : { to });
      } else {
        this.issues.push({ field: key, reason: 'a link without a target was ignored' });
      }
    }
    return links;
  }

  /** Takes `key` whatever it holds (for values checked later against a field definition). */
  any(key: string): unknown {
    const value = this.rest[key];
    delete this.rest[key];
    return value;
  }
}

export function linkData(links: readonly SheetLink[]): { to: string; label?: string }[] | undefined {
  return links.length === 0 ? undefined : links.map((l) => (l.label === undefined ? { to: l.to } : { to: l.to, label: l.label }));
}

export function listData(list: readonly string[]): string[] | undefined {
  return list.length === 0 ? undefined : [...list];
}

/** Adds the entries of `extra` that are not already in `data` (known keys with a value win), keeping `extra`'s order. */
export function withExtra(data: Record<string, unknown>, extra: Readonly<Record<string, unknown>>): Record<string, unknown> {
  for (const [key, value] of Object.entries(extra)) {
    if (data[key] === undefined) {
      data[key] = value;
    }
  }
  return data;
}
