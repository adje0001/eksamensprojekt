import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

const WINDOW_MS = 60_000;

// AUTH_RATE_LIMIT attempts a minute, 10 by default: plenty for a person who mistypes, but a
// password-guessing script gets 10 tries a minute instead of thousands. The tests raise it.
// Refuses to start on a typo, instead of silently not limiting.
export function authRateLimit(): number {
  const limit = Number(process.env.AUTH_RATE_LIMIT ?? 10);
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error('AUTH_RATE_LIMIT must be a whole number of at least 1');
  }
  return limit;
}

// Rate limit for login and signup (used on AuthController only), per route and client IP.
// req.ip is the client behind Caddy because the API trusts one proxy hop (setup.ts).
// We wrote this instead of @nestjs/throttler: that package is CommonJS and Jest cannot load it
// next to the ESM-only Nest 12. The counts live in memory: fine for one API container,
// and they reset when the API restarts.
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly limit = authRateLimit();
  private readonly attempts = new Map<string, { count: number; resetAt: number }>();
  private nextCleanup = 0;

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    // The handler (login or signup), not req.path: Express ignores case and a trailing slash,
    // so /AUTH/Login/ reaches login too and must count on the same counter.
    const key = `${context.getHandler().name} ${req.ip}`;
    const now = Date.now();
    const entry = this.attempts.get(key);

    if (!entry || entry.resetAt <= now) {
      this.removeExpired(now);
      this.attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
      return true;
    }
    if (entry.count >= this.limit) {
      throw new HttpException(
        'Too many attempts. Please wait a minute and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    entry.count++;
    return true;
  }

  // Keeps the map small: only clients seen in the last minute stay. At most once a minute,
  // so many new clients at once do not make every request loop over the whole map.
  private removeExpired(now: number): void {
    if (now < this.nextCleanup) return;
    this.nextCleanup = now + WINDOW_MS;
    for (const [key, entry] of this.attempts) {
      if (entry.resetAt <= now) this.attempts.delete(key);
    }
  }
}
