import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { OpenTargetSetting, StartupMode } from '@wyon/core';
import { comboFromEvent, formatCombo, normalizeCombo } from '../core/commands/combo';
import { CommandRegistry, type Command } from '../core/commands/command-registry';
import { LanguageService } from '../core/i18n/i18n';
import { ColorSelect } from '../shared/ui/color-select';
import { Select, type SelectOption } from '../shared/ui/select';
import { AppSettingsService } from '../core/settings/app-settings.service';
import { PALETTES, UiPrefs, type Palette, type Theme } from '../core/settings/ui-prefs';
import { Empty } from '../shared/ui/empty';
import { Icon } from '../shared/ui/icon';
import { fold } from '../shared/ui/match-segments';
import { ToggleAll } from '../shared/ui/toggle-all';
import { Card } from '../shared/ui/card';
import { Button } from '../shared/ui/button';
import { Checkbox } from '../shared/ui/checkbox';
import { Field } from '../shared/ui/field';
import { Table } from '../shared/ui/table';
import { PageHeader } from '../shared/ui/page-header';

/** Application-wide settings (all projects); the project settings live on the project home. Sensible defaults everywhere (D9). */
@Component({
  selector: 'wyon-settings',
  imports: [ToggleAll, Empty, Icon, PageHeader, Card, Checkbox, RouterLink, Table, Button, TranslocoPipe, ColorSelect, Select, Field],
  template: `
    <section class="page settings" data-testid="settings">
      <wyon-page-header [heading]="'nav.settings' | transloco" [hint]="'settings.hint' | transloco" />

      <h2>{{ 'settings.general' | transloco }}</h2>
      <div wyon-card variant="plain" class="group">
        <div wyon-field side [label]="'settings.language' | transloco">
          <wyon-select [label]="'settings.language' | transloco" [options]="languageOptions()" [value]="languages.active()" [block]="true" (picked)="switchLanguage($event)" testId="interface-language" />
        </div>
        <div wyon-field side [label]="'settings.startup' | transloco">
          <wyon-select [label]="'settings.startup' | transloco" [options]="startupOptions()" [value]="app.settings().startup" [block]="true" (picked)="setStartup($event)" testId="startup" />
        </div>
        <div wyon-field side [label]="'settings.open-target' | transloco">
          <wyon-select [label]="'settings.open-target' | transloco" [options]="openTargetOptions()" [value]="app.settings().openTarget" [block]="true" (picked)="setOpenTarget($event)" testId="open-target" />
        </div>
      </div>

      <h2>{{ 'settings.display' | transloco }}</h2>
      <div wyon-card variant="plain" class="group">
        <div wyon-field side [label]="'settings.theme' | transloco">
          <wyon-select [label]="'settings.theme' | transloco" [options]="themeOptions()" [value]="prefs.prefs().theme" [block]="true" (picked)="setTheme($event)" testId="theme" />
        </div>
        <div wyon-field side [label]="'settings.palette' | transloco">
          <wyon-color-select [options]="paletteOptions()" [label]="'settings.palette' | transloco" [theme]="prefs.prefs().theme" [value]="prefs.prefs().palette" (valueChange)="setPalette($any($event))" testId="palette" />
        </div>
        <label wyon-field side [label]="'settings.notice-seconds' | transloco" [hint]="'settings.notice-seconds-hint' | transloco">
          <input type="number" min="0" max="3600" [value]="app.settings().noticeSeconds" (change)="setNoticeSeconds($event)" data-testid="notice-seconds" />
        </label>
      </div>

      <h2>{{ 'settings.history' | transloco }}</h2>
      <div wyon-card variant="plain" class="group">
        <label wyon-field side [label]="'settings.versions-kept' | transloco" [hint]="'settings.versions-kept-hint' | transloco">
          <input type="number" min="0" [value]="app.settings().versionsKept" (change)="setVersions($event)" data-testid="versions-kept" />
        </label>
        <div wyon-field side [label]="'settings.changelog' | transloco">
          <div class="updates">
            <wyon-checkbox row [checked]="app.settings().showChangelog" (checkedChange)="setShowChangelog($event)" testId="show-changelog">
              <span>{{ 'settings.show-changelog' | transloco }}</span>
            </wyon-checkbox>
            <a wyon-button variant="link" routerLink="/changelog" data-testid="changelog-link">{{ 'settings.changelog-link' | transloco }}</a>
          </div>
        </div>
      </div>

      <div class="row wrap">
        <h2 class="grow">{{ 'settings.shortcuts' | transloco }}</h2>
        @if (!filtering()) {
          <wyon-toggle-all [expanded]="anyExpanded()" (toggled)="toggleAll()" testId="shortcut-toggle-all" />
        }
      </div>
      <p class="muted small">{{ 'settings.shortcuts-hint' | transloco }}</p>
      <div class="row wrap filters" role="search">
        <input type="search" class="grow" [attr.aria-label]="'settings.shortcut-search' | transloco" [placeholder]="'settings.shortcut-search' | transloco" [value]="nameQuery()" (input)="setNameQuery($event)" data-testid="shortcut-search" />
        <input type="text" readonly class="grow" [attr.aria-label]="'settings.shortcut-search-keys' | transloco" [placeholder]="'settings.shortcut-search-keys' | transloco" [value]="formatCombo(comboQuery())" (keydown)="searchByCombo($event)" data-testid="shortcut-search-keys" />
        @if (comboQuery()) {
          <button type="button" wyon-button variant="ghost" size="sm" (click)="comboQuery.set('')" data-testid="shortcut-search-keys-clear">{{ 'settings.shortcut-search-clear' | transloco }}</button>
        }
      </div>
      <div wyon-card variant="plain" class="shortcuts">
        @if (visibleGroups().length === 0) {
          <p wyon-empty data-testid="shortcut-no-match">{{ 'settings.shortcut-no-match' | transloco }}</p>
        }
        <table wyon-table data-testid="shortcut-table">
          @for (group of visibleGroups(); track group.key) {
            <tbody>
              <tr class="group-head">
                <th colspan="3" scope="rowgroup">
                  <h3>
                    <button type="button" class="section-toggle" [disabled]="filtering()" [attr.aria-expanded]="isExpanded(group.key)" (click)="toggleGroup(group.key)" [attr.data-testid]="'shortcut-group-' + group.key">
                      <svg wyon-icon name="chevron-down" class="chevron"></svg>
                      {{ group.key | transloco }}
                    </button>
                  </h3>
                </th>
              </tr>
              @for (c of isExpanded(group.key) ? group.commands : []; track c.id) {
                <tr class="command">
                  <th scope="row">
                    {{ c.labelKey | transloco }}
                    @if (conflict()?.id === c.id) {
                      <p class="error small" role="alert" data-testid="shortcut-conflict">{{ conflict()?.message }}</p>
                    }
                  </th>
                  <td class="keys">
                    <input
                      type="text"
                      readonly
                      [attr.aria-label]="c.labelKey | transloco"
                      [value]="registry.shortcutLabel(c.id) ?? ''"
                      [placeholder]="'settings.shortcut-none' | transloco"
                      (keydown)="captureShortcut($event, c.id)"
                      [attr.data-testid]="'shortcut-' + c.id"
                    />
                  </td>
                  <td class="reset">
                    @if (registry.shortcutOverrides()[c.id] !== undefined) {
                      <button type="button" wyon-button variant="ghost" size="sm" (click)="resetShortcut(c.id)" [attr.data-testid]="'shortcut-reset-' + c.id">{{ 'settings.shortcut-reset' | transloco }}</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          }
        </table>
      </div>
    </section>
  `,
  styles: `
    .settings { max-width: 52rem; }
    .group, .shortcuts { container-type: inline-size; }
    .group > * { padding: 0.8rem 1.1rem; min-height: 2.6rem; }
    .group > * + * { border-top: 1px solid var(--border); }
    .group input[type='number'] { width: 100%; box-sizing: border-box; }
    .updates { display: flex; flex-direction: column; align-items: flex-start; gap: 0.3rem; }
    .shortcuts { overflow: hidden; }
    .filters { margin-bottom: 0.75rem; }
    .filters input { flex-basis: 14rem; min-width: 0; }
    .shortcuts > [wyon-empty] { margin: 0; padding: 1rem 1.1rem; }
    .group-head th { padding: 0; background: var(--surface-2); }
    .group-head h3 { margin: 0; }
    .section-toggle { display: flex; align-items: center; gap: 0.4rem; width: 100%; padding: 0.5rem 1.1rem; border: 0; background: none; font: inherit; letter-spacing: inherit; text-transform: inherit; color: inherit; text-align: left; cursor: pointer; }
    .section-toggle:disabled { cursor: default; }
    .section-toggle .chevron { width: 0.9rem; height: 0.9rem; transition: transform 0.15s; }
    .section-toggle[aria-expanded='false'] .chevron { transform: rotate(-90deg); }
    .command > * { border-top: 1px solid var(--border); padding-block: 0.35rem; vertical-align: middle; }
    .command > th { padding-inline-start: 1.1rem; }
    .command > th p { margin: 0.15rem 0 0; }
    .command:hover { background: var(--surface-2); }
    .keys { width: 13rem; }
    .keys input { width: 100%; box-sizing: border-box; padding: 0.25rem 0.5rem; text-align: center; font-size: 0.85rem; background: var(--surface-2); border-bottom-width: 2px; cursor: pointer; }
    .reset { width: 6rem; text-align: right; padding-inline-end: 0.6rem; }
    @container (max-width: 30rem) { .keys { width: 9rem; } .reset { width: 1%; } }
  `,
})
export class Settings {
  protected readonly formatCombo = formatCombo;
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
  /** The refused combination, shown under the command the author was editing. */
  protected readonly conflict = signal<{ id: string; message: string } | null>(null);

  /** The commands under their group of the palette, groups in the order they first appear. */
  protected readonly commandGroups = computed(() => {
    const groups = new Map<string, Command[]>();
    for (const command of this.registry.all()) {
      const key = command.groupKey ?? 'cmd.group.general';
      const group = groups.get(key);
      if (group) {
        group.push(command);
      } else {
        groups.set(key, [command]);
      }
    }
    return [...groups].map(([key, commands]) => ({ key, commands }));
  });

  protected readonly nameQuery = signal('');
  protected readonly comboQuery = signal('');
  private readonly collapsed = signal<ReadonlySet<string>>(new Set());
  protected readonly filtering = computed(() => this.nameQuery().trim() !== '' || this.comboQuery() !== '');

  /** One search at a time, by name or by keys. A group whose name matches keeps all its commands. */
  protected readonly visibleGroups = computed(() => {
    this.lang();
    this.registry.shortcutOverrides();
    const words = fold(this.nameQuery()).split(/\s+/).filter(Boolean);
    const combo = this.comboQuery();
    const matches = (key: string): boolean => {
      const label = fold(this.transloco.translate(key));
      return words.every((word) => label.includes(word));
    };
    return this.commandGroups()
      .map((group) => {
        const named = matches(group.key) ? group.commands : group.commands.filter((c) => matches(c.labelKey));
        return { key: group.key, commands: combo ? named.filter((c) => this.registry.shortcutOf(c.id) === combo) : named };
      })
      .filter((group) => group.commands.length > 0);
  });

  /** A search shows its results whatever was folded. */
  protected isExpanded(key: string): boolean {
    return this.filtering() || !this.collapsed().has(key);
  }

  protected toggleGroup(key: string): void {
    this.collapsed.update((set) => {
      const next = new Set(set);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });
  }

  protected readonly anyExpanded = computed(() => this.commandGroups().some((group) => !this.collapsed().has(group.key)));

  protected toggleAll(): void {
    this.collapsed.set(new Set(this.anyExpanded() ? this.commandGroups().map((group) => group.key) : []));
  }

  protected setNameQuery(event: Event): void {
    this.nameQuery.set(this.value(event));
    this.comboQuery.set('');
  }

  protected searchByCombo(event: KeyboardEvent): void {
    if (event.key === 'Tab') {
      return;
    }
    // the typed keys are searched for, never run
    event.preventDefault();
    event.stopPropagation();
    const combo = comboFromEvent(event);
    if (combo !== null) {
      // one search at a time
      this.nameQuery.set('');
      this.comboQuery.set(['Backspace', 'Delete', 'Escape'].includes(combo) ? '' : normalizeCombo(combo));
    }
  }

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
    // a combination already bound must be reported as a conflict, not run by the window listener
    event.stopPropagation();
    this.conflict.set(null);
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
      this.conflict.set({ id, message: this.transloco.translate('settings.shortcut-conflict', { combo: formatCombo(combo), command: this.transloco.translate(clash.labelKey) }) });
      return;
    }
    await this.app.update({ shortcuts: { ...this.app.settings().shortcuts, [id]: combo } });
  }

  protected async resetShortcut(id: string): Promise<void> {
    const { [id]: _removed, ...rest } = this.app.settings().shortcuts;
    await this.app.update({ shortcuts: rest });
  }
}
