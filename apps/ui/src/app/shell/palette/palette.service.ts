import { InjectionToken, Service, signal, type Provider } from '@angular/core';

/** An entry other than a command: a sheet, a text, a recent project... */
export interface PaletteItem {
  readonly id: string;
  readonly label: string;
  /** Short kind shown next to the label (already translated). */
  readonly hint?: string;
  readonly run: () => void | Promise<void>;
}

/**
 * Extension point: adds searchable entries to the palette ("go straight to a sheet, a text", D59).
 * Provide it with {@link providePaletteSource}; `search` runs in the injection context of the palette.
 */
export interface PaletteSource {
  readonly id: string;
  search(query: string): readonly PaletteItem[] | Promise<readonly PaletteItem[]>;
}

export const PALETTE_SOURCES = new InjectionToken<PaletteSource[]>('PALETTE_SOURCES');

export function providePaletteSource(factory: () => PaletteSource): Provider {
  return { provide: PALETTE_SOURCES, multi: true, useFactory: factory };
}

@Service()
export class PaletteService {
  readonly isOpen = signal(false);

  open(): void {
    this.isOpen.set(true);
  }

  close(): void {
    this.isOpen.set(false);
  }

  toggle(): void {
    this.isOpen.update((v) => !v);
  }
}
