import { Component, computed, effect, inject, input } from '@angular/core';
import type { SheetSummary } from '@wyon/core';
import { BibleStore } from './bible-store';

const DARK_TEXT = '#111111';
const LIGHT_TEXT = '#ffffff';

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

/** WCAG contrast ratio between two `#rrggbb` colors. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** The text color (white or near black) that reads best on a `#rrggbb` background. */
export const avatarTextColor = (background: string): string =>
  contrastRatio(background, LIGHT_TEXT) >= contrastRatio(background, DARK_TEXT) ? LIGHT_TEXT : DARK_TEXT;

/** First letter of a sheet title, `?` when it has none. */
export const sheetInitial = (title: string): string => title.trim().charAt(0).toUpperCase() || '?';

/** Avatar of a sheet: its image, else its initial on its color, else its initial on the default accent. */
@Component({
  selector: 'wyon-sheet-avatar',
  styles: `
    :host { display: flex; flex: none; }
    .avatar { display: grid; place-items: center; width: var(--avatar-size, 2.1rem); height: var(--avatar-size, 2.1rem); flex: none; border-radius: 50%; background: var(--accent-soft); color: var(--accent); font-weight: 700; font-size: var(--avatar-font, inherit); object-fit: cover; }
  `,
  template: `
    @if (imageUrl(); as url) {
      <img class="avatar" [src]="url" alt="" data-testid="avatar-image" />
    } @else {
      <span class="avatar" aria-hidden="true" [style.background]="color()" [style.color]="textColor()" data-testid="avatar-initial">{{ initial() }}</span>
    }
  `,
})
export class SheetAvatar {
  readonly sheet = input.required<Pick<SheetSummary, 'id' | 'title' | 'avatar'>>();

  private readonly store = inject(BibleStore);

  protected readonly image = computed(() => {
    const avatar = this.sheet().avatar;
    return avatar && 'image' in avatar ? avatar.image : undefined;
  });
  protected readonly imageUrl = computed(() => (this.image() === undefined ? undefined : this.store.avatarUrls()[this.sheet().id]));
  protected readonly color = computed(() => {
    const avatar = this.sheet().avatar;
    return avatar && 'color' in avatar ? avatar.color : null;
  });
  protected readonly textColor = computed(() => {
    const color = this.color();
    return color === null ? null : avatarTextColor(color);
  });
  protected readonly initial = computed(() => sheetInitial(this.sheet().title));

  constructor() {
    effect(() => {
      if (this.image() !== undefined && this.imageUrl() === undefined) {
        void this.store.ensureAvatar(this.sheet().id);
      }
    });
  }
}
