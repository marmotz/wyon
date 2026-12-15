/** A link as written in one sheet. The label is the sheet's own point of view ("father of"). */
export interface SheetLink {
  readonly to: string;
  readonly label?: string;
}

export interface LinkedSheet {
  readonly id: string;
  readonly links: readonly SheetLink[];
}

export type LinkIssueKind = 'missing-reverse' | 'unknown-target' | 'self-link' | 'duplicate-link';

export interface LinkIssue {
  readonly kind: LinkIssueKind;
  readonly from: string;
  readonly to: string;
}

function withLink(sheet: LinkedSheet, link: SheetLink): LinkedSheet {
  const others = sheet.links.filter((l) => l.to !== link.to);
  return { ...sheet, links: [...others, link] };
}

/** Writes the link in BOTH sheets (each with its own label). Other sheets are untouched. */
export function declareLink(
  sheets: readonly LinkedSheet[],
  a: string,
  b: string,
  labelFromA?: string,
  labelFromB?: string,
): LinkedSheet[] {
  if (a === b) {
    return [...sheets];
  }
  return sheets.map((sheet) => {
    if (sheet.id === a) {
      return withLink(sheet, labelFromA === undefined ? { to: b } : { to: b, label: labelFromA });
    }
    if (sheet.id === b) {
      return withLink(sheet, labelFromB === undefined ? { to: a } : { to: a, label: labelFromB });
    }
    return sheet;
  });
}

/** Removes the link from both sheets. */
export function removeLink(sheets: readonly LinkedSheet[], a: string, b: string): LinkedSheet[] {
  return sheets.map((sheet) => {
    if (sheet.id === a) {
      return { ...sheet, links: sheet.links.filter((l) => l.to !== b) };
    }
    if (sheet.id === b) {
      return { ...sheet, links: sheet.links.filter((l) => l.to !== a) };
    }
    return sheet;
  });
}

/** Consistency check run when a project opens. Never throws, never changes anything. */
export function checkLinks(sheets: readonly LinkedSheet[]): LinkIssue[] {
  const byId = new Map(sheets.map((s) => [s.id, s]));
  const issues: LinkIssue[] = [];
  for (const sheet of sheets) {
    const seen = new Set<string>();
    for (const link of sheet.links) {
      if (link.to === sheet.id) {
        issues.push({ kind: 'self-link', from: sheet.id, to: link.to });
        continue;
      }
      if (seen.has(link.to)) {
        issues.push({ kind: 'duplicate-link', from: sheet.id, to: link.to });
        continue;
      }
      seen.add(link.to);
      const target = byId.get(link.to);
      if (!target) {
        issues.push({ kind: 'unknown-target', from: sheet.id, to: link.to });
      } else if (!target.links.some((l) => l.to === sheet.id)) {
        issues.push({ kind: 'missing-reverse', from: sheet.id, to: link.to });
      }
    }
  }
  return issues;
}

/**
 * Tolerant reading: a link declared on one side only still exists. Returns the neighbours of a
 * sheet from the union of both directions, so an outside edit that touched one file loses nothing.
 */
export function neighbours(sheets: readonly LinkedSheet[], id: string): string[] {
  const known = new Set(sheets.map((s) => s.id));
  const result = new Set<string>();
  for (const sheet of sheets) {
    for (const link of sheet.links) {
      if (sheet.id === id && link.to !== id && known.has(link.to)) {
        result.add(link.to);
      } else if (link.to === id && sheet.id !== id) {
        result.add(sheet.id);
      }
    }
  }
  return [...result];
}

/** Adds the missing side of one-sided links (no label). Never deletes anything. */
export function repairLinks(sheets: readonly LinkedSheet[]): LinkedSheet[] {
  let result = [...sheets];
  for (const issue of checkLinks(sheets)) {
    if (issue.kind === 'missing-reverse') {
      result = result.map((s) => (s.id === issue.to ? withLink(s, { to: issue.from }) : s));
    }
  }
  return result;
}
