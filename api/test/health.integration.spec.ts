import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HealthModule } from '../src/health/health.module.js';
import { configureApp } from '../src/setup.js';

// Integration test: a real Nest app over HTTP with Supertest.
// It imports HealthModule only, so it needs no database.
describe('GET /health (integration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [HealthModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    // A test-only route that shows which client address the API sees
    app
      .getHttpAdapter()
      .get('/test/ip', (req: { ip: string }, res: { json: (body: unknown) => void }) =>
        res.json({ ip: req.ip }),
      );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 200 and status ok', async () => {
    const res = await request(app.getHttpServer()).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('does not reveal the server technology', async () => {
    const res = await request(app.getHttpServer()).get('/health');

    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('uses the client address from the reverse proxy (trust proxy)', async () => {
    // Caddy adds the client's address to X-Forwarded-For
    const res = await request(app.getHttpServer())
      .get('/test/ip')
      .set('X-Forwarded-For', '203.0.113.7');

    expect(res.body).toEqual({ ip: '203.0.113.7' });
  });

  it('trusts only one proxy, so a client cannot fake an earlier address', async () => {
    // Only the last address (added by the one trusted proxy) counts, so an earlier one cannot fake the IP
    const res = await request(app.getHttpServer())
      .get('/test/ip')
      .set('X-Forwarded-For', '198.51.100.1, 203.0.113.7');

    expect(res.body).toEqual({ ip: '203.0.113.7' });
  });

  it('returns 404 with a JSON error for unknown routes', async () => {
    const res = await request(app.getHttpServer()).get('/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ statusCode: 404, error: 'Not Found' });
  });
});
