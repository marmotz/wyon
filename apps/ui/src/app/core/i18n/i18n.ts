import { Service, inject, signal, isDevMode, type EnvironmentProviders, type Provider } from '@angular/core';
import { TranslocoService, provideTransloco, type Translation, type TranslocoLoader } from '@jsverse/transloco';
import { provideTranslocoMessageformat } from '@jsverse/transloco-messageformat';
import type { LanguagePackInfo } from '@wyon/core';
import { firstValueFrom, from } from 'rxjs';
import { WYON_API } from '../api/wyon-api';
import { AppSettingsService } from '../settings/app-settings.service';
import { Notifier } from '../util/notifier';

export const FALLBACK_LANGUAGE = 'en-GB';
export const DEFAULT_LANGUAGE = 'fr';

/** Reads the strings of a pack through the API: the shell serves `languages/<code>/ui.json` (T31). */
@Service()
export class ApiTranslocoLoader implements TranslocoLoader {
  private readonly api = inject(WYON_API);

  getTranslation(lang: string): ReturnType<TranslocoLoader['getTranslation']> {
    return from(this.api.getUiStrings(lang).then((r): Translation => ({ ...r.strings })));
  }
}

/** Transloco with ICU messages and the API loader. Add the result to the application providers. */
export function provideI18n(): (Provider | EnvironmentProviders)[] {
  return [
    provideTransloco({
      config: {
        defaultLang: DEFAULT_LANGUAGE,
        fallbackLang: FALLBACK_LANGUAGE,
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
        missingHandler: { useFallbackTranslation: true, logMissingKey: false },
      },
      loader: ApiTranslocoLoader,
    }),
    provideTranslocoMessageformat(),
  ];
}

/** Interface language: live switching, the choice is a global setting. */
@Service()
export class LanguageService {
  private readonly transloco = inject(TranslocoService);
  private readonly api = inject(WYON_API);
  private readonly settings = inject(AppSettingsService);
  private readonly notifier = inject(Notifier);

  /** Packs usable as interface language. */
  readonly packs = signal<readonly LanguagePackInfo[]>([]);
  /** Packs usable as the language of a work. */
  readonly workPacks = signal<readonly LanguagePackInfo[]>([]);
  readonly active = signal(DEFAULT_LANGUAGE);

  async init(): Promise<void> {
    const list = await this.api.listLanguagePacks();
    this.packs.set(list.packs.filter((p) => p.interface && p.hasUi));
    this.workPacks.set(list.packs.filter((p) => p.work));
    // Transloco needs the list to tell a language from a scope; it comes from the packs found, not from code.
    this.transloco.setAvailableLangs(this.packs().map((p) => p.code));
    const settings = await this.settings.load();
    if (!(await this.show(settings.language))) {
      await this.show(DEFAULT_LANGUAGE);
    }
  }

  /** Switches the interface language at once and remembers the choice. */
  async switch(code: string): Promise<boolean> {
    if (!(await this.show(code))) {
      return false;
    }
    return this.settings.update({ language: code });
  }

  private async show(code: string): Promise<boolean> {
    if (!this.packs().some((p) => p.code === code)) {
      return false;
    }
    try {
      await firstValueFrom(this.transloco.load(code));
    } catch (error) {
      this.notifier.error(error);
      return false;
    }
    this.transloco.setActiveLang(code);
    this.active.set(code);
    globalThis.document?.documentElement.setAttribute('lang', code);
    return true;
  }
}
