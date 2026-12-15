import { Component, signal } from '@angular/core';
import type { ProjectReport, WyonApi } from '@wyon/core';

type Opened = ProjectReport & { readonly folder: string };

declare global {
  interface Window {
    /** Provided by the shell's preload script. Absent when the page runs in a plain browser. */
    wyon?: WyonApi;
  }
}

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly desktop = typeof window !== 'undefined' && window.wyon !== undefined;
  protected readonly report = signal<Opened | null>(null);
  protected readonly busy = signal(false);

  protected async open(): Promise<void> {
    if (!window.wyon) {
      return;
    }
    this.busy.set(true);
    try {
      const opened = await window.wyon.openProject();
      if (opened) {
        this.report.set(opened);
      }
    } finally {
      this.busy.set(false);
    }
  }
}
