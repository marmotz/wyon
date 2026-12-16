import type { SheetType } from '@wyon/core';

/** Stroke icons of the sheet types, drawn on a 24x24 grid like the navigation ones (see `nav-icons.ts`). */
export const SHEET_TYPE_ICONS: Readonly<Record<SheetType, string>> = {
  character: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  place: 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  object: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  organization: 'M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6',
  event: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  idea: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z',
  environment: 'M12 21v-5M12 3l6 8h-3l4 6H5l4-6H6z',
  documentation: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',
};
