import { Note, joinFile } from './note-syntax';

const WORDS = (
  'le la de un une des et mais ou donc car ni que qui quoi dont où elle il nous vous ils marche route nuit jour ' +
  'maison porte fenêtre rivière montagne forêt silence regard main voix pas temps ombre lumière vent pluie ' +
  'chemin village pierre feu eau terre ciel sentait disait venait partait cherchait attendait savait voulait'
).split(' ');

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Builds a realistic text file: front matter, paragraphs, dialogue, links, notes and comments. */
export function generateSampleFile(wordCount = 30000, seed = 7): string {
  const random = rng(seed);
  const word = (): string => WORDS[Math.floor(random() * WORDS.length)];
  const paragraphs: string[] = [];
  const notes: Note[] = [];
  let words = 0;
  let index = 0;

  while (words < wordCount) {
    const length = 40 + Math.floor(random() * 80);
    const parts: string[] = [];
    for (let i = 0; i < length; i++) {
      parts.push(word());
    }
    let text = parts.join(' ');
    text = text.charAt(0).toUpperCase() + text.slice(1) + '.';

    if (index % 4 === 0) {
      text = `— ${text}`;
    }
    if (index % 7 === 0) {
      text = text.replace(/ (\w+) (\w+) /, ` [$1](wyon:fiche/01J${index}) $2 `);
    }
    if (index % 9 === 0) {
      text = text.replace(/ (\w+) (\w+) /, ` {==$1 $2==}{>>à reprendre ${index}<<} `);
    }
    if (index % 5 === 0) {
      const id = `n${notes.length + 1}`;
      text = text.replace(/ (\w+) /, ` $1[^${id}] `);
      notes.push({ id, flags: index % 10 === 0 ? ['author', 'todo'] : [], text: `Note ${id} sur le passage ${index}.` });
    }

    paragraphs.push(text);
    words += length;
    index++;
  }

  return joinFile({
    frontMatter: 'id: 01JSAMPLE\ntype: text\nstatus: todo',
    body: paragraphs.join('\n\n'),
    notes,
  });
}
