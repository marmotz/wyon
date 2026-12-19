import { inject, Pipe, type PipeTransform } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { LanguageService } from '../../core/i18n/i18n';
import { formatTimestamp } from './date-format';

/** A timestamp in the interface language. Impure so that it follows a language switch. */
@Pipe({ name: 'wyonDate', pure: false })
export class LocalDatePipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService);

  private readonly language = inject(LanguageService);

  transform(iso: string): string {
    this.language.active(); // a signal read, so that a language switch refreshes the view
    return formatTimestamp(iso, this.transloco);
  }
}
