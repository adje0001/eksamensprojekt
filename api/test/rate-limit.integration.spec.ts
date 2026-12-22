import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/setup.js';

// Integration test: rate limiting on POST /auth/login and POST /auth/signup, against the dev database.
// Each test is a different client: X-Forwarded-For sets the client IP, as Caddy does in production
// (the API trusts one proxy hop, see setup.ts).
const LIMIT = 3;
const EMAIL = `rate-limit-test-${Date.now()}@example.com`;
const PASSWORD = 'Secret123!';

describe('Rate limiting on login and signup (integration)', () => {
  let app: INestApplication;

  const login = (ip: string, password = PASSWORD) =>
    request(app.getHttpServer())
      .post('/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ email: EMAIL, password });

  const signup = (ip: string, email: string) =>
    request(app.getHttpServer()).post('/auth/signup').set('X-Forwarded-For', ip).send({
      firstName: 'Rate',
      lastName: 'Limit',
      email,
      password: PASSWORD,
      confirmPassword: PASSWORD,
    });

  beforeAll(async () => {
    // A low limit for this file only. setup-env.ts raises it for every other test file.
    process.env.AUTH_RATE_LIMIT = String(LIMIT);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    await signup('203.0.113.1', EMAIL).expect(201);
  });

  afterAll(async () => {
    await app.get(DataSource).query('DELETE FROM users WHERE email LIKE $1', ['rate-limit-test-%']);
    await app.close();
  });

  it('lets a client under the limit log in as before', async () => {
    for (let i = 0; i < LIMIT; i++) {
      const res = await login('203.0.113.10');
      expect(res.status).toBe(200);
      expect(res.body.accessToken).toEqual(expect.any(String));
    }
  });

  it('answers 429 with a clear message when a client goes over the limit', async () => {
    // Wrong passwords count too: that is what a password-guessing script sends
    for (let i = 0; i < LIMIT; i++) await login('203.0.113.20', 'wrong-password').expect(401);

    const res = await login('203.0.113.20');

    expect(res.status).toBe(429);
    expect(res.body.message).toBe('Too many attempts. Please wait a minute and try again.');
  });

  it('counts /AUTH/Login and /auth/login/ on the same counter (Express matches them too)', async () => {
    for (let i = 0; i < LIMIT; i++) await login('203.0.113.25', 'wrong-password').expect(401);

    for (const path of ['/AUTH/Login', '/auth/login/']) {
      const res = await request(app.getHttpServer())
        .post(path)
        .set('X-Forwarded-For', '203.0.113.25')
        .send({ email: EMAIL, password: PASSWORD });
      expect(res.status).toBe(429);
    }
  });

  it('limits signup the same way', async () => {
    for (let i = 0; i < LIMIT; i++) {
      await signup('203.0.113.30', `rate-limit-test-${Date.now()}-${i}@example.com`).expect(201);
    }

    const res = await signup('203.0.113.30', `rate-limit-test-${Date.now()}-x@example.com`);

    expect(res.status).toBe(429);
  });

  it('does not affect another client when one is limited', async () => {
    for (let i = 0; i < LIMIT; i++) await login('203.0.113.40', 'wrong-password');
    await login('203.0.113.40').expect(429);

    await login('203.0.113.41').expect(200);
  });

  it('does not limit other routes for a client that is limited on login', async () => {
    let token = '';
    for (let i = 0; i < LIMIT; i++) token = (await login('203.0.113.50')).body.accessToken;
    await login('203.0.113.50').expect(429);

    await request(app.getHttpServer())
      .get('/health')
      .set('X-Forwarded-For', '203.0.113.50')
      .expect(200);
    await request(app.getHttpServer())
      .get('/users/me')
      .set('X-Forwarded-For', '203.0.113.50')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });
});
