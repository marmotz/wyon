import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { describe, expect, it } from 'vitest';
import { LanguageService } from '../../core/i18n/i18n';
import { setupHarness } from '../../../testing/harness';
import { formatTimestamp } from './date-format';
import { LocalDatePipe } from './date-pipe';

const ISO = '2026-12-19T10:30:00.000Z';

@Component({ imports: [LocalDatePipe], template: `{{ iso | wyonDate }}` })
class Host {
  protected readonly iso = ISO;
}

describe('LocalDatePipe', () => {
  it('writes a timestamp in the interface language and follows a switch', async () => {
    await setupHarness();
    const language = TestBed.inject(LanguageService);
    await language.init();
    const fixture = TestBed.createComponent(Host);
    const time = new Date(ISO).toTimeString().slice(0, 5);
    for (const [code, expected] of [['en-US', `Dec 19, 2026 at ${time}`], ['fr', `19 déc. 2026 à ${time.replace(':', 'h')}`]] as const) {
      await language.switch(code);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent.trim()).toBe(expected);
    }
  });

  it('returns anything unreadable untouched', async () => {
    await setupHarness();
    expect(formatTimestamp('not a date', TestBed.inject(TranslocoService))).toBe('not a date');
  });
});
