import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTransloco, TranslocoLoader, TranslocoPipe, TranslocoService, type Translation } from '@jsverse/transloco';
import { provideTranslocoMessageformat } from '@jsverse/transloco-messageformat';
import { Injectable } from '@angular/core';
import { firstValueFrom, of } from 'rxjs';

const PACKS: Record<string, Translation> = {
  fr: { 'menu.file': 'Fichier', 'texts.count': '{count, plural, =0 {Aucun texte} one {# texte} other {# textes}}' },
  'en-US': { 'menu.file': 'File', 'texts.count': '{count, plural, =0 {No texts} one {# text} other {# texts}}' },
  'en-GB': { 'menu.file': 'File', 'texts.count': '{count, plural, =0 {No texts} one {# text} other {# texts}}' },
};

/** Stands for the loader that will read `languages/<code>/ui.json`. */
@Injectable({ providedIn: 'root' })
class PackLoader implements TranslocoLoader {
  static loaded: string[] = [];
  getTranslation(lang: string): ReturnType<TranslocoLoader['getTranslation']> {
    PackLoader.loaded.push(lang);
    return of(PACKS[lang]);
  }
}

@Component({
  selector: 'app-i18n-probe',
  imports: [TranslocoPipe],
  template: `<span class="file">{{ 'menu.file' | transloco }}</span><span class="count">{{ 'texts.count' | transloco: { count: count() } }}</span>`,
})
class Probe {
  readonly count = signal(0);
}

describe('Transloco with Angular 22 (interface language, T30)', () => {
  async function setup(): Promise<{ el: HTMLElement; service: TranslocoService; fixture: ReturnType<typeof TestBed.createComponent<Probe>>; loader: typeof PackLoader }> {
    PackLoader.loaded = [];
    TestBed.configureTestingModule({
      imports: [Probe],
      providers: [
        provideTransloco({
          config: { availableLangs: ['fr', 'en-US', 'en-GB'], defaultLang: 'fr', fallbackLang: 'en-US', reRenderOnLangChange: true, prodMode: true },
          loader: PackLoader,
        }),
        provideTranslocoMessageformat(),
      ],
    });
    const service = TestBed.inject(TranslocoService);
    await firstValueFrom(service.load('fr'));
    const fixture = TestBed.createComponent(Probe);
    await fixture.whenStable();
    return { el: fixture.nativeElement as HTMLElement, service, fixture, loader: PackLoader };
  }

  it('shows the default language', async () => {
    const { el } = await setup();
    expect(el.querySelector('.file')?.textContent).toBe('Fichier');
  });

  it('switches language at runtime without recreating the component', async () => {
    const { el, service, fixture } = await setup();
    await firstValueFrom(service.load('en-US'));
    service.setActiveLang('en-US');
    await fixture.whenStable();
    expect(el.querySelector('.file')?.textContent).toBe('File');
    service.setActiveLang('fr');
    await fixture.whenStable();
    expect(el.querySelector('.file')?.textContent).toBe('Fichier');
  });

  it('loads a language only when it is first needed, then keeps it', async () => {
    const { service, loader } = await setup();
    expect(loader.loaded).toEqual(['fr']);
    await firstValueFrom(service.load('en-GB'));
    await firstValueFrom(service.load('en-GB'));
    expect(loader.loaded).toEqual(['fr', 'en-GB']);
  });

  it('handles plurals per language (ICU messages)', async () => {
    const { el, service, fixture } = await setup();
    const probe = fixture.componentInstance;
    const counts = async (): Promise<string[]> => {
      const out: string[] = [];
      for (const n of [0, 1, 2]) {
        probe.count.set(n);
        await fixture.whenStable();
        out.push(el.querySelector('.count')!.textContent!);
      }
      return out;
    };
    expect(await counts()).toEqual(['Aucun texte', '1 texte', '2 textes']);
    await firstValueFrom(service.load('en-US'));
    service.setActiveLang('en-US');
    await fixture.whenStable();
    expect(await counts()).toEqual(['No texts', '1 text', '2 texts']);
  });
});
