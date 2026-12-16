import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, runInInjectionContext, Injector, type Signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { CommandRegistry } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { UiPrefs } from '../core/settings/ui-prefs';
import { NAV_ICONS } from './nav-icons';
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
  imports: [RouterLink, RouterLinkActive, TranslocoPipe, NgTemplateOutlet],
  template: `
    <nav class="nav" [class.collapsed]="prefs.prefs().navCollapsed" [attr.aria-label]="'nav.label' | transloco" data-testid="nav">
      <div class="nav-head">
        <div class="nav-brand"><img src="icon.svg" alt="" />{{ 'app.title' | transloco }}</div>
        @if (project.project(); as opened) {
          <div class="nav-project" [title]="opened.meta.title" data-testid="nav-project">{{ opened.meta.title }}</div>
        }
      </div>
      <ul class="plain">
        @for (item of top(); track item.space.id) {
          <ng-container *ngTemplateOutlet="link; context: { $implicit: item }" />
        }
      </ul>
      @for (section of sections(); track section.group) {
        <div class="nav-section">
          <div class="nav-label" [attr.data-testid]="'nav-group-' + section.group">{{ 'nav.group.' + section.group | transloco }}</div>
          <ul class="plain">
            @for (item of section.items; track item.space.id) {
              <ng-container *ngTemplateOutlet="link; context: { $implicit: item }" />
            }
          </ul>
        </div>
      }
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
          <ng-container *ngTemplateOutlet="link; context: { $implicit: item }" />
        }
      </ul>
    </nav>
    <ng-template #link let-item>
      <li>
        <a [routerLink]="'/' + item.space.path" routerLinkActive="active" [attr.data-testid]="'nav-' + item.space.id">
          <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icon(item.space.id)" /></svg>
          <span class="grow">{{ item.space.labelKey | transloco }}</span>
          @if (item.badge && item.badge() > 0) {
            <span class="badge" [class.warn]="item.space.id === 'consistency'" [attr.data-testid]="'badge-' + item.space.id">{{ item.badge() }}</span>
          }
        </a>
      </li>
    </ng-template>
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
  protected readonly top = computed(() => this.main().filter((i) => !i.space.group));
  /** The labelled sections (create, follow), in navigation order; an empty one is left out. */
  protected readonly sections = computed(() =>
    (['create', 'follow'] as const)
      .map((group) => ({ group, items: this.main().filter((i) => i.space.group === group) }))
      .filter((section) => section.items.length > 0),
  );
  protected readonly footer = computed(() => this.visible().filter((i) => i.space.placement === 'footer'));

  protected icon(id: string): string {
    return NAV_ICONS[id] ?? '';
  }

  protected shortcut(id: string): string {
    return this.registry.shortcutOf(id) ?? '';
  }
}
