/** The part of a DOM element needed to have it checked again (this package is typed without the DOM). */
export interface Checkable {
  spellcheck: boolean;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

/**
 * Has Chromium check the focused field again. It checks a field once: when the dictionary arrives after the text
 * (first use of a language, downloaded on demand), nothing would be underlined until retyped. Turning spell
 * checking off and on is what makes it forget the field was checked.
 */
export function recheckSpelling(field: Checkable | null): void {
  if (!field?.spellcheck) return;
  const attribute = field.getAttribute('spellcheck');
  field.spellcheck = false;
  field.spellcheck = true;
  if (attribute === null) field.removeAttribute('spellcheck');
  else field.setAttribute('spellcheck', attribute);
}
