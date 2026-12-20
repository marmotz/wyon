import { ElementRef, afterRenderEffect, inject } from '@angular/core';

/**
 * Scrolls a list to the row of the open file, once each time another file is opened: what the author scrolls or
 * filters afterwards is left alone. `rows` is read so that a row drawn later (list still loading) is found too.
 * Call it from the constructor of the list.
 */
export function revealCurrent(current: () => string | null | undefined, rows: () => unknown, selector: (id: string) => string): void {
  const host: ElementRef<HTMLElement> = inject(ElementRef);
  let revealed: string | null = null;
  afterRenderEffect(() => {
    const id = current() ?? null;
    rows();
    if (id === revealed) return;
    if (!id) {
      revealed = null;
      return;
    }
    const row = host.nativeElement.querySelector(selector(id));
    if (!row) return;
    row.scrollIntoView?.({ block: 'nearest' });
    revealed = id;
  });
}
