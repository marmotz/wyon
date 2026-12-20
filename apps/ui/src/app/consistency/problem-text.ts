import type { TranslocoService } from '@jsverse/transloco';
import { reasonCode, type Problem } from '@wyon/core';

/** A reason given by the readers, in the interface language; as written when it is not a known one. */
export function reasonText(reason: string, transloco: TranslocoService): string {
  const known = reasonCode(reason);
  return known === null ? reason : transloco.translate(`consistency.reason.${known.code}`, { value: known.value ?? '' });
}

/** The message of a problem in the interface language. */
export function problemText(problem: Problem, transloco: TranslocoService): string {
  if (problem.code === undefined) return problem.message;
  const reason = problem.params?.['reason'];
  const params = { ...problem.params, ...(typeof reason === 'string' ? { reason: reasonText(reason, transloco) } : {}) };
  return transloco.translate(`consistency.message.${problem.code}`, params);
}
