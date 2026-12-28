import { Component, effect, inject, untracked } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { BibleStore } from '../bible/bible-store';
import { CommandRegistry } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { UiPrefs } from '../core/settings/ui-prefs';
import { Notifier } from '../core/util/notifier';
import { Nav } from './nav';
import { OpenInWindow } from './open-in-window/open-in-window';
import { QuickCapture } from './capture/quick-capture';
import { CorrectionMenu } from './correction/correction-menu';
import { CommandPalette } from './palette/command-palette';
import { SheetPanel } from './panel/sheet-panel';
import { SheetPanelService } from './panel/sheet-panel.service';
import { Button } from '../shared/ui/button';
import { Callout } from '../shared/ui/callout';
import { Icon } from '../shared/ui/icon';

/**
 * The single window (screens.md): spaces bar, main zone, sheet panel on the right.
 * Capture, palette and the sheet panel are available on every screen.
 */
@Component({
  selector: 'wyon-shell',
  imports: [Icon, Callout, Button, RouterOutlet, RouterLink, Nav, SheetPanel, CommandPalette, QuickCapture, OpenInWindow, CorrectionMenu, TranslocoPipe],
  host: { '(window:keydown)': 'onKey($event)' },
  template: `
    <a class="skip" href="#main">{{ 'shell.skip' | transloco }}</a>
    <div class="shell">
      <wyon-nav />
      <div class="center">
        <button type="button" wyon-button icon variant="ghost" class="panel-toggle" [disabled]="!project.isOpen()" [attr.aria-pressed]="panel.visible()" [attr.aria-label]="(panel.visible() ? 'nav.panel.close' : 'nav.panel.open') | transloco" [title]="(panel.visible() ? 'nav.panel.close' : 'nav.panel.open') | transloco" (click)="panel.toggle()" data-testid="panel-button">
          <svg wyon-icon name="panel-right" [shade]="panel.visible() ? 'M14.5 4.5H18a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-3.5z' : ''"></svg>
        </button>
        <main id="main" class="main" tabindex="-1">
          <router-outlet />
        </main>
      </div>
      @if (panel.visible() && project.isOpen()) {
        <aside class="side"><wyon-sheet-panel /></aside>
      }
    </div>
    <wyon-command-palette />
    <wyon-quick-capture />
    <wyon-open-in-window />
    <wyon-correction-menu />
    <div class="notices" role="status" aria-live="polite" data-testid="notices">
      @for (n of notifier.notices(); track n.id) {
        <div wyon-callout [variant]="n.kind === 'error' ? 'error' : 'toast'" data-testid="notice">
          <span>{{ n.key | transloco: n.params }} @if (n.detail) { <span class="muted small">({{ n.detail }})</span> }</span>
          @if (n.link; as link) {
            <a wyon-button size="sm" [routerLink]="link.url" (click)="notifier.dismiss(n.id)" data-testid="notice-link">{{ link.labelKey | transloco }}</a>
          }
          <button type="button" wyon-button variant="ghost" [attr.aria-label]="'notice.dismiss' | transloco" (click)="notifier.dismiss(n.id)">&times;</button>
        </div>
      }
    </div>
  `,
})
export class AppShell {
  protected readonly project = inject(ProjectState);
  protected readonly panel = inject(SheetPanelService);
  protected readonly prefs = inject(UiPrefs);
  protected readonly notifier = inject(Notifier);
  private readonly registry = inject(CommandRegistry);
  private readonly bible = inject(BibleStore);

  constructor() {
    this.registry.init();
    effect(() => {
      if (this.project.project()) {
        untracked(() => void this.bible.load());
      }
    });
  }

  protected onKey(event: KeyboardEvent): void {
    this.registry.handleKey(event);
  }
}
