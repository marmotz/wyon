import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { OpenTargetSetting, StartupMode } from '@wyon/core';
import { comboFromEvent } from '../core/commands/combo';
import { CommandRegistry } from '../core/commands/command-registry';
import { LanguageService } from '../core/i18n/i18n';
import { ColorSelect } from '../shared/ui/color-select';
import { Select, type SelectOption } from '../shared/ui/select';
import { AppSettingsService } from '../core/settings/app-settings.service';
import { PALETTES, UiPrefs, type Palette, type Theme } from '../core/settings/ui-prefs';
import { Button } from '../shared/ui/button';
import { Checkbox } from '../shared/ui/checkbox';
import { Field } from '../shared/ui/field';
import { Table } from '../shared/ui/table';
import { PageHeader } from '../shared/ui/page-header';

/** Application-wide settings (all projects); the project settings live on the project home. Sensible defaults everywhere (D9). */
@Component({
  selector: 'wyon-settings',
  imports: [PageHeader, Checkbox, RouterLink, Table, Button, TranslocoPipe, ColorSelect, Select, Field],
  template: `
    <section class="page" data-testid="settings">
      <wyon-page-header [heading]="'nav.settings' | transloco" />

      <div class="grid2">
        <div wyon-field [label]="'settings.language' | transloco">
          <wyon-select [label]="'settings.language' | transloco" [options]="languageOptions()" [value]="languages.active()" [block]="true" (picked)="switchLanguage($event)" testId="interface-language" />
        </div>
        <div wyon-field [label]="'settings.startup' | transloco">
          <wyon-select [label]="'settings.startup' | transloco" [options]="startupOptions()" [value]="app.settings().startup" [block]="true" (picked)="setStartup($event)" testId="startup" />
        </div>
        <div wyon-field [label]="'settings.open-target' | transloco">
          <wyon-select [label]="'settings.open-target' | transloco" [options]="openTargetOptions()" [value]="app.settings().openTarget" [block]="true" (picked)="setOpenTarget($event)" testId="open-target" />
        </div>
        <div wyon-field [label]="'settings.changelog' | transloco">
          <wyon-checkbox row [checked]="app.settings().showChangelog" (checkedChange)="setShowChangelog($event)" testId="show-changelog">
            <span>{{ 'settings.show-changelog' | transloco }}</span>
          </wyon-checkbox>
          <a wyon-button variant="link" routerLink="/changelog" data-testid="changelog-link">{{ 'settings.changelog-link' | transloco }}</a>
        </div>
        <label wyon-field [label]="'settings.versions-kept' | transloco" [hint]="'settings.versions-kept-hint' | transloco">
          <input type="number" min="0" [value]="app.settings().versionsKept" (change)="setVersions($event)" data-testid="versions-kept" />
        </label>
        <label wyon-field [label]="'settings.notice-seconds' | transloco" [hint]="'settings.notice-seconds-hint' | transloco">
          <input type="number" min="0" max="3600" [value]="app.settings().noticeSeconds" (change)="setNoticeSeconds($event)" data-testid="notice-seconds" />
        </label>
      </div>

      <h2>{{ 'settings.display' | transloco }}</h2>
      <div class="grid2">
        <div wyon-field [label]="'settings.theme' | transloco">
          <wyon-select [label]="'settings.theme' | transloco" [options]="themeOptions()" [value]="prefs.prefs().theme" [block]="true" (picked)="setTheme($event)" testId="theme" />
        </div>
        <div wyon-field [label]="'settings.palette' | transloco">
          <wyon-color-select [options]="paletteOptions()" [label]="'settings.palette' | transloco" [theme]="prefs.prefs().theme" [value]="prefs.prefs().palette" (valueChange)="setPalette($any($event))" testId="palette" />
        </div>
      </div>

      <h2>{{ 'settings.shortcuts' | transloco }}</h2>
      <p class="muted small">{{ 'settings.shortcuts-hint' | transloco }}</p>
      @if (shortcutMessage(); as message) {
        <p class="error small" role="alert" data-testid="shortcut-conflict">{{ message }}</p>
      }
      <table wyon-table data-testid="shortcut-table">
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
                  <button type="button" wyon-button variant="ghost" (click)="resetShortcut(c.id)" [attr.data-testid]="'shortcut-reset-' + c.id">{{ 'settings.shortcut-reset' | transloco }}</button>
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

  private readonly lang = toSignal(this.transloco.langChanges$);
  protected readonly paletteOptions = computed<SelectOption[]>(() => {
    this.lang();
    return PALETTES.map((p) => ({ id: p, label: this.transloco.translate(`settings.palette.${p}`), palette: p }));
  });
  protected readonly languageOptions = computed<SelectOption[]>(() => this.languages.packs().map((pack) => ({ id: pack.code, label: pack.name })));
  protected readonly startupOptions = computed<SelectOption[]>(() => {
    this.lang();
    return [
      { id: 'home', label: this.transloco.translate('settings.startup.home') },
      { id: 'last-project', label: this.transloco.translate('settings.startup.last') },
    ];
  });
  protected readonly openTargetOptions = computed<SelectOption[]>(() => {
    this.lang();
    return ['ask', 'new-window', 'same-window'].map((id) => ({ id, label: this.transloco.translate(`settings.open-target.${id}`) }));
  });
  protected readonly themeOptions = computed<SelectOption[]>(() => {
    this.lang();
    return [
      { id: 'light', label: this.transloco.translate('settings.theme.light') },
      { id: 'dark', label: this.transloco.translate('settings.theme.dark') },
    ];
  });
  protected readonly shortcutMessage = signal<string | null>(null);

  protected readonly commands = computed(() => this.registry.all());

  private value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected async switchLanguage(code: string): Promise<void> {
    await this.languages.switch(code);
  }

  protected setStartup(mode: string): void {
    void this.app.update({ startup: mode as StartupMode });
  }

  protected setOpenTarget(target: string): void {
    void this.app.update({ openTarget: target as OpenTargetSetting });
  }

  protected setVersions(event: Event): void {
    void this.app.update({ versionsKept: Number(this.value(event)) });
  }

  protected setNoticeSeconds(event: Event): void {
    void this.app.update({ noticeSeconds: Number(this.value(event)) });
  }

  protected setShowChangelog(showChangelog: boolean): void {
    void this.app.update({ showChangelog });
  }

  protected setTheme(theme: string): void {
    this.prefs.set({ theme: theme as Theme });
  }

  protected setPalette(palette: Palette): void {
    this.prefs.set({ palette });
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
