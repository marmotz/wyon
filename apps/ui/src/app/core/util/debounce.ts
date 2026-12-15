export interface Debounced<A extends unknown[]> {
  call(...args: A): void;
  /** Runs the pending call now, if any. */
  flush(): void;
  cancel(): void;
  readonly pending: boolean;
}

/** Trailing debounce with an explicit flush, used for continuous saving. */
export function debounced<A extends unknown[]>(fn: (...args: A) => void, ms: number): Debounced<A> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last: A | null = null;
  const run = (): void => {
    timer = null;
    if (last) {
      const args = last;
      last = null;
      fn(...args);
    }
  };
  return {
    call(...args) {
      last = args;
      if (timer !== null) {
        clearTimeout(timer);
      }
      timer = setTimeout(run, ms);
    },
    flush() {
      if (timer !== null) {
        clearTimeout(timer);
      }
      run();
    },
    cancel() {
      if (timer !== null) {
        clearTimeout(timer);
      }
      timer = null;
      last = null;
    },
    get pending() {
      return last !== null;
    },
  };
}
