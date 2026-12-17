import { Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { StartupMode } from '@wyon/core';
import { comboFromEvent } from '../core/commands/combo';
import { CommandRegistry } from '../core/commands/command-registry';
import { LanguageService } from '../core/i18n/i18n';
import type { ChoiceOption } from '../shared/choice-select';
import { ColorSelect } from '../shared/color-select';
import { AppSettingsService } from '../core/settings/app-settings.service';
import { PALETTES, UiPrefs, type Palette, type PanelSide, type Theme } from '../core/settings/ui-prefs';

/** Application-wide settings (all projects); the project settings live on the project home. Sensible defaults everywhere (D9). */
@Component({
  selector: 'wyon-settings',
  imports: [TranslocoPipe, ColorSelect],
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
        <div class="field">
          <span>{{ 'settings.palette' | transloco }}</span>
          <wyon-color-select [options]="paletteOptions()" [label]="'settings.palette' | transloco" [theme]="prefs.prefs().theme" [value]="prefs.prefs().palette" (valueChange)="setPalette($any($event))" data-testid="palette" />
        </div>
        <label class="field">
          <span>{{ 'settings.panel-side' | transloco }}</span>
          <select (change)="setSide($event)" data-testid="panel-side">
            <option value="right" [selected]="prefs.prefs().panelSide === 'right'">{{ 'settings.side.right' | transloco }}</option>
            <option value="left" [selected]="prefs.prefs().panelSide === 'left'">{{ 'settings.side.left' | transloco }}</option>
          </select>
        </label>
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

  protected readonly paletteOptions = computed<ChoiceOption[]>(() => PALETTES.map((p) => ({ id: p, label: this.transloco.translate(`settings.palette.${p}`), palette: p })));
  protected readonly shortcutMessage = signal<string | null>(null);

  protected readonly commands = computed(() => this.registry.all());

  private value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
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
