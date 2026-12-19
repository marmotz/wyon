import { Component, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import type { OpenTarget } from '@wyon/core';
import { ProjectState } from '../../core/project/project-state';
import { AppSettingsService } from '../../core/settings/app-settings.service';
import { Button } from '../../shared/ui/button';
import { Checkbox } from '../../shared/ui/checkbox';
import { Dialog } from '../../shared/ui/dialog';

/**
 * Asked when a project is opened from a window that already shows another one: a new window or this one?
 * The "do not ask again" box remembers the chosen target in the application settings.
 */
@Component({
  selector: 'wyon-open-in-window',
  imports: [Button, Checkbox, Dialog, TranslocoPipe],
  template: `
    @if (project.pendingOpen(); as title) {
      <wyon-dialog [label]="'open-in-window.title' | transloco" testId="open-in-window" (closed)="choose('cancel')">
        <h2>{{ 'open-in-window.title' | transloco }}</h2>
        <p data-testid="open-in-window-project">{{ 'open-in-window.question' | transloco: { title: title } }}</p>
        <div class="dialog-actions">
          <button type="button" wyon-button variant="primary" data-autofocus (click)="choose('new-window')" data-testid="open-in-window-new">
            {{ 'open-in-window.new-window' | transloco }}
          </button>
          <button type="button" wyon-button (click)="choose('same-window')" data-testid="open-in-window-same">
            {{ 'open-in-window.same-window' | transloco }}
          </button>
          <button type="button" wyon-button variant="ghost" (click)="choose('cancel')" data-testid="open-in-window-cancel">
            {{ 'common.cancel' | transloco }}
          </button>
        </div>
        <div class="remember">
          <wyon-checkbox [checked]="remember()" (checkedChange)="remember.set($event)" testId="open-in-window-remember">
            {{ 'open-in-window.remember' | transloco }}
          </wyon-checkbox>
        </div>
      </wyon-dialog>
    }
  `,
  styles: `
    .remember { display: flex; justify-content: flex-end; margin-top: 1rem; }
  `,
})
export class OpenInWindow {
  protected readonly project = inject(ProjectState);
  private readonly app = inject(AppSettingsService);
  private readonly router = inject(Router);
  protected readonly remember = signal(false);

  constructor() {
    effect(() => {
      if (this.project.pendingOpen() !== null) {
        this.remember.set(false);
      }
    });
  }

  protected async choose(target: OpenTarget | 'cancel'): Promise<void> {
    if (target !== 'cancel' && this.remember()) {
      await this.app.update({ openTarget: target });
    }
    if (await this.project.resolvePending(target)) {
      await this.router.navigateByUrl('/home');
    }
  }
}
