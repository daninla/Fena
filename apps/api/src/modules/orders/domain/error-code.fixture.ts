import { DomainError } from './domain-error.js';

/** Returns the code of the domain error thrown by the action, if any. */
export function errorCode(action: () => unknown): string | undefined {
  try {
    action();
  } catch (error) {
    if (error instanceof DomainError) return error.code;
    throw error;
  }
  return undefined;
}
