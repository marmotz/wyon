import type { LanguagePackSource } from '@wyon/core';
import enGB from '../../../../../../languages/en-GB/ui.json';
import enUS from '../../../../../../languages/en-US/ui.json';
import fr from '../../../../../../languages/fr/ui.json';

interface BundledPack {
  readonly name: string;
  readonly ui: Readonly<Record<string, string>>;
}

/** The starter packs of the repository, bundled so the interface runs without the shell. */
const PACKS: Readonly<Record<string, BundledPack>> = {
  fr: { name: 'Français', ui: fr },
  'en-GB': { name: 'English (British)', ui: enGB },
  'en-US': { name: 'English (American)', ui: enUS },
};

export const bundledLanguages: LanguagePackSource = {
  async folders() {
    return Object.keys(PACKS);
  },
  async readFile(folder, file) {
    const pack = PACKS[folder];
    if (!pack) {
      return null;
    }
    if (file === 'language.yaml') {
      return `code: ${folder}\nname: ${pack.name}\ninterface: true\nwork: true\n`;
    }
    return file === 'ui.json' ? JSON.stringify(pack.ui) : null;
  },
};
