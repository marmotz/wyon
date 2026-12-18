import type { EnvironmentProviders, Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding, type Routes } from '@angular/router';
import type { WyonApi } from '@wyon/core';
import { createMockApi, type MockApiOptions } from '../app/core/api/mock-api';
import { WYON_API } from '../app/core/api/wyon-api';
import { provideCommands } from '../app/core/commands/command-registry';
import { LanguageService, provideI18n } from '../app/core/i18n/i18n';
import { ProjectState } from '../app/core/project/project-state';
import { shellCommands } from '../app/shell/shell-commands';

export interface HarnessOptions extends MockApiOptions {
  /** Open the demo project before the test starts. Default false. */
  readonly project?: boolean;
  /** Interface language. Default en-GB, so assertions read in English. */
  readonly language?: string;
  readonly routes?: Routes;
  /** Extra providers, e.g. palette sources or command contributions. */
  readonly providers?: readonly (Provider | EnvironmentProviders)[];
}

export interface Harness {
  readonly api: WyonApi;
}

/** Configures TestBed with the in-memory API, Transloco with the real language packs, and the router. */
export async function setupHarness(options: HarnessOptions = {}): Promise<Harness> {
  const api = createMockApi(options);
  await api.updateSettings({ language: options.language ?? 'en-GB' });
  TestBed.configureTestingModule({
    providers: [
      { provide: WYON_API, useValue: api },
      provideRouter(options.routes ?? [], withComponentInputBinding()),
      provideI18n(),
      provideCommands(shellCommands),
      ...(options.providers ?? []),
    ],
  });
  await TestBed.inject(LanguageService).init();
  if (options.project) {
    await TestBed.inject(ProjectState).open();
  }
  return { api };
}

/** Text of the first element matching `selector`, trimmed and with collapsed spaces. */
export function textOf(root: HTMLElement, selector: string): string {
  return (root.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export function byTestId<T extends HTMLElement = HTMLElement>(root: HTMLElement, id: string): T {
  const el = root.querySelector<T>(`[data-testid="${id}"]`);
  if (!el) {
    throw new Error(`no element with data-testid="${id}"`);
  }
  return el;
}

export function allByTestId<T extends HTMLElement = HTMLElement>(root: HTMLElement, id: string): T[] {
  return [...root.querySelectorAll<T>(`[data-testid="${id}"]`)];
}

/** Types into an input, textarea or select and dispatches the events Angular listens to. */
export function fill(el: HTMLElement, value: string, event: 'input' | 'change' = 'input'): void {
  (el as HTMLInputElement).value = value;
  el.dispatchEvent(new Event(event, { bubbles: true }));
}

/** Polls until `condition` is true (lazy routes load asynchronously). Fails after `timeoutMs`. */
export async function waitFor(condition: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error('waitFor: condition not met in time');
    }
    await new Promise((r) => setTimeout(r, 10));
  }
}

/** Value currently chosen in a coloured drop-down (wyon-color-select / wyon-status-select). */
export function choiceValue(host: HTMLElement): string {
  return host.querySelector<HTMLElement>('[data-testid="choice-trigger"]')!.dataset['value'] ?? '';
}

/** Opens a coloured drop-down and clicks the option with that value. */
export async function pickChoice(fixture: { whenStable(): Promise<unknown> }, host: HTMLElement, value: string): Promise<void> {
  host.querySelector<HTMLElement>('[data-testid="choice-trigger"]')!.click();
  await fixture.whenStable();
  host.querySelector<HTMLElement>(`[data-testid="choice-option"][data-value="${value}"]`)!.click();
  await fixture.whenStable();
}

/** Value currently chosen in a `wyon-select` family drop-down, read from its trigger (`data-testid="<testId>"`). */
export function selectedValue(host: HTMLElement, testId: string): string {
  return byTestId(host, testId).dataset['value'] ?? '';
}

/** Opens the drop-down with that test id and clicks the option with that id (`<testId>-<id>`). */
export async function chooseOption(fixture: { whenStable(): Promise<unknown> }, host: HTMLElement, testId: string, id: string): Promise<void> {
  byTestId(host, testId).click();
  await fixture.whenStable();
  byTestId(host, `${testId}-${id}`).click();
  await fixture.whenStable();
}
