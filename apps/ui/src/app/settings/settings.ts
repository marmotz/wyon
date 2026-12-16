import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { StartupMode, StatusDef } from '@wyon/core';
import { comboFromEvent } from '../core/commands/combo';
import { CommandRegistry } from '../core/commands/command-registry';
import { LanguageService } from '../core/i18n/i18n';
import { AppSettingsService } from '../core/settings/app-settings.service';
import { PALETTES, UiPrefs, type Palette, type PanelSide, type Theme } from '../core/settings/ui-prefs';

interface StatusDraft {
  id: string;
  name: string;
}

/** Application-wide settings (all projects); the project settings live on the project home. Sensible defaults everywhere (D9). */
@Component({
  selector: 'wyon-settings',
  imports: [TranslocoPipe],
  template: `
    <section class="page" data-testid="settings">
      <h1>{{ 'nav.settings' | transloco }}</h1>

      <div class="grid2">
        <label class="field">
          <span>{{ 'settings.language' | transloco }}</span>
          <select (change)="switchLanguage($event)" data-testid="interface-language">
            @for (pack of languages.packs(); track pack.code) {
              <option [value]="pack.code" [selected]="pack.code === languages.active()">{{ pack.name }}</option>
            }
          </select>
        </label>
        <label class="field">
          <span>{{ 'settings.startup' | transloco }}</span>
          <select (change)="setStartup($event)" data-testid="startup">
            <option value="home" [selected]="app.settings().startup === 'home'">{{ 'settings.startup.home' | transloco }}</option>
            <option value="last-project" [selected]="app.settings().startup === 'last-project'">{{ 'settings.startup.last' | transloco }}</option>
          </select>
        </label>
        <label class="field">
          <span>{{ 'settings.versions-kept' | transloco }}</span>
          <input type="number" min="0" [value]="app.settings().versionsKept" (change)="setVersions($event)" data-testid="versions-kept" />
          <small class="muted">{{ 'settings.versions-kept-hint' | transloco }}</small>
        </label>
      </div>

      <h2>{{ 'settings.display' | transloco }}</h2>
      <div class="grid2">
        <label class="field">
          <span>{{ 'settings.theme' | transloco }}</span>
          <select (change)="setTheme($event)" data-testid="theme">
            <option value="light" [selected]="prefs.prefs().theme === 'light'">{{ 'settings.theme.light' | transloco }}</option>
            <option value="dark" [selected]="prefs.prefs().theme === 'dark'">{{ 'settings.theme.dark' | transloco }}</option>
          </select>
        </label>
        <div class="field" role="group" [attr.aria-label]="'settings.palette' | transloco">
          <span>{{ 'settings.palette' | transloco }}</span>
          <div class="palette-choices" data-testid="palette">
            @for (p of palettes; track p) {
              <button
                type="button"
                class="palette-choice"
                [attr.data-palette-preview]="p"
                [attr.data-theme-preview]="prefs.prefs().theme"
                [attr.aria-pressed]="prefs.prefs().palette === p"
                (click)="setPalette(p)"
                [attr.data-testid]="'palette-' + p"
              >
                <span class="swatch" aria-hidden="true"></span>{{ 'settings.palette.' + p | transloco }}
              </button>
            }
          </div>
        </div>
        <label class="field">
          <span>{{ 'settings.panel-side' | transloco }}</span>
          <select (change)="setSide($event)" data-testid="panel-side">
            <option value="right" [selected]="prefs.prefs().panelSide === 'right'">{{ 'settings.side.right' | transloco }}</option>
            <option value="left" [selected]="prefs.prefs().panelSide === 'left'">{{ 'settings.side.left' | transloco }}</option>
          </select>
        </label>
      </div>

      <h2>{{ 'settings.statuses' | transloco }}</h2>
      <div (focusout)="saveStatuses()" data-testid="status-editor">
      <ul class="plain list" data-testid="status-list">
        @for (s of statuses(); track $index; let i = $index) {
          <li class="row wrap">
            <input type="text" [attr.aria-label]="'settings.status-id' | transloco" [value]="s.id" (input)="editStatus(i, 'id', $event)" data-testid="status-id" />
            <input type="text" [attr.aria-label]="'settings.status-name' | transloco" [placeholder]="starterName(s.id)" [value]="s.name" (input)="editStatus(i, 'name', $event)" />
            <button type="button" class="btn ghost" (click)="removeStatus(i)" data-testid="status-remove">{{ 'sheet.link-remove' | transloco }}</button>
          </li>
        }
      </ul>
      <div class="row">
        <button type="button" class="btn" (click)="addStatus()" data-testid="status-add">{{ 'settings.status-add' | transloco }}</button>
      </div>
      </div>

      <h2>{{ 'settings.shortcuts' | transloco }}</h2>
      <p class="muted small">{{ 'settings.shortcuts-hint' | transloco }}</p>
      @if (shortcutMessage(); as message) {
        <p class="error small" role="alert" data-testid="shortcut-conflict">{{ message }}</p>
      }
      <table class="table" data-testid="shortcut-table">
        <tbody>
          @for (c of commands(); track c.id) {
            <tr>
              <th scope="row">{{ c.labelKey | transloco }}</th>
              <td>
                <input
                  type="text"
                  readonly
                  [attr.aria-label]="c.labelKey | transloco"
                  [value]="registry.shortcutOf(c.id) ?? ''"
                  [placeholder]="'settings.shortcut-none' | transloco"
                  (keydown)="captureShortcut($event, c.id)"
                  [attr.data-testid]="'shortcut-' + c.id"
                />
              </td>
              <td>
                @if (registry.shortcutOverrides()[c.id] !== undefined) {
                  <button type="button" class="btn ghost" (click)="resetShortcut(c.id)" [attr.data-testid]="'shortcut-reset-' + c.id">{{ 'settings.shortcut-reset' | transloco }}</button>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
    </section>
  `,
})
export class Settings {
  protected readonly app = inject(AppSettingsService);
  protected readonly languages = inject(LanguageService);
  protected readonly prefs = inject(UiPrefs);
  protected readonly registry = inject(CommandRegistry);
  private readonly transloco = inject(TranslocoService);

  protected readonly palettes = PALETTES;
  protected readonly statuses = signal<StatusDraft[]>([]);
  protected readonly shortcutMessage = signal<string | null>(null);

  protected readonly commands = computed(() => this.registry.all());

  constructor() {
    effect(() => {
      const statuses = this.app.settings().statuses;
      untracked(() => this.statuses.set(statuses.map((s) => ({ id: s.id, name: s.name ?? '' }))));
    });
  }

  private value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected starterName(id: string): string {
    return this.transloco.translate(`status.${id}`);
  }

  protected async switchLanguage(event: Event): Promise<void> {
    await this.languages.switch(this.value(event));
  }

  protected setStartup(event: Event): void {
    void this.app.update({ startup: this.value(event) as StartupMode });
  }

  protected setVersions(event: Event): void {
    void this.app.update({ versionsKept: Number(this.value(event)) });
  }

  protected setTheme(event: Event): void {
    this.prefs.set({ theme: this.value(event) as Theme });
  }

  protected setPalette(palette: Palette): void {
    this.prefs.set({ palette });
  }

  protected setSide(event: Event): void {
    this.prefs.set({ panelSide: this.value(event) as PanelSide });
  }

  protected editStatus(index: number, key: 'id' | 'name', event: Event): void {
    const text = this.value(event);
    this.statuses.update((list) => list.map((s, i) => (i === index ? { ...s, [key]: text } : s)));
  }

  protected addStatus(): void {
    this.statuses.update((list) => [...list, { id: '', name: '' }]);
  }

  protected removeStatus(index: number): void {
    this.statuses.update((list) => list.filter((_, i) => i !== index));
    void this.saveStatuses();
  }

  protected async saveStatuses(): Promise<void> {
    const statuses: StatusDef[] = this.statuses().filter((s) => s.id.trim() !== '').map((s) => (s.name.trim() === '' ? { id: s.id } : { id: s.id, name: s.name }));
    if (JSON.stringify(statuses) === JSON.stringify(this.app.settings().statuses)) {
      return;
    }
    await this.app.update({ statuses });
  }

  protected async captureShortcut(event: KeyboardEvent, id: string): Promise<void> {
    if (event.key === 'Tab') {
      return;
    }
    event.preventDefault();
    this.shortcutMessage.set(null);
    if (event.key === 'Backspace' || event.key === 'Delete') {
      await this.resetShortcut(id);
      return;
    }
    const combo = comboFromEvent(event);
    if (combo === null || (!/^(Mod|Alt)\+/.test(combo) && !/^F\d+$/.test(combo))) {
      return;
    }
    const clash = this.registry.conflictOf(combo, id);
    if (clash) {
      this.shortcutMessage.set(this.transloco.translate('settings.shortcut-conflict', { combo, command: this.transloco.translate(clash.labelKey) }));
      return;
    }
    await this.app.update({ shortcuts: { ...this.app.settings().shortcuts, [id]: combo } });
  }

  protected async resetShortcut(id: string): Promise<void> {
    const { [id]: _removed, ...rest } = this.app.settings().shortcuts;
    await this.app.update({ shortcuts: rest });
  }
}
