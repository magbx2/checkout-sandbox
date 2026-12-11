import { maskSensitive, PiiMaskingLogger } from '../../../src/shared/infrastructure/logger/pii-masking.logger';

describe('PiiMaskingLogger', () => {
  it('masks PII and card secrets recursively', () => {
    expect(
      maskSensitive({
        email: 'juan@example.com',
        nested: [{ phone: '3001234567', cardToken: 'tok', safe: 'value' }],
      }),
    ).toEqual({
      email: '[REDACTED]',
      nested: [{ phone: '[REDACTED]', cardToken: '[REDACTED]', safe: 'value' }],
    });
    expect(maskSensitive('plain')).toBe('plain');
  });

  it('writes structured JSON for every log level', () => {
    const writes: string[] = [];
    const spy = jest.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      writes.push(String(chunk));
      return true;
    });
    const logger = new PiiMaskingLogger();
    logger.log({ email: 'juan@example.com' }, 'Test');
    logger.error('failure');
    logger.warn('warning');
    logger.debug('debug');
    logger.verbose('verbose');
    spy.mockRestore();
    expect(writes).toHaveLength(5);
    expect(writes[0]).toContain('"level":"info"');
    expect(writes[0]).toContain('[REDACTED]');
    expect(JSON.parse(writes[1] ?? '{}')).toMatchObject({ level: 'error' });
  });
});
