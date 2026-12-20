import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../core/i18n/i18n';
import { Button } from '../shared/ui/button';
import { Callout } from '../shared/ui/callout';
import { Card } from '../shared/ui/card';
import { formatDate } from '../shared/ui/date-format';
import { Empty } from '../shared/ui/empty';
import { Icon, type IconName } from '../shared/ui/icon';
import { List } from '../shared/ui/list';
import { PageHeader } from '../shared/ui/page-header';
import { CHANGELOG_JOURNAL, ChangelogState } from './changelog-state';
import { ChangelogText } from './changelog-text';
import type { ChangeType, ChangelogVersion } from './journal.generated';

/** Order of the groups of a version; breaking changes are shown apart, above them. */
const GROUPS: readonly { readonly type: ChangeType; readonly icon: IconName }[] = [
  { type: 'feature', icon: 'sparkle' },
  { type: 'removed', icon: 'trash' },
  { type: 'deprecated', icon: 'clock' },
  { type: 'change', icon: 'refresh' },
  { type: 'performance', icon: 'bolt' },
  { type: 'security', icon: 'shield' },
  { type: 'fix', icon: 'wrench' },
];
/** Beyond this many fixes, they are folded. */
const MAX_FIXES = 5;

/** The changes of each version, newest first. */
@Component({
  selector: 'wyon-changelog',
  imports: [PageHeader, Empty, Card, Callout, Button, Icon, List, ChangelogText, TranslocoPipe],
  template: `
    <section class="page" data-testid="changelog">
      <wyon-page-header [heading]="'nav.changelog' | transloco" />
      @if (versions().length === 0) {
        <p wyon-empty data-testid="changelog-empty">{{ 'changelog.empty' | transloco }}</p>
      }
      @for (v of versions(); track v.version) {
        <section wyon-card data-testid="changelog-version" [attr.data-version]="v.version">
          <h2>
            <button type="button" wyon-button variant="ghost" left block [attr.aria-expanded]="opened().has(v.version)" (click)="toggle(v.version)" data-testid="version-toggle">
              <svg wyon-icon name="chevron-down" [class.folded]="!opened().has(v.version)"></svg>
              {{ v.version }} <span class="muted small">{{ v.date }}</span>
            </button>
          </h2>
          @if (opened().has(v.version)) {
            @if (v.breaking.length > 0) {
              <div wyon-callout variant="warn" data-testid="changelog-breaking">
                <div>
                  <h3><svg wyon-icon name="warning"></svg>{{ 'changelog.type.breaking' | transloco }}</h3>
                  @for (text of v.breaking; track $index) {
                    <wyon-changelog-text [text]="text" />
                  }
                </div>
              </div>
            }
            @for (group of v.groups; track group.type) {
              <div data-testid="changelog-group" [attr.data-type]="group.type">
                <h3><svg wyon-icon [name]="group.icon"></svg>{{ 'changelog.type.' + group.type | transloco }}</h3>
                @if (group.type !== 'fix' || group.texts.length <= maxFixes || unfoldedFixes().has(v.version)) {
                  <ul wyon-list variant="lines">
                    @for (text of group.texts; track $index) {
                      <li><wyon-changelog-text [text]="text" /></li>
                    }
                  </ul>
                } @else {
                  <button type="button" wyon-button variant="link" (click)="showFixes(v.version)" data-testid="show-fixes">{{ 'changelog.show-fixes' | transloco: { count: group.texts.length } }}</button>
                }
              </div>
            }
          }
        </section>
      }
    </section>
  `,
  styles: `
    [wyon-card] { display: block; margin-bottom: 0.75rem; }
    h2 { margin: 0; }
    h3 { display: flex; align-items: center; gap: 0.4rem; font-size: 0.95rem; margin: 0.9rem 0 0.3rem; }
    h3 svg, h2 svg { width: 1rem; height: 1rem; flex: none; }
    .folded { transform: rotate(-90deg); }
  `,
})
export class Changelog {
  private readonly journal = inject(CHANGELOG_JOURNAL);
  private readonly languages = inject(LanguageService);
  private readonly state = inject(ChangelogState);

  protected readonly maxFixes = MAX_FIXES;

  protected readonly versions = computed(() => {
    const language = this.languages.active();
    const key = language.startsWith('fr') ? 'fr' : 'en';
    return this.journal.map((v: ChangelogVersion) => {
      const texts = (type: ChangeType): string[] => v.entries.filter((e) => e.type === type).map((e) => e[key]);
      return {
        version: v.version,
        date: formatDate(v.date, language),
        breaking: texts('breaking'),
        groups: GROUPS.map((g) => ({ ...g, texts: texts(g.type) })).filter((g) => g.texts.length > 0),
      };
    });
  });

  /** Unfolded versions: the current one and those the author has not seen yet. */
  protected readonly opened = linkedSignal<ReadonlySet<string>>(() => new Set([...this.journal.slice(0, 1).map((v) => v.version), ...this.state.unseen()]));
  protected readonly unfoldedFixes = signal<ReadonlySet<string>>(new Set());

  protected toggle(version: string): void {
    this.opened.update((set) => {
      const next = new Set(set);
      if (!next.delete(version)) next.add(version);
      return next;
    });
  }

  protected showFixes(version: string): void {
    this.unfoldedFixes.update((set) => new Set([...set, version]));
  }
}
