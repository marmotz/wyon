import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { parsePartialDate } from '@wyon/core';
import { StatusSelect } from '../shared/ui/status-select';
import { StructureStore } from './structure-store';
import { arcColor, arcLetter } from './arc-colors';
import { Button } from '../shared/ui/button';
import { Field } from '../shared/ui/field';
import { Chip } from '../shared/ui/chip';
import { Card } from '../shared/ui/card';
import { Suggest } from '../shared/ui/suggest';
import { DateField } from '../shared/ui/date-field';
import { Empty } from '../shared/ui/empty';
import { TitleField } from '../shared/ui/title-field';

/** Details of the selected section or text: name, label, summary, notes (structure.md), status, date and arcs. */
@Component({
  selector: 'wyon-node-details',
  imports: [TitleField, Empty, Card, Chip, Button, TranslocoPipe, StatusSelect, Field, Suggest, DateField],
  template: `
    <section wyon-card class="node-details" [attr.aria-label]="'structure.details' | transloco" data-testid="node-details">
      @if (section(); as current) {
        @for (s of [current]; track s.id) {
        <h2 class="kind">{{ 'structure.section' | transloco }}</h2>
        <wyon-title-field [label]="'structure.name' | transloco" [placeholder]="'structure.untitled' | transloco" [value]="s.title" (committed)="store.patchSection(s.id, { title: $event })" testId="detail-title" />
        <div wyon-field spaced [label]="'structure.label' | transloco" for="nd-label">
          <input id="nd-label" type="text" [value]="s.label ?? ''" (change)="store.patchSection(s.id, { label: nul($event) })" data-testid="detail-label" />
        </div>
        <div wyon-field spaced [label]="'structure.summary' | transloco" for="nd-summary">
          <textarea id="nd-summary" rows="3" [value]="s.summary ?? ''" (change)="store.patchSection(s.id, { summary: nul($event) })" data-testid="detail-summary"></textarea>
        </div>
        <div wyon-field spaced [label]="'structure.notes' | transloco" for="nd-notes">
          <textarea id="nd-notes" rows="3" [value]="s.notes ?? ''" (change)="store.patchSection(s.id, { notes: nul($event) })" data-testid="detail-notes"></textarea>
        </div>
        <button type="button" wyon-button variant="danger" (click)="store.removeSection(s.id)" data-testid="remove-section">{{ 'structure.remove-section' | transloco }}</button>
        }
      } @else if (text(); as current) {
        @for (t of [current]; track t.id) {
        <h2 class="kind">{{ 'structure.text' | transloco }}</h2>
        <wyon-title-field [label]="'structure.name' | transloco" [placeholder]="'structure.untitled' | transloco" [value]="t.title" (committed)="store.patchText(t.id, { title: $event })" testId="detail-title" />
        <div wyon-field spaced [label]="'structure.label' | transloco" for="nd-label">
          <input id="nd-label" type="text" [value]="t.label ?? ''" (change)="store.patchText(t.id, { label: nul($event) })" data-testid="detail-label" />
        </div>
        <div class="detail-pair">
          <div wyon-field spaced [label]="'sheet.status' | transloco" for="nd-status">
            <wyon-status-select [value]="t.status" (valueChange)="store.patchText(t.id, { status: $event })" testId="detail-status" />
          </div>
          <div wyon-field spaced [label]="'structure.date' | transloco" for="nd-date" [error]="dateRejected() === t.id ? ('structure.date-invalid' | transloco) : null">
            <wyon-date-field inputId="nd-date" testId="detail-date" [value]="t.date ?? ''" (committed)="setDate(t.id, $event)" />
          </div>
        </div>
        <div wyon-field spaced [label]="'structure.summary' | transloco" for="nd-summary">
          <textarea id="nd-summary" rows="3" [value]="t.summary ?? ''" (change)="store.patchText(t.id, { summary: nul($event) })" data-testid="detail-summary"></textarea>
        </div>
        <h3>{{ 'structure.arcs' | transloco }}</h3>
        <div class="chips" data-testid="detail-arcs">
          @for (name of textArcs(); track name) {
            <span wyon-chip removable class="arc-chip" [removeLabel]="'structure.arc.leave' | transloco: { name }" removeTestId="arc-leave" (removed)="store.removeFromArc(t.id, name)"><span class="arc-dot" aria-hidden="true" [style.background]="colorOf(name)">{{ letterOf(name) }}</span> {{ name }}</span>
          } @empty {
            <span class="muted small">{{ 'structure.arc.none-for-text' | transloco }}</span>
          }
        </div>
        <form class="row wrap arc-form" (submit)="joinArc($event, t.id)">
          <wyon-suggest [suggestions]="arcNames()">
            <input type="text" [attr.aria-label]="'structure.arc.name' | transloco" [placeholder]="'structure.arc.name' | transloco" [value]="arcName()" (input)="arcName.set(val($event))" data-testid="arc-name" />
          </wyon-suggest>
          <button type="submit" wyon-button data-testid="arc-join">{{ 'structure.arc.join' | transloco }}</button>
        </form>
        <div class="row wrap detail-actions">
          <button type="button" wyon-button variant="primary" (click)="write(t.id)" data-testid="write-text">{{ 'structure.write' | transloco }}</button>
          @if (placed()) {
            <button type="button" wyon-button (click)="store.detachText(t.id)" data-testid="detach-text">{{ 'structure.detach' | transloco }}</button>
          } @else {
            <button type="button" wyon-button (click)="store.move(t.id, { parentId: null })" data-testid="place-text">{{ 'structure.place' | transloco }}</button>
          }
        </div>
        }
      } @else {
        <p wyon-empty data-testid="details-empty">{{ 'structure.select-hint' | transloco }}</p>
      }
    </section>
  `,
})
export class NodeDetails {
  protected readonly store = inject(StructureStore);
  private readonly router = inject(Router);

  protected readonly arcName = signal('');
  /** Text whose typed date could not be read. */
  protected readonly dateRejected = signal<string | null>(null);
  protected readonly arcNames = computed(() => this.store.arcs().map((a) => a.name));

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
  protected readonly textArcs = computed(() => {
    const id = this.store.selectedId();
    return id === null ? [] : this.store.arcsOfText(id);
  });

  /** A date the story cannot use is not saved, and the field says why. */
  protected async setDate(textId: string, date: string): Promise<void> {
    const rejected = date !== '' && parsePartialDate(date) === null;
    this.dateRejected.set(rejected ? textId : null);
    if (!rejected) await this.store.patchText(textId, { date: date || null });
  }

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
