/** Ids of the hues a progress status can take. The interface maps each one to its CSS colours (D84). */
export const STATUS_COLORS = ['orange', 'green', 'blue', 'red', 'purple', 'teal', 'pink', 'yellow', 'brown', 'gray'] as const;

export type StatusColor = (typeof STATUS_COLORS)[number];

export function isStatusColor(value: unknown): value is StatusColor {
  return typeof value === 'string' && (STATUS_COLORS as readonly string[]).includes(value);
}

/** Picks the first hue not yet used; once all are used, cycles through them. */
export function autoColor(used: readonly string[]): StatusColor {
  const free = STATUS_COLORS.find((color) => !used.includes(color));
  return free ?? STATUS_COLORS[used.length % STATUS_COLORS.length]!;
}
