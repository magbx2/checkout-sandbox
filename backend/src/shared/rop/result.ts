export type Result<T, E> = Ok<T> | Err<E>;

export class Ok<T> {
  readonly ok = true;
  constructor(readonly value: T) {}
}

export class Err<E> {
  readonly ok = false;
  constructor(readonly error: E) {}
}

export const ok = <T>(value: T): Ok<T> => new Ok(value);
export const err = <E>(error: E): Err<E> => new Err(error);
export const isOk = <T, E>(result: Result<T, E>): result is Ok<T> => result.ok;
export const isErr = <T, E>(result: Result<T, E>): result is Err<E> => !result.ok;

export const map = <T, U, E>(result: Result<T, E>, fn: (value: T) => U): Result<U, E> =>
  isOk(result) ? ok(fn(result.value)) : result;

export const flatMap = <T, U, E, F>(
  result: Result<T, E>,
  fn: (value: T) => Result<U, F>,
): Result<U, E | F> => (isOk(result) ? fn(result.value) : result);

export const flatMapAsync = async <T, U, E, F>(
  result: Result<T, E>,
  fn: (value: T) => Promise<Result<U, F>>,
): Promise<Result<U, E | F>> => (isOk(result) ? fn(result.value) : result);

export const mapError = <T, E, F>(result: Result<T, E>, fn: (error: E) => F): Result<T, F> =>
  isOk(result) ? result : err(fn(result.error));

export const tap = <T, E>(result: Result<T, E>, fn: (value: T) => void): Result<T, E> => {
  if (isOk(result)) fn(result.value);
  return result;
};

export const pipe = <T>(value: T, ...fns: Array<(input: never) => unknown>): unknown =>
  fns.reduce((current, fn) => fn(current as never), value as unknown);

export const combine = <T, E>(results: Result<T, E>[]): Result<T[], E> => {
  const values: T[] = [];
  
  for (const result of results) {
    if (isErr(result)) return result;
    values.push(result.value);
  }
  return ok(values);
};
