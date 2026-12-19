import { arcColor, arcLetter } from './arc-colors';

/** One cell of an arc line: the arc is in this row, runs through it, or is not there. */
export type ArcCell = 'on' | 'through' | 'off';

export interface ArcLane {
  readonly name: string;
  readonly color: string;
  readonly letter: string;
  readonly textIds: readonly string[];
  /** One per row, top to bottom. */
  readonly cells: readonly ArcCell[];
  /** `links[i]` is true when the line crosses the space above row `i`. */
  readonly links: readonly boolean[];
}

/** The line of each arc down a strip whose rows hold one or several entries; an arc with nothing on the strip has none. */
export function arcLanes(rows: readonly (readonly string[])[], arcs: readonly { readonly name: string; readonly textIds: readonly string[] }[]): ArcLane[] {
  return arcs.map((arc, index) => {
    const on = rows.map((ids) => ids.some((id) => arc.textIds.includes(id)));
    const first = on.indexOf(true);
    const last = on.lastIndexOf(true);
    return {
      name: arc.name,
      color: arcColor(index),
      letter: arcLetter(index),
      textIds: arc.textIds,
      cells: on.map((here, i) => (here ? 'on' : i > first && i < last ? 'through' : 'off')),
      links: Array.from({ length: rows.length + 1 }, (_, i) => first !== -1 && i > first && i <= last),
    };
  }).filter((lane) => lane.cells.includes('on'));
}
