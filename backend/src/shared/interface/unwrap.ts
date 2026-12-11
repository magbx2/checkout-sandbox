import type { DomainError } from '../domain/domain-error';
import { isErr, type Result } from '../rop/result';
import { DomainErrorException } from './domain-error.exception';

export const unwrapOrThrow = <T>(result: Result<T, DomainError>): T => {
  if (isErr(result)) throw new DomainErrorException(result.error);
  return result.value;
};
