import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import { RolesGuard } from './roles.guard.js';

// A request from a user with <role> to a route that requires <required> (undefined: no @Roles)
const context = (role: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ user: { sub: 1, role } }) }),
    getHandler: () => undefined,
    getClass: () => undefined,
  }) as unknown as ExecutionContext;

const guardFor = (required: string[] | undefined) =>
  new RolesGuard({ getAllAndOverride: () => required } as unknown as Reflector);

describe('RolesGuard', () => {
  it('lets a user with the required role through', () => {
    expect(guardFor(['admin']).canActivate(context('admin'))).toBe(true);
  });

  it('stops a user without the required role (Nest answers 403)', () => {
    expect(guardFor(['admin']).canActivate(context('user'))).toBe(false);
  });

  it('lets everyone through on a route without @Roles', () => {
    expect(guardFor(undefined).canActivate(context('user'))).toBe(true);
  });

  it('denies instead of crashing when JwtAuthGuard did not run first', () => {
    const noUser = {
      switchToHttp: () => ({ getRequest: () => ({}) }),
      getHandler: () => undefined,
      getClass: () => undefined,
    } as unknown as ExecutionContext;

    expect(guardFor(['admin']).canActivate(noUser)).toBe(false);
  });
});
