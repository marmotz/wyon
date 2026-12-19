import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { STATUS_COLORS, WyonError, autoColor, type ProjectStatus, type StatusColor } from '@wyon/core';
import { WYON_API } from '../core/api/wyon-api';
import { StatusStore } from '../core/project/status-store';
import { Notifier } from '../core/util/notifier';
import { ColorSelect } from '../shared/ui/color-select';
import { DeleteButton } from '../shared/ui/delete-button';
import type { SelectOption } from '../shared/ui/select';
import { Button } from '../shared/ui/button';
import { StatusChip } from '../shared/ui/status-chip';
import { List } from '../shared/ui/list';

interface StatusDraft {
  id: string;
  name: string;
  color: StatusColor;
  /** True once the status exists in the project: its id is then fixed (texts and sheets refer to it). */
  saved: boolean;
}

/** Progress statuses of the open project: id, name and colour, edited from the project home. */
@Component({
  selector: 'wyon-status-editor',
  imports: [List, StatusChip, Button, TranslocoPipe, ColorSelect, DeleteButton],
  template: `
    <div class="status-editor" data-testid="status-editor">
      <h3>{{ 'settings.statuses' | transloco }}</h3>
      @if (message(); as text) {
        <p class="error small" role="alert" data-testid="status-error">{{ text }}</p>
      }
      <ul wyon-list variant="lines" data-testid="status-list">
        @for (s of drafts(); track $index; let i = $index) {
          <li class="row wrap deletable" data-testid="status-row">
            <input
              type="text"
              [attr.aria-label]="'settings.status-id' | transloco"
              [value]="s.id"
              [readOnly]="s.saved"
              (input)="edit(i, 'id', $event)"
              (change)="save()"
              data-testid="status-id"
            />
            <input
              type="text"
              [attr.aria-label]="'settings.status-name' | transloco"
              [placeholder]="starterName(s.id)"
              [value]="s.name"
              (input)="edit(i, 'name', $event)"
              (change)="save()"
              data-testid="status-name"
            />
            <wyon-color-select [options]="colorOptions()" [label]="'settings.status-color' | transloco" [value]="s.color" (valueChange)="setColor(i, $event)" testId="status-color" />
            <span wyon-status-chip [color]="s.color" data-testid="status-preview">{{ s.name || starterName(s.id) || s.id }}</span>
            <wyon-delete-button [label]="'sheet.link-remove' | transloco" (pressed)="remove(i)" testId="status-remove" />
          </li>
        }
      </ul>
      <div class="row">
        <button type="button" wyon-button (click)="add()" data-testid="status-add">{{ 'settings.status-add' | transloco }}</button>
      </div>
    </div>
  `,
})
export class StatusEditor {
  private readonly api = inject(WYON_API);
  private readonly store = inject(StatusStore);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);

  protected readonly colorOptions = computed<SelectOption[]>(() => STATUS_COLORS.map((c) => ({ id: c, label: this.transloco.translate(`settings.status-color.${c}`), color: c })));
  protected readonly drafts = signal<StatusDraft[]>([]);
  protected readonly message = signal<string | null>(null);

  constructor() {
    effect(() => {
      const statuses = this.store.statuses();
      untracked(() => this.drafts.update((list) => [...statuses.map(toDraft), ...list.filter((d) => !d.saved && d.id.trim() === '')]));
    });
  }

  protected starterName(id: string): string {
    return id.trim() === '' ? '' : this.transloco.translate(`status.${id}`);
  }

  protected edit(index: number, key: 'id' | 'name', event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.drafts.update((list) => list.map((d, i) => (i === index ? { ...d, [key]: text } : d)));
  }

  protected setColor(index: number, value: string): void {
    const color = value as StatusColor;
    this.drafts.update((list) => list.map((d, i) => (i === index ? { ...d, color } : d)));
    void this.save();
  }

  protected add(): void {
    const color = autoColor(this.drafts().map((d) => d.color));
    this.drafts.update((list) => [...list, { id: '', name: '', color, saved: false }]);
  }

  protected remove(index: number): void {
    this.drafts.update((list) => list.filter((_, i) => i !== index));
    void this.save();
  }

  /** Writes the list to the project; a refusal puts the stored statuses back and says why. */
  protected async save(): Promise<void> {
    const statuses: ProjectStatus[] = this.drafts()
      .filter((d) => d.id.trim() !== '')
      .map((d) => (d.name.trim() === '' ? { id: d.id.trim(), color: d.color } : { id: d.id.trim(), name: d.name, color: d.color }));
    const current = this.store.statuses();
    if (JSON.stringify(statuses) === JSON.stringify(current)) {
      return;
    }
    this.message.set(null);
    try {
      const next = await this.api.updateProjectSettings({ statuses });
      this.store.apply(next.statuses);
    } catch (error) {
      const removed = current.find((c) => !statuses.some((s) => s.id === c.id));
      if (error instanceof WyonError && error.code === 'invalid' && removed) {
        this.message.set(this.transloco.translate('settings.status-in-use', { id: removed.id }));
      } else {
        this.notifier.error(error);
      }
      this.drafts.set(current.map(toDraft));
    }
  }
}

function toDraft(s: ProjectStatus): StatusDraft {
  return { id: s.id, name: s.name ?? '', color: s.color as StatusColor, saved: true };
}
