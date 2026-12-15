import { AfterViewInit, Component, ElementRef, OnDestroy, signal, viewChild } from '@angular/core';
import { Editor } from '@tiptap/core';
import { KeyValuePipe } from '@angular/common';
import { TiptapEditorDirective } from 'ngx-tiptap';
import { createEditor } from './format/editor-factory';
import { Note, ParsedFile, joinFile, parseFile } from './format/note-syntax';
import { generateSampleFile } from './format/sample-text';

interface MarginNote extends Note {
  readonly top: number;
}

@Component({
  selector: 'app-root',
  imports: [TiptapEditorDirective, KeyValuePipe],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements AfterViewInit, OnDestroy {
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private parsed: ParsedFile = { frontMatter: null, body: '', notes: [] };
  private layoutTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly editor: Editor = createEditor(document.createElement('div'));
  protected readonly words = signal(30000);
  protected readonly report = signal<Record<string, string>>({});
  protected readonly margin = signal<readonly MarginNote[]>([]);

  constructor() {
    this.editor.on('update', () => this.scheduleLayout());
  }

  ngAfterViewInit(): void {
    this.load(this.words());
  }

  ngOnDestroy(): void {
    this.editor.destroy();
  }

  protected load(wordCount: number): void {
    const source = generateSampleFile(wordCount);
    const t0 = performance.now();
    this.parsed = parseFile(source);
    const t1 = performance.now();
    this.editor.commands.setContent(this.parsed.body, { contentType: 'markdown' });
    const t2 = performance.now();
    this.layoutMargin();
    const t3 = performance.now();
    this.record({
      words: String(wordCount),
      chars: String(source.length),
      'split file (ms)': (t1 - t0).toFixed(1),
      'parse markdown into editor (ms)': (t2 - t1).toFixed(1),
      'margin layout (ms)': (t3 - t2).toFixed(1),
      notes: String(this.parsed.notes.length),
    });
  }

  protected save(): void {
    const t0 = performance.now();
    const body = this.editor.getMarkdown().replace(/\n+$/, '');
    const out = joinFile({ ...this.parsed, body });
    this.record({ 'serialize (ms)': (performance.now() - t0).toFixed(1), 'file identical after round trip': String(out === joinFile(this.parsed)) });
  }

  /** Inserts characters in the middle of the document and times each transaction. */
  protected async typingBenchmark(): Promise<void> {
    const view = this.editor.view;
    const mid = Math.floor(view.state.doc.content.size / 2);
    this.editor.commands.setTextSelection(mid);
    const durations: number[] = [];
    for (let i = 0; i < 150; i++) {
      const { from } = view.state.selection;
      const t0 = performance.now();
      view.dispatch(view.state.tr.insertText('a', from));
      durations.push(performance.now() - t0);
      if (i % 10 === 0) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
    }
    const sorted = [...durations].sort((a, b) => a - b);
    this.record({
      'typing: median (ms)': sorted[Math.floor(sorted.length / 2)].toFixed(2),
      'typing: p95 (ms)': sorted[Math.floor(sorted.length * 0.95)].toFixed(2),
      'typing: max (ms)': sorted[sorted.length - 1].toFixed(2),
    });
  }

  protected onNoteText(id: string, event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.parsed = { ...this.parsed, notes: this.parsed.notes.map((n) => (n.id === id ? { ...n, text } : n)) };
  }

  private record(values: Record<string, string>): void {
    this.report.update((r) => ({ ...r, ...values }));
  }

  private scheduleLayout(): void {
    clearTimeout(this.layoutTimer);
    this.layoutTimer = setTimeout(() => this.layoutMargin(), 150);
  }

  /** Places each note at the height of its reference, pushing down on collisions. */
  private layoutMargin(): void {
    try {
      this.computeMargin();
    } catch {
      // No layout engine (unit tests in jsdom): leave the margin empty.
      this.margin.set([]);
    }
  }

  private computeMargin(): void {
    const scroller = this.scroller().nativeElement;
    const box = scroller.getBoundingClientRect();
    const refs: { id: string; top: number }[] = [];
    this.editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'footnoteRef') {
        const c = this.editor.view.coordsAtPos(pos);
        refs.push({ id: node.attrs['id'], top: c.top - box.top + scroller.scrollTop });
      }
    });
    const byId = new Map(this.parsed.notes.map((n) => [n.id, n]));
    const placed: MarginNote[] = [];
    let floor = 0;
    for (const ref of refs) {
      const note = byId.get(ref.id);
      if (!note) {
        continue;
      }
      const top = Math.max(ref.top, floor);
      placed.push({ ...note, top });
      floor = top + 56;
    }
    this.margin.set(placed);
  }
}
