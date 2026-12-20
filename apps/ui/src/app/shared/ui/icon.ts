import { Component, computed, input } from '@angular/core';

/** Shapes drawn in more than one place or belonging to no domain list, as path data on a 24x24 grid. */
export const ICONS = {
  bolt: 'M13 3 5 14h6l-1 7 8-11h-6z',
  clock: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3 2',
  refresh: 'M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5',
  shield: 'M12 3l7 3v5c0 4.5-3 8.500-7 10-4-1.500-7-5.500-7-10V6z',
  sparkle: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z',
  warning: 'M12 4 2.5 20h19zM12 10v4M12 17h.01',
  calendar: 'M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 10h16M9 3v4M15 3v4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  'chevron-down': 'M6 9l6 6 6-6',
  close: 'M18 6 6 18m0-12 12 12',
  'collapse-all': 'M7 4l5 5 5-5M7 20l5-5 5 5',
  'expand-all': 'M7 9l5-5 5 5M7 15l5 5 5-5',
  document: 'M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM14 3v5h5M9 13h6M9 17h6',
  'eye-off': 'M3 3l18 18M10.6 5.1A10.9 10.9 0 0 1 12 5c6 0 9.5 7 9.5 7a17.6 17.6 0 0 1-2.9 3.8M6.6 6.6C4 8.400 2.500 12 2.500 12S6 19 12 19a9.600 9.600 0 0 0 4.400-1.100M9.900 9.900a3 3 0 0 0 4.200 4.200',
  external: 'M13 5h6v6M19 5l-8 8M17 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h4',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  graph: 'M3.5 7a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M15.5 6a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M9.5 18a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M8 8l3 8M16.5 8l-3.5 8M8.5 7h7',
  'panel-right': 'M6 4.5h12a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17V7A2.5 2.5 0 0 1 6 4.5zM14.5 4.5v15',
  map: 'M3 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M17 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M10 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 6h10M6.5 7.7l4.5 8.6M17.5 7.7l-4.5 8.6',
  pencil: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
  pin: 'M12 17v5M9 3h6l-1 7 3 3v2H7v-2l3-3z',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z',
} as const;

export type IconName = keyof typeof ICONS;

/**
 * Every stroke icon, on a native `<svg>` so that the classes and CSS of the context apply to it. The defaults
 * are presentation attributes: any style rule wins over them. `name` picks a shape of `ICONS`, `d` draws the
 * path of a domain list (navigation, sheet types).
 */
@Component({
  selector: 'svg[wyon-icon]',
  template: '<svg:path [attr.d]="path()" />@if (shade()) {<svg:path class="fill" [attr.d]="shade()" />}',
  host: {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    '[attr.stroke-width]': 'thickness()',
  },
})
export class Icon {
  readonly name = input<IconName | null>(null);
  readonly d = input('');
  /** Stroke width. Not named `stroke`: a static attribute of the template would replace the stroke colour. */
  readonly thickness = input<number | string>(1.7);
  /** Part of the shape filled lightly, to show a state (`svg .fill` of the button). */
  readonly shade = input('');
  protected readonly path = computed(() => {
    const name = this.name();
    return name === null ? this.d() : ICONS[name];
  });
}
