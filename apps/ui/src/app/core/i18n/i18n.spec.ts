import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { describe, expect, it } from 'vitest';
import enGB from '../../../../../../languages/en-GB/ui.json';
import enUS from '../../../../../../languages/en-US/ui.json';
import fr from '../../../../../../languages/fr/ui.json';
import { setupHarness } from '../../../testing/harness';
import { AppSettingsService } from '../settings/app-settings.service';
import { LanguageService } from './i18n';

describe('language packs', () => {
  it('have the same keys in fr, en-GB and en-US', () => {
    const keys = (pack: Record<string, string>): string[] => Object.keys(pack).sort();
    expect(keys(enGB)).toEqual(keys(fr));
    expect(keys(enUS)).toEqual(keys(fr));
  });

  it('have no empty string', () => {
    for (const pack of [fr, enGB, enUS] as Record<string, string>[]) {
      expect(Object.values(pack).filter((v) => v.trim() === '')).toEqual([]);
    }
  });

  it('use the same ICU placeholders in every language', () => {
    // A plural branch (`one {sheet}`) is translated text, not a placeholder.
    const names = (text: string): string[] =>
      [...text.matchAll(/(?<!\b(?:zero|one|two|few|many|other|=\d+)\s*)\{(\w+)(?:,|\})/g)].map((m) => m[1]!).sort();
    for (const key of Object.keys(fr)) {
      const base = names((fr as Record<string, string>)[key]!);
      expect(names((enGB as Record<string, string>)[key]!), key).toEqual(base);
      expect(names((enUS as Record<string, string>)[key]!), key).toEqual(base);
    }
  });
});

describe('LanguageService', () => {
  it('shows the language of the settings and lists the interface packs', async () => {
    await setupHarness({ language: 'en-GB' });
    const service = TestBed.inject(LanguageService);
    expect(service.active()).toBe('en-GB');
    expect(service.packs().map((p) => p.code).sort()).toEqual(['en-GB', 'en-US', 'fr']);
    expect(service.workPacks().length).toBe(3);
    expect(TestBed.inject(TranslocoService).translate('nav.bible')).toBe('Bible');
  });

  it('switches live, translates with ICU plurals and remembers the choice', async () => {
    await setupHarness({ language: 'en-GB' });
    const service = TestBed.inject(LanguageService);
    const transloco = TestBed.inject(TranslocoService);
    expect(await service.switch('fr')).toBe(true);
    expect(transloco.translate('nav.bible')).toBe('Bible');
    expect(transloco.translate('bible.count', { count: 1 })).toBe('1 fiche');
    expect(transloco.translate('bible.count', { count: 3 })).toBe('3 fiches');
    expect(transloco.translate('home.texts', { count: 1 })).toBe('texte');
    expect(transloco.translate('home.texts', { count: 2 })).toBe('textes');
    expect(transloco.translate('project.adopted', { count: 1 })).toContain('1 note de l');
    expect(transloco.translate('project.adopted', { count: 2 })).toContain('2 notes de l');
    expect(TestBed.inject(AppSettingsService).settings().language).toBe('fr');
    await service.switch('en-US');
    expect(transloco.translate('sheet.type.organization')).toBe('Organization');
    expect(transloco.translate('bible.count', { count: 0 })).toBe('No sheets');
  });

  it('keeps the current language when the requested one does not exist', async () => {
    await setupHarness({ language: 'en-GB' });
    const service = TestBed.inject(LanguageService);
    expect(await service.switch('xx')).toBe(false);
    expect(service.active()).toBe('en-GB');
    expect(TestBed.inject(AppSettingsService).settings().language).toBe('en-GB');
  });

  it('falls back to the default language when the saved one is unknown', async () => {
    await setupHarness({ language: 'xx' });
    expect(TestBed.inject(LanguageService).active()).toBe('fr');
  });
});
