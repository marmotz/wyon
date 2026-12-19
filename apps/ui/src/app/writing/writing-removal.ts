/** A request to delete a text, with the button to anchor the confirmation under. */
export interface TextRemoval {
  readonly id: string;
  readonly title: string;
  readonly anchor: HTMLElement;
}
