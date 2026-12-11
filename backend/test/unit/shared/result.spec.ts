import {
  combine,
  err,
  flatMap,
  flatMapAsync,
  isErr,
  isOk,
  map,
  mapError,
  ok,
  pipe,
  tap,
} from '../../../src/shared/rop/result';

describe('Result', () => {
  it('creates Ok and Err values', () => {
    expect(isOk(ok(1))).toBe(true);
    expect(isErr(ok(1))).toBe(false);
    expect(isErr(err('boom'))).toBe(true);
    expect(isOk(err('boom'))).toBe(false);
  });

  it('maps Ok values and preserves Err', () => {
    expect(map(ok(2), (value) => value * 2)).toEqual(ok(4));
    expect(map(err('boom'), (value: number) => value * 2)).toEqual(err('boom'));
  });

  it('flatMaps and async flatMaps', async () => {
    expect(flatMap(ok(2), (value) => ok(value + 1))).toEqual(ok(3));
    expect(flatMap(err('boom'), (value: number) => ok(value))).toEqual(err('boom'));
    await expect(flatMapAsync(ok(2), async (value) => ok(value + 1))).resolves.toEqual(ok(3));
    await expect(flatMapAsync(err('boom'), async (value: number) => ok(value))).resolves.toEqual(
      err('boom'),
    );
  });

  it('maps errors and taps values', () => {
    expect(mapError(err('boom'), (error) => error.length)).toEqual(err(4));
    expect(mapError(ok(1), (error: string) => error.length)).toEqual(ok(1));
    const seen: number[] = [];
    tap(ok(5), (value) => seen.push(value));
    tap(err('boom'), () => seen.push(0));
    expect(seen).toEqual([5]);
  });

  it('pipes functions and combines results', () => {
    expect(pipe(1, (value: number) => value + 1, (value: number) => value * 3)).toBe(6);
    expect(combine([ok(1), ok(2)])).toEqual(ok([1, 2]));
    expect(combine([ok(1), err('boom')])).toEqual(err('boom'));
  });
});
