import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppSettingsService } from '../core/settings/app-settings.service';
import { StructureStore } from './structure-store';
import { arcColor, arcLetter } from './arc-colors';

/** Details of the selected section or text: name, label, summary, notes (structure.md), status, date and arcs. */
@Component({
  selector: 'wyon-node-details',
  imports: [TranslocoPipe],
  template: `
    <section class="box node-details" [attr.aria-label]="'structure.details' | transloco" data-testid="node-details">
      @if (section(); as s) {
        <h2>{{ 'structure.section' | transloco }}</h2>
        <div class="field">
          <label for="nd-title">{{ 'structure.name' | transloco }}</label>
          <input id="nd-title" type="text" [value]="s.title" (change)="store.patchSection(s.id, { title: val($event) })" data-testid="detail-title" />
        </div>
        <div class="field">
          <label for="nd-label">{{ 'structure.label' | transloco }}</label>
          <input id="nd-label" type="text" [value]="s.label ?? ''" (change)="store.patchSection(s.id, { label: nul($event) })" data-testid="detail-label" />
        </div>
        <div class="field">
          <label for="nd-summary">{{ 'structure.summary' | transloco }}</label>
          <textarea id="nd-summary" rows="3" [value]="s.summary ?? ''" (change)="store.patchSection(s.id, { summary: nul($event) })" data-testid="detail-summary"></textarea>
        </div>
        <div class="field">
          <label for="nd-notes">{{ 'structure.notes' | transloco }}</label>
          <textarea id="nd-notes" rows="3" [value]="s.notes ?? ''" (change)="store.patchSection(s.id, { notes: nul($event) })" data-testid="detail-notes"></textarea>
        </div>
        <button type="button" class="btn danger" (click)="store.removeSection(s.id)" data-testid="remove-section">{{ 'structure.remove-section' | transloco }}</button>
      } @else if (text(); as t) {
        <h2>{{ 'structure.text' | transloco }}</h2>
        <div class="field">
          <label for="nd-title">{{ 'structure.name' | transloco }}</label>
          <input id="nd-title" type="text" [value]="t.title" (change)="store.patchText(t.id, { title: val($event) })" data-testid="detail-title" />
        </div>
        <div class="field">
          <label for="nd-label">{{ 'structure.label' | transloco }}</label>
          <input id="nd-label" type="text" [value]="t.label ?? ''" (change)="store.patchText(t.id, { label: nul($event) })" data-testid="detail-label" />
        </div>
        <div class="row wrap">
          <div class="field">
            <label for="nd-status">{{ 'sheet.status' | transloco }}</label>
            <select id="nd-status" (change)="store.patchText(t.id, { status: nul($event) })" data-testid="detail-status">
              <option value="" [selected]="!t.status">-</option>
              @for (s of statuses(); track s.id) {
                <option [value]="s.id" [selected]="t.status === s.id">{{ s.label }}</option>
              }
            </select>
          </div>
          <div class="field">
            <label for="nd-date">{{ 'structure.date' | transloco }}</label>
            <input id="nd-date" type="text" placeholder="YYYY-MM-DD" [value]="t.date ?? ''" (change)="store.patchText(t.id, { date: nul($event) })" data-testid="detail-date" />
          </div>
        </div>
        <div class="field">
          <label for="nd-summary">{{ 'structure.summary' | transloco }}</label>
          <textarea id="nd-summary" rows="3" [value]="t.summary ?? ''" (change)="store.patchText(t.id, { summary: nul($event) })" data-testid="detail-summary"></textarea>
        </div>
        <h3>{{ 'structure.arcs' | transloco }}</h3>
        <div class="chips" data-testid="detail-arcs">
          @for (name of textArcs(); track name) {
            <span class="chip" [style.border-left]="'0.4rem solid ' + colorOf(name)">
              {{ name }}
              <button type="button" class="btn link" (click)="store.removeFromArc(t.id, name)" [attr.aria-label]="'structure.arc.leave' | transloco: { name }" data-testid="arc-leave">&times;</button>
            </span>
          } @empty {
            <span class="muted small">{{ 'structure.arc.none-for-text' | transloco }}</span>
          }
        </div>
        <form class="row" (submit)="joinArc($event, t.id)">
          <input type="text" list="arc-names" [attr.aria-label]="'structure.arc.name' | transloco" [placeholder]="'structure.arc.name' | transloco" [value]="arcName()" (input)="arcName.set(val($event))" data-testid="arc-name" />
          <datalist id="arc-names">
            @for (a of store.arcs(); track a.name) {
              <option [value]="a.name"></option>
            }
          </datalist>
          <button type="submit" class="btn" data-testid="arc-join">{{ 'structure.arc.join' | transloco }}</button>
        </form>
        <div class="row wrap">
          <button type="button" class="btn primary" (click)="write(t.id)" data-testid="write-text">{{ 'structure.write' | transloco }}</button>
          @if (placed()) {
            <button type="button" class="btn" (click)="store.detachText(t.id)" data-testid="detach-text">{{ 'structure.detach' | transloco }}</button>
          } @else {
            <button type="button" class="btn" (click)="store.move(t.id, { parentId: null })" data-testid="place-text">{{ 'structure.place' | transloco }}</button>
          }
        </div>
      } @else {
        <p class="muted" data-testid="details-empty">{{ 'structure.select-hint' | transloco }}</p>
      }
    </section>
  `,
})
export class NodeDetails {
  protected readonly store = inject(StructureStore);
  private readonly router = inject(Router);
  private readonly settings = inject(AppSettingsService);
  private readonly transloco = inject(TranslocoService);

  protected readonly arcName = signal('');

  protected readonly section = computed(() => {
    const node = this.store.selected();
    return node?.kind === 'section' ? node : null;
  });
  protected readonly text = computed(() => {
    const id = this.store.selectedId();
    const node = this.store.selected();
    if (id === null) return null;
    if (node && node.kind !== 'text') return null;
    return this.store.details()[id] ?? null;
  });
  protected readonly placed = computed(() => this.store.selected() !== null);
  protected readonly statuses = computed(() =>
    this.settings.settings().statuses.map((s) => ({ id: s.id, label: s.name ?? this.transloco.translate(`status.${s.id}`) })),
  );
  protected readonly textArcs = computed(() => {
    const id = this.store.selectedId();
    return id === null ? [] : this.store.arcsOfText(id);
  });

  protected colorOf(name: string): string {
    return arcColor(Math.max(0, this.store.arcs().findIndex((a) => a.name === name)));
  }

  protected letterOf(name: string): string {
    return arcLetter(Math.max(0, this.store.arcs().findIndex((a) => a.name === name)));
  }

  protected val(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  /** A cleared field clears the value (null), as the API expects. */
  protected nul(event: Event): string | null {
    const value = (event.target as HTMLInputElement).value.trim();
    return value === '' ? null : value;
  }

  protected async joinArc(event: Event, textId: string): Promise<void> {
    event.preventDefault();
    await this.store.addToArc(textId, this.arcName());
    this.arcName.set('');
  }

  protected write(id: string): void {
    void this.router.navigate(['/writing', id]);
  }
}
