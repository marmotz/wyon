/** Colours of the arc lines (structure.md). Never the only cue: every arc also has a letter and its name. */
export const ARC_COLORS = ['#d6336c', '#1c7ed6', '#2f9e44', '#e8590c', '#7048e8', '#0c8599', '#a61e4d', '#5c940d'] as const;

/** Colour of an arc, from its position in the sorted list of arcs. */
export const arcColor = (index: number): string => ARC_COLORS[index % ARC_COLORS.length]!;

/** Letter shown on the arc line: A, B, C... then A1, B1... */
export function arcLetter(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  const round = Math.floor(index / 26);
  return round === 0 ? letter : `${letter}${round}`;
}
