import type { SectionNode } from '../src/model.js';

export const BOOK: readonly SectionNode[] = [
  {
    kind: 'section',
    title: 'Part one',
    children: [
      {
        kind: 'text',
        id: 'txt-001',
        title: 'The harbour',
        authorNotes: ['SECRET author note, never exported'],
        paragraphs: [
          ['Marie walked along the harbour at dawn, ', { note: 'The harbour was rebuilt in 1953.' }, 'counting the boats.'],
          ['The fog lifted slowly and the old lighthouse appeared above the roofs.'],
        ],
      },
      {
        kind: 'section',
        title: 'Chapter two',
        children: [
          {
            kind: 'text',
            id: 'txt-002',
            title: 'The letter',
            paragraphs: [
              ['Paul had kept the letter for twenty years without ever opening it.'],
              ['When he finally did, the paper crumbled between his fingers.'],
            ],
          },
        ],
      },
    ],
  },
];
