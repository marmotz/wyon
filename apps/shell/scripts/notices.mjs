// Third-party notices shipped with the packaged application.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SEPARATOR = '-'.repeat(80);
const LICENSE_FILE = /^(licen[cs]e|copying|notice)([.-].*)?$/i;

// Sources copied into the code base, which no bundler can report.
const VENDORED = [
  {
    name: 'Feather (some interface icon shapes)',
    license: 'MIT',
    text: `The MIT License (MIT)

Copyright (c) 2013-2023 Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`,
  },
];

/** Entries of the `3rdpartylicenses.txt` written by the Angular build. */
export function parseAngularNotices(content) {
  const entries = [];
  for (const block of content.split(/^-{20,}\r?$/m)) {
    const match = /^\s*Package: (.+?)\r?\nLicense: "?(.*?)"?\r?\n([\s\S]*)$/.exec(block);
    if (match) entries.push({ name: match[1], license: match[2], text: match[3].trim() });
  }
  return entries;
}

/** Entries of the npm packages that esbuild put into a bundle; `baseDir` is its working directory. */
export function collectBundledPackages(metafile, baseDir) {
  const directories = new Set();
  for (const input of Object.keys(metafile.inputs)) {
    const match = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(input);
    if (match) directories.add(join(baseDir, match[1]));
  }
  return [...directories].map((directory) => {
    const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
    const text = readdirSync(directory, { withFileTypes: true })
      .filter((file) => file.isFile() && LICENSE_FILE.test(file.name))
      .map((file) => readFileSync(join(directory, file.name), 'utf8').trim())
      .sort()
      .join('\n\n');
    return { name: manifest.name, license: manifest.license ?? 'UNKNOWN', text };
  });
}

/** One entry per package and licence text, sorted by name. */
export function renderNotices(entries) {
  const unique = new Map(entries.map((entry) => [`${entry.name}\n${entry.text}`, entry]));
  const blocks = [...unique.values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
    .map(({ name, license, text }) => `Package: ${name}\nLicense: ${license}\n${text ? `\n${text}\n` : ''}`);
  return `Third-party software shipped with WYON\n\n${[...blocks, ''].join(`\n${SEPARATOR}\n\n`)}`;
}

/** Content of `THIRD-PARTY-LICENSES.txt` for the interface and the main process bundles. */
export function buildNotices({ angularFile, metafile, baseDir }) {
  if (!existsSync(angularFile)) {
    throw new Error(`Build the interface first: ${angularFile} is missing.`);
  }
  return renderNotices([
    ...parseAngularNotices(readFileSync(angularFile, 'utf8')),
    ...collectBundledPackages(metafile, baseDir),
    ...VENDORED,
  ]);
}
