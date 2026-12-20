# Editor appearance

## Text layout (D75)

- Text **centred** in the writing area and **justified**.
- **No distraction-free mode** for the moment.
- A single text edited at a time, with **tabs** to switch between them (see [writing.md](writing.md)). Side-by-side text only exists as text plus sheets of the [panel](sheet-panel.md).

- The appearance settings of the editor (theme, font, size, line spacing, width, justification) are in the side column, like the writing aids, one panel at a time.

## Themes (D75)

- Several themes to choose from: everyone has their preferences.
- **Light** themes preferred by default, with **dark themes** too.
- Application setting (see [settings.md](settings.md)).

## Fonts (D76)

Main criterion: **readability**, before aesthetics. Ideally both.

**Starting decision** (D81): start from **sans-serif** fonts; without more precise instructions, choose **modern, pretty and pleasant** fonts. The choice remains the author's.

### Offered fonts (D89)

WYON offers **all the candidate fonts below**. **Inter is the default font (D98, which replaces Atkinson Hyperlegible Next as the default of D89).** The author chooses their font in the **application settings**.

### OFL 1.1 licence

The candidate fonts are (to be checked for each) under the SIL Open Font License. What this implies, according to the official FAQ ([OFL-FAQ](https://openfontlicense.org/ofl-faq/)):
- **No problem shipping these fonts with WYON**, including in software that is sold.
- The fonts **remain under OFL** even if WYON has a more restrictive licence; users can extract them.
- We **do not modify them**: a modification (including a format change) requires renaming the font if a reserved name exists. Shipping them as they are avoids this issue.
- The **licence text** and copyright notice must be **provided** with the fonts.
- This is not legal advice; to be confirmed for each font at implementation time.

### Candidate fonts

Criteria: sans-serif, modern, readable, complete French accents, regular, italic and bold weights, free licence allowing them to be shipped with the application. **Licences and rendering to be checked** for each, unless stated otherwise.

| Family | Particularity |
|---|---|
| Atkinson Hyperlegible Next | Designed for maximum readability (distinguishing similar letters). OFL 1.1 licence according to the Debian package |
| Source Sans 3 | Neutral and very readable in long text |
| Inter | Modern, very crisp on screen |
| IBM Plex Sans | Modern, assertive character |
| Nunito Sans | Soft and warm, pleasant reading |
| Open Sans | Classic, very widespread, readable |
| DM Sans | Geometric, elegant |
| Work Sans | Modern, good readability at medium size |

Studies on dyslexia tend to cite Helvetica, Arial and Verdana, commercial or system fonts: not retained for lack of a safe free licence, but Atkinson Hyperlegible and Source Sans 3 are close to them in spirit (sans-serif, upright, readable).

State of the research ([../research/typography-and-fonts.md](../research/typography-and-fonts.md)): the studies found mostly concern dyslexia. They favour upright sans-serif fonts (Helvetica, Arial, Verdana). A font designed for dyslexia (OpenDyslexic) brings no demonstrated gain. Little data on long reading for all readers: the list of offered fonts remains **to be established**, with a small choice including sans-serif and serif fonts, at the author's choice.

## Styles and typography per language (D77)

See [localization.md](localization.md): dialogue conventions, quotation marks and spaces specific to French, British English and American English.
