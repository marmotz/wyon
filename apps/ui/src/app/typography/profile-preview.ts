import { Component, computed, input } from '@angular/core';
import { applyTextRules, type TypographyProfile } from '@wyon/core';

/** Sample lines typed with plain keyboard characters: the rules of the profile turn them into the real ones. */
export function sampleLines(profile: TypographyProfile): string[] {
  const { open, close } = profile.text.nestedQuotes;
  const lines = profile.language.startsWith('fr')
    ? ['-- Tu viens vraiment? demanda Marie.', `Elle relut le mot: "Retrouve-moi au ${open}vieux phare${close}, c'est urgent..."`, 'Le vent -- glacial -- se levait sur la jetée, et la nuit tombait déjà sur les bateaux restés au port.']
    : ['-- Are you really coming? Mary asked.', `She read the note again: "Meet me at the ${open}old lighthouse${close}, it's urgent..."`, 'The wind -- bitterly cold -- rose over the pier, and night was already falling on the boats left in the harbour.'];
  return lines.map((line) => applyTextRules(line, profile));
}

/** A page of sample text set with the rules and the layout of a profile, updated while it is edited. */
@Component({
  selector: 'wyon-profile-preview',
  template: `
    <div
      class="paper"
      [attr.lang]="profile().language"
      [style.font-family]="font()"
      [style.font-size.pt]="profile().layout.size / 2"
      [style.line-height]="profile().layout.lineTwips / 240"
      [style.text-align]="profile().layout.justified ? 'justify' : 'left'"
      [style.hyphens]="profile().layout.hyphenation ? 'auto' : 'manual'"
      data-testid="profile-preview"
    >
      @for (line of lines(); track $index) {
        <p [style.text-indent.pt]="profile().layout.firstLineIndentTwips / 20" [style.margin-bottom.pt]="profile().layout.paragraphSpacingTwips / 20">{{ line }}</p>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .paper { max-width: 34rem; margin: 0 auto; padding: 1.75rem 2.25rem; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow); }
    p { margin: 0; white-space: pre-wrap; }
  `,
})
export class ProfilePreview {
  readonly profile = input.required<TypographyProfile>();
  protected readonly lines = computed(() => sampleLines(this.profile()));
  protected readonly font = computed(() => `"${this.profile().layout.font.replace(/"/g, '')}", serif`);
}
