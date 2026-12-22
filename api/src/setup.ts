// HTTP settings shared by main.ts and the integration tests, so tests run the app
// with the same configuration as production.
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';

export function configureApp(app: INestApplication): void {
  // Do not reveal that the server runs Express
  (app as NestExpressApplication).disable('x-powered-by');

  // In production the API sits behind one reverse proxy (Caddy, see Caddyfile). Trust exactly
  // that one hop, so req.ip is the client's address from X-Forwarded-For, not Caddy's.
  // Safe because only Caddy and web can reach the API. Web's server calls the API directly, so on
  // login and signup it sends the browser's address on in X-Forwarded-For (web/app/actions.ts).
  (app as NestExpressApplication).set('trust proxy', 1);

  // Validate every request body against its DTO. whitelist strips unknown fields and
  // forbidNonWhitelisted turns them into a 400, so a client cannot send e.g. "role": "admin".
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));

  // Lets Docker stop the container cleanly (closes DB connections on SIGTERM)
  app.enableShutdownHooks();
}
