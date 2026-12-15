import { Component, computed, inject, runInInjectionContext, Injector, type Signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { CommandRegistry } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { UiPrefs } from '../core/settings/ui-prefs';
import { SPACES, type SpaceDefinition } from '../spaces';
import { CaptureService } from './capture/capture.service';
import { PaletteService } from './palette/palette.service';
import { SheetPanelService } from './panel/sheet-panel.service';

interface NavItem {
  readonly space: SpaceDefinition;
  readonly badge: Signal<number> | null;
}

/** Left bar of the spaces (screens.md): a space, then always-visible capture and palette buttons. */
@Component({
  selector: 'wyon-nav',
  imports: [RouterLink, RouterLinkActive, TranslocoPipe],
  template: `
    <nav class="nav" [class.collapsed]="prefs.prefs().navCollapsed" [attr.aria-label]="'nav.label' | transloco" data-testid="nav">
      <div class="nav-brand">{{ 'app.title' | transloco }}</div>
      <ul class="plain">
        @for (item of main(); track item.space.id) {
          <li>
            <a [routerLink]="'/' + item.space.path" routerLinkActive="active" [attr.data-testid]="'nav-' + item.space.id">
              <span class="grow">{{ item.space.labelKey | transloco }}</span>
              @if (item.badge && item.badge() > 0) {
                <span class="badge" [attr.data-testid]="'badge-' + item.space.id">{{ item.badge() }}</span>
              }
            </a>
          </li>
        }
      </ul>
      <div class="nav-actions">
        <button type="button" class="btn" [disabled]="!project.isOpen()" (click)="capture.open()" data-testid="capture-button">
          {{ 'cmd.capture.open' | transloco }} <kbd>{{ shortcut('capture.open') }}</kbd>
        </button>
        <button type="button" class="btn" (click)="palette.open()" data-testid="palette-button">
          {{ 'cmd.palette.open' | transloco }} <kbd>{{ shortcut('palette.open') }}</kbd>
        </button>
        <button type="button" class="btn" [disabled]="!project.isOpen()" [attr.aria-pressed]="panel.visible()" (click)="panel.toggle()" data-testid="panel-button">
          {{ 'cmd.panel.toggle' | transloco }}
        </button>
      </div>
      <ul class="plain nav-footer">
        @for (item of footer(); track item.space.id) {
          <li>
            <a [routerLink]="'/' + item.space.path" routerLinkActive="active" [attr.data-testid]="'nav-' + item.space.id">
              <span class="grow">{{ item.space.labelKey | transloco }}</span>
              @if (item.badge && item.badge() > 0) {
                <span class="badge warn" [attr.data-testid]="'badge-' + item.space.id">{{ item.badge() }}</span>
              }
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
})
export class Nav {
  protected readonly project = inject(ProjectState);
  protected readonly capture = inject(CaptureService);
  protected readonly palette = inject(PaletteService);
  protected readonly panel = inject(SheetPanelService);
  protected readonly prefs = inject(UiPrefs);
  private readonly registry = inject(CommandRegistry);
  private readonly injector = inject(Injector);

  private readonly items: readonly NavItem[] = [...SPACES]
    .sort((a, b) => a.order - b.order)
    .map((space) => ({ space, badge: space.badge ? runInInjectionContext(this.injector, space.badge) : null }));

  private readonly visible = computed(() => this.items.filter((i) => !i.space.hidden && (!i.space.requiresProject || this.project.isOpen())));
  protected readonly main = computed(() => this.visible().filter((i) => i.space.placement === 'main'));
  protected readonly footer = computed(() => this.visible().filter((i) => i.space.placement === 'footer'));

  protected shortcut(id: string): string {
    return this.registry.shortcutOf(id) ?? '';
  }
}
