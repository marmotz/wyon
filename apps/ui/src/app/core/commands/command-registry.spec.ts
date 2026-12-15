import { inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { COMMAND_CONTRIBUTIONS, CommandRegistry, provideCommands, type Command } from './command-registry';

const keys = (key: string, mods: { ctrlKey?: boolean; altKey?: boolean; shiftKey?: boolean } = {}) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
  preventDefault: vi.fn(),
});

const cmd = (id: string, extra: Partial<Command> = {}): Command => ({ id, labelKey: `cmd.${id}`, run: vi.fn(), ...extra });

describe('CommandRegistry', () => {
  it('registers commands and removes them with the returned function', () => {
    const registry = TestBed.inject(CommandRegistry);
    const dispose = registry.register(cmd('a'), cmd('b'));
    expect(registry.all().map((c) => c.id)).toEqual(['a', 'b']);
    dispose();
    expect(registry.all()).toEqual([]);
  });

  it('a replaced command is not removed by the disposer of the old one', () => {
    const registry = TestBed.inject(CommandRegistry);
    const dispose = registry.register(cmd('a'));
    const second = cmd('a');
    registry.register(second);
    dispose();
    expect(registry.get('a')).toBe(second);
  });

  it('runs a command by shortcut and prevents the default action', () => {
    const registry = TestBed.inject(CommandRegistry);
    const run = vi.fn();
    registry.register(cmd('open', { shortcut: 'Mod+K', run }));
    const event = keys('k', { ctrlKey: true });
    expect(registry.handleKey(event)).toBe(true);
    expect(run).toHaveBeenCalledOnce();
    expect(event.preventDefault).toHaveBeenCalled();
    expect(registry.handleKey(keys('k'))).toBe(false);
  });

  it('ignores a disabled command, in the shortcuts and in run()', async () => {
    const registry = TestBed.inject(CommandRegistry);
    const run = vi.fn();
    registry.register(cmd('x', { shortcut: 'Alt+X', enabled: () => false, run }));
    expect(registry.handleKey(keys('x', { altKey: true }))).toBe(false);
    expect(await registry.run('x')).toBe(false);
    expect(run).not.toHaveBeenCalled();
    expect(registry.available()).toEqual([]);
  });

  it("uses the author's override instead of the default, and finds conflicts", () => {
    const registry = TestBed.inject(CommandRegistry);
    const run = vi.fn();
    registry.register(cmd('one', { shortcut: 'Alt+1', run }), cmd('two', { shortcut: 'Alt+2' }));
    registry.setOverrides({ one: 'Mod+Shift+O' });
    expect(registry.shortcutOf('one')).toBe('Mod+Shift+O');
    expect(registry.handleKey(keys('1', { altKey: true }))).toBe(false);
    expect(registry.handleKey(keys('O', { ctrlKey: true, shiftKey: true }))).toBe(true);
    expect(registry.conflictOf('Alt+2', 'one')?.id).toBe('two');
    expect(registry.conflictOf('Alt+2', 'two')).toBeUndefined();
  });

  it('an empty override removes the shortcut', () => {
    const registry = TestBed.inject(CommandRegistry);
    registry.register(cmd('one', { shortcut: 'Alt+1' }));
    registry.setOverrides({ one: '' });
    expect(registry.shortcutOf('one')).toBeUndefined();
  });

  it('init runs the contributed factories once, in an injection context', () => {
    TestBed.configureTestingModule({
      providers: [provideCommands(() => [cmd(`from-${typeof inject(CommandRegistry)}`)])],
    });
    const registry = TestBed.inject(CommandRegistry);
    registry.init();
    registry.init();
    expect(registry.all().map((c) => c.id)).toEqual(['from-object']);
    expect(TestBed.inject(COMMAND_CONTRIBUTIONS)).toHaveLength(1);
  });
});
