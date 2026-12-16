export type WyonErrorCode =
  | 'not-a-project'
  | 'project-exists'
  | 'not-found'
  | 'invalid'
  | 'conflict'
  | 'migration-failed';

/** Error raised by the project service. The code lets the interface react without parsing the message. */
export class WyonError extends Error {
  constructor(
    readonly code: WyonErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'WyonError';
  }
}
