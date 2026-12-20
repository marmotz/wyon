import { Service, inject, signal } from '@angular/core';
import { DEFAULT_SETTINGS, type AppSettings, type AppSettingsPatch } from '@wyon/core';
import { WYON_API } from '../api/wyon-api';
import { CommandRegistry } from '../commands/command-registry';
import { Notifier } from '../util/notifier';

/** Global (application level) settings, kept in a signal. Shortcut overrides are pushed to the command registry. */
@Service()
export class AppSettingsService {
  private readonly api = inject(WYON_API);
  private readonly notifier = inject(Notifier);
  private readonly commands = inject(CommandRegistry);

  readonly settings = signal<AppSettings>(DEFAULT_SETTINGS);

  async load(): Promise<AppSettings> {
    const settings = await this.api.getSettings();
    this.apply(settings);
    return settings;
  }

  /** Returns false when the core refused the change (a notice explains it). */
  async update(patch: AppSettingsPatch): Promise<boolean> {
    const next = await this.notifier.attempt(() => this.api.updateSettings(patch));
    if (!next) {
      return false;
    }
    this.apply(next);
    return true;
  }

  private apply(settings: AppSettings): void {
    this.settings.set(settings);
    this.commands.setOverrides(settings.shortcuts);
    this.notifier.dismissAfterSeconds = settings.noticeSeconds;
  }
}
