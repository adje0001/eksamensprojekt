import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from './jwt-auth.guard.js';
import { ROLES_KEY } from './roles.decorator.js';

// Role-based access: compares the role in the verified token with @Roles(...).
// JwtAuthGuard runs first, so a missing or bad token is a 401 before this guard is asked.
// Returning false makes Nest answer 403 Forbidden: we know who you are, but you may not do this.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<string[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles) return true;

    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    // user is undefined if JwtAuthGuard did not run first: deny (403) rather than crash (500)
    return user !== undefined && roles.includes(user.role);
  }
}
