import { describe, expect, it } from 'vitest';
import { newProject, reopen } from '../test/support';
import { AppService } from './app-service';
import { addToDictionary, DICTIONARY_FILE, readDictionary } from './dictionary';
import { createMemoryStore } from './memory-store';

const app = (config = createMemoryStore()) => ({ config, service: new AppService({ config, languages: { folders: async () => [], readFile: async () => null } }) });

describe('spelling dictionaries', () => {
  it('has no words and writes nothing when the file is absent', async () => {
    const store = createMemoryStore();
    expect(await readDictionary(store)).toEqual([]);
    expect(store.files.size).toBe(0);
  });

  it('writes one word per line, sorted', async () => {
    const store = createMemoryStore();
    await addToDictionary(store, 'Zoran');
    expect(await addToDictionary(store, '  Aélis ')).toEqual(['Aélis', 'Zoran']);
    expect(store.files.get(DICTIONARY_FILE)).toBe('Aélis\nZoran\n');
  });

  it('does not write a word already there', async () => {
    const store = createMemoryStore({ [DICTIONARY_FILE]: 'Zoran\n' });
    expect(await addToDictionary(store, 'Zoran')).toEqual(['Zoran']);
    expect(store.writes).toEqual([]);
  });

  it('cleans a hand-edited file', async () => {
    const store = createMemoryStore({ [DICTIONARY_FILE]: '\uFEFFZoran\r\n\r\n Aélis \nZoran' });
    expect(await readDictionary(store)).toEqual(['Aélis', 'Zoran']);
    await addToDictionary(store, 'Mira');
    expect(store.files.get(DICTIONARY_FILE)).toBe('Aélis\nMira\nZoran\n');
  });

  it.each(['', '   ', 'two words', 'line\nbreak', 42 as unknown as string])('refuses %j', async (word) => {
    const store = createMemoryStore();
    await expect(addToDictionary(store, word)).rejects.toMatchObject({ code: 'invalid' });
    expect(store.files.size).toBe(0);
  });

  it('keeps the project words in the project folder', async () => {
    const { service, store } = await newProject();
    expect(await service.getDictionary()).toEqual([]);
    await Promise.all([service.addDictionaryWord('Zoran'), service.addDictionaryWord('Aélis')]);
    expect(store.files.get(DICTIONARY_FILE)).toBe('Aélis\nZoran\n');
    expect(await (await reopen(store)).service.getDictionary()).toEqual(['Aélis', 'Zoran']);
  });

  it('keeps the global words in the application data folder', async () => {
    const { service, config } = app();
    await Promise.all([service.addDictionaryWord('Zoran'), service.addDictionaryWord('Aélis')]);
    expect(config.files.get(DICTIONARY_FILE)).toBe('Aélis\nZoran\n');
    expect(await app(config).service.getDictionary()).toEqual(['Aélis', 'Zoran']);
  });
});
