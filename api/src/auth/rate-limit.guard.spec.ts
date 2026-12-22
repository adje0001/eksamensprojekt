import { jest } from '@jest/globals';
import type { ExecutionContext } from '@nestjs/common';
import { RateLimitGuard, authRateLimit } from './rate-limit.guard.js';

// A request to the <handler> route (login or signup) from <ip>, as the guard sees it
const request = (handler: string, ip: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ ip }) }),
    getHandler: () => ({ name: handler }),
  }) as unknown as ExecutionContext;

describe('RateLimitGuard', () => {
  const original = process.env.AUTH_RATE_LIMIT;

  beforeEach(() => {
    process.env.AUTH_RATE_LIMIT = '2';
    jest.useFakeTimers();
  });

  afterEach(() => {
    if (original === undefined) delete process.env.AUTH_RATE_LIMIT;
    else process.env.AUTH_RATE_LIMIT = original;
    jest.useRealTimers();
  });

  it('allows the limit, then answers 429', () => {
    const guard = new RateLimitGuard();
    expect(guard.canActivate(request('login', '1.1.1.1'))).toBe(true);
    expect(guard.canActivate(request('login', '1.1.1.1'))).toBe(true);

    expect(() => guard.canActivate(request('login', '1.1.1.1'))).toThrow(
      expect.objectContaining({ status: 429 }),
    );
  });

  it('counts each route and each IP on its own', () => {
    const guard = new RateLimitGuard();
    guard.canActivate(request('login', '1.1.1.1'));
    guard.canActivate(request('login', '1.1.1.1'));

    expect(guard.canActivate(request('signup', '1.1.1.1'))).toBe(true);
    expect(guard.canActivate(request('login', '2.2.2.2'))).toBe(true);
  });

  it('allows the client again after a minute', () => {
    const guard = new RateLimitGuard();
    guard.canActivate(request('login', '1.1.1.1'));
    guard.canActivate(request('login', '1.1.1.1'));

    jest.advanceTimersByTime(60_000);

    expect(guard.canActivate(request('login', '1.1.1.1'))).toBe(true);
  });

  it.each(['0', '-1', '2.5', 'ten'])('refuses AUTH_RATE_LIMIT=%s', (value) => {
    process.env.AUTH_RATE_LIMIT = value;
    expect(() => authRateLimit()).toThrow('AUTH_RATE_LIMIT');
  });

  it('defaults to 10 attempts a minute', () => {
    delete process.env.AUTH_RATE_LIMIT;
    expect(authRateLimit()).toBe(10);
  });
});
