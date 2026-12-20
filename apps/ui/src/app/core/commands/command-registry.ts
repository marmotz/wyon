import { InjectionToken, Injector, Service, computed, inject, runInInjectionContext, signal, type Provider } from '@angular/core';
import { comboFromEvent, formatCombo, normalizeCombo, type KeyLike } from './combo';

/**
 * An action of the application (D59, D64): reachable from the palette, and optionally from a shortcut.
 * Every mouse action of a screen should be registered as a command.
 */
export interface Command {
  /** Stable identifier, also the key of the shortcut settings (`nav.bible`, `capture.open`). */
  readonly id: string;
  /** Interface key of the label. */
  readonly labelKey: string;
  /** Interface key of the group shown in the palette. */
  readonly groupKey?: string;
  /** Default combination (`Mod+K`, `Alt+N`). The author can change it in the settings. */
  readonly shortcut?: string;
  /** Extra words that find the command in the palette. */
  readonly keywords?: readonly string[];
  /** Hidden from the palette and ignored by shortcuts when it returns false. */
  readonly enabled?: () => boolean;
  readonly run: () => void | Promise<void>;
}

/** A factory run once at startup in an injection context, so it can `inject()` services. */
export type CommandFactory = () => readonly Command[];

export const COMMAND_CONTRIBUTIONS = new InjectionToken<CommandFactory[]>('COMMAND_CONTRIBUTIONS');

/**
 * Extension point: a feature adds its commands without touching the shell.
 * `provideCommands(() => { const router = inject(Router); return [{ ... }]; })`
 */
export function provideCommands(factory: CommandFactory): Provider {
  return { provide: COMMAND_CONTRIBUTIONS, multi: true, useValue: factory };
}

/** Registry of commands and their shortcuts. */
@Service()
export class CommandRegistry {
  private readonly injector = inject(Injector);
  private readonly byId = signal<ReadonlyMap<string, Command>>(new Map());
  private readonly overrides = signal<Readonly<Record<string, string>>>({});
  private initialised = false;

  /** Every registered command, enabled or not. */
  readonly all = computed(() => [...this.byId().values()]);
  readonly shortcutOverrides = this.overrides.asReadonly();

  /** Runs the factories provided with {@link provideCommands}. Idempotent. */
  init(): void {
    if (this.initialised) {
      return;
    }
    this.initialised = true;
    for (const factory of this.injector.get(COMMAND_CONTRIBUTIONS, [], { optional: true }) ?? []) {
      this.register(...runInInjectionContext(this.injector, factory));
    }
  }

  /** Adds commands (an existing id is replaced). Returns the function that removes them again. */
  register(...commands: readonly Command[]): () => void {
    this.byId.update((map) => {
      const next = new Map(map);
      for (const command of commands) {
        next.set(command.id, command);
      }
      return next;
    });
    return () =>
      this.byId.update((map) => {
        const next = new Map(map);
        for (const command of commands) {
          if (next.get(command.id) === command) {
            next.delete(command.id);
          }
        }
        return next;
      });
  }

  get(id: string): Command | undefined {
    return this.byId().get(id);
  }

  setOverrides(overrides: Readonly<Record<string, string>>): void {
    this.overrides.set(overrides);
  }

  /** Combination in force: the author's choice, else the default. */
  shortcutOf(id: string): string | undefined {
    const custom = this.overrides()[id];
    const combo = custom ?? this.get(id)?.shortcut;
    return combo === undefined || combo === '' ? undefined : normalizeCombo(combo);
  }

  /** Commands the author can run now, in registration order. */
  available(): readonly Command[] {
    return this.all().filter((c) => c.enabled?.() ?? true);
  }

  /** {@link shortcutOf} as shown to the author. */
  shortcutLabel(id: string): string | undefined {
    const combo = this.shortcutOf(id);
    return combo === undefined ? undefined : formatCombo(combo);
  }

  /** Another command that already uses `combo`, if any. */
  conflictOf(combo: string, exceptId: string): Command | undefined {
    const wanted = normalizeCombo(combo);
    return this.all().find((c) => c.id !== exceptId && this.shortcutOf(c.id) === wanted);
  }

  async run(id: string): Promise<boolean> {
    const command = this.get(id);
    if (!command || !(command.enabled?.() ?? true)) {
      return false;
    }
    await command.run();
    return true;
  }

  /** Global keydown entry point. Returns true when a command took the key. */
  handleKey(event: KeyLike & { preventDefault?: () => void }): boolean {
    const combo = comboFromEvent(event);
    if (combo === null) {
      return false;
    }
    const hit = this.available().find((c) => this.shortcutOf(c.id) === combo);
    if (!hit) {
      return false;
    }
    event.preventDefault?.();
    void this.run(hit.id);
    return true;
  }
}
