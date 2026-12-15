import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CaptureService } from './capture.service';

@Component({
  selector: 'wyon-quick-capture',
  imports: [TranslocoPipe],
  template: `
    @if (capture.isOpen()) {
      <div class="overlay" (click)="capture.close()" data-testid="capture-overlay">
        <div
          class="dialog capture"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="'capture.title' | transloco"
          (click)="$event.stopPropagation()"
        >
          <textarea
            #area
            class="capture-area"
            [attr.aria-label]="'capture.title' | transloco"
            [placeholder]="'capture.placeholder' | transloco"
            [value]="capture.body()"
            (input)="onInput($event)"
            (keydown)="onKey($event)"
            data-testid="capture-area"
          ></textarea>
          <div class="row">
            <span class="muted small grow" role="status" data-testid="capture-status">
              {{ (capture.noteId() ? (capture.saving() ? 'capture.saving' : 'capture.saved') : 'capture.hint') | transloco }}
            </span>
            <button type="button" class="btn primary" (click)="capture.close()" data-testid="capture-done">
              {{ 'capture.done' | transloco }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class QuickCapture {
  protected readonly capture = inject(CaptureService);
  private readonly area = viewChild<ElementRef<HTMLTextAreaElement>>('area');

  constructor() {
    effect(() => {
      if (this.capture.isOpen()) {
        queueMicrotask(() => this.area()?.nativeElement.focus());
      }
    });
  }

  protected onInput(event: Event): void {
    this.capture.edit((event.target as HTMLTextAreaElement).value);
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
      event.preventDefault();
      void this.capture.close();
    }
  }
}
