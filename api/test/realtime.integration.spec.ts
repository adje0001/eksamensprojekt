import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/setup.js';

const EMAIL_PREFIX = 'realtime-test-';
const PASSWORD = 'Secret123!';

let counter = 0;

describe('Realtime events (integration)', () => {
  let app: INestApplication;
  let db: DataSource;
  let url: string;
  const sockets: Socket[] = [];

  const http = () => request(app.getHttpServer());

  const createUser = async (firstName: string) => {
    const email = `${EMAIL_PREFIX}${Date.now()}-${counter++}@example.com`;
    const signup = await http()
      .post('/auth/signup')
      .send({ firstName, lastName: 'Test', email, password: PASSWORD, confirmPassword: PASSWORD });
    const login = await http().post('/auth/login').send({ email, password: PASSWORD });
    expect(signup.status).toBe(201);
    return { id: signup.body.id as number, token: login.body.accessToken as string };
  };

  // Resolves when the socket is connected, or when the server refuses it
  const connect = (token?: string) =>
    new Promise<Socket>((resolve) => {
      const socket = io(url, { auth: { token }, transports: ['websocket'], reconnection: false });
      sockets.push(socket);
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', () => resolve(socket));
    });

  // Like the web app in a browser: no auth.token, the JWT comes in the Cookie header
  // (the browser sends the httpOnly "token" cookie with the handshake)
  const connectWithCookie = (cookie: string, origin = 'http://localhost:3001') =>
    new Promise<Socket>((resolve) => {
      const socket = io(url, {
        extraHeaders: { Cookie: cookie, Origin: origin },
        transports: ['websocket'],
        reconnection: false,
      });
      sockets.push(socket);
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', () => resolve(socket));
    });

  // Collects every event a socket receives, so a test can check what did (not) arrive
  const record = (socket: Socket) => {
    const events: { event: string; data: { id: number | string } }[] = [];
    socket.onAny((event, data) => events.push({ event, data }));
    return events;
  };

  const waitFor = (events: { event: string }[], event: string) =>
    new Promise<void>((resolve, reject) => {
      const started = Date.now();
      const check = () => {
        if (events.some((e) => e.event === event)) return resolve();
        if (Date.now() - started > 3000) return reject(new Error(`No ${event} event`));
        setTimeout(check, 20);
      };
      check();
    });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    // A real port, because socket.io needs a running server
    await app.listen(0);
    url = await app.getUrl();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    sockets.forEach((socket) => socket.disconnect());
    await db.query(
      'DELETE FROM conversations WHERE created_by IN (SELECT id FROM users WHERE email LIKE $1)',
      [`${EMAIL_PREFIX}%`],
    );
    await db.query('DELETE FROM users WHERE email LIKE $1', [`${EMAIL_PREFIX}%`]);
    await app.close();
  });

  it('refuses a connection without a valid token', async () => {
    const noToken = await connect();
    const badToken = await connect('not-a-real-token');

    expect(noToken.connected).toBe(false);
    expect(badToken.connected).toBe(false);
  });

  it('accepts the token from the cookie, as the web app sends it, and delivers events', async () => {
    const anna = await createUser('Anna');
    const bo = await createUser('Bo');

    const boSocket = await connectWithCookie(`theme=dark; token=${bo.token}`);
    expect(boSocket.connected).toBe(true);
    const boEvents = record(boSocket);

    const conversation = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${anna.token}`)
      .send({ isGroup: false, participantIds: [bo.id] });
    await http()
      .post(`/conversations/${conversation.body.id}/messages`)
      .set('Authorization', `Bearer ${anna.token}`)
      .send({ body: 'Hej via cookie' });

    await waitFor(boEvents, 'message.created');
  });

  it('refuses a cookie without a valid token', async () => {
    const bo = await createUser('Bo');

    const badToken = await connectWithCookie('token=not-a-real-token');
    const otherCookie = await connectWithCookie(`session=${bo.token}`);

    expect(badToken.connected).toBe(false);
    expect(otherCookie.connected).toBe(false);
  });

  it('refuses a valid cookie from a page that is not the web app (another port on the same site)', async () => {
    const bo = await createUser('Bo');

    const otherPage = await connectWithCookie(`token=${bo.token}`, 'http://localhost:8080');
    const noOrigin = await connectWithCookie(`token=${bo.token}`, '');

    expect(otherPage.connected).toBe(false);
    expect(noOrigin.connected).toBe(false);
  });

  it('sends conversation and message events to participants only', async () => {
    const anna = await createUser('Anna');
    const bo = await createUser('Bo');
    const outsider = await createUser('Outsider');

    const boSocket = await connect(bo.token);
    const outsiderSocket = await connect(outsider.token);
    expect(boSocket.connected).toBe(true);
    const boEvents = record(boSocket);
    const outsiderEvents = record(outsiderSocket);

    const conversation = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${anna.token}`)
      .send({ isGroup: false, participantIds: [bo.id] });
    expect(conversation.status).toBe(201);
    await waitFor(boEvents, 'conversation.created');

    const message = await http()
      .post(`/conversations/${conversation.body.id}/messages`)
      .set('Authorization', `Bearer ${anna.token}`)
      .send({ body: 'Hej Bo' });
    expect(message.status).toBe(201);
    await waitFor(boEvents, 'message.created');

    const edited = await http()
      .patch(`/conversations/${conversation.body.id}/messages/${message.body.id}`)
      .set('Authorization', `Bearer ${anna.token}`)
      .send({ body: 'Hej igen' });
    expect(edited.status).toBe(200);
    await waitFor(boEvents, 'message.updated');

    const deleted = await http()
      .delete(`/conversations/${conversation.body.id}/messages/${message.body.id}`)
      .set('Authorization', `Bearer ${anna.token}`);
    expect(deleted.status).toBe(204);
    await waitFor(boEvents, 'message.deleted');

    expect(boEvents.find((e) => e.event === 'message.created')?.data).toMatchObject({
      id: message.body.id,
      body: 'Hej Bo',
    });
    expect(outsiderEvents).toEqual([]);
  });

  it('tells participants when a group is renamed or a conversation is deleted', async () => {
    const anna = await createUser('Anna');
    const bo = await createUser('Bo');
    const carl = await createUser('Carl');

    const conversation = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${anna.token}`)
      .send({ isGroup: true, title: 'Realtime test', participantIds: [bo.id, carl.id] });
    expect(conversation.status).toBe(201);

    const boEvents = record(await connect(bo.token));

    await http()
      .patch(`/conversations/${conversation.body.id}`)
      .set('Authorization', `Bearer ${anna.token}`)
      .send({ title: 'Renamed' })
      .expect(200);
    await waitFor(boEvents, 'conversation.updated');

    await http()
      .delete(`/conversations/${conversation.body.id}`)
      .set('Authorization', `Bearer ${anna.token}`)
      .expect(204);
    await waitFor(boEvents, 'conversation.deleted');

    expect(boEvents.find((e) => e.event === 'conversation.deleted')?.data).toEqual({
      id: conversation.body.id,
    });
  });

  it('sends the group to a user who is added, and the new names to the others', async () => {
    const anna = await createUser('Anna');
    const bo = await createUser('Bo');
    const carl = await createUser('Carl');
    const dina = await createUser('Dina');

    const conversation = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${anna.token}`)
      .send({ isGroup: true, title: 'Invite test', participantIds: [bo.id, carl.id] });
    const outsider = await createUser('Outsider');
    const dinaEvents = record(await connect(dina.token));
    const boEvents = record(await connect(bo.token));
    const outsiderEvents = record(await connect(outsider.token));

    await http()
      .post(`/conversations/${conversation.body.id}/participants`)
      .set('Authorization', `Bearer ${anna.token}`)
      .send({ userIds: [dina.id] })
      .expect(201);

    await waitFor(dinaEvents, 'conversation.created');
    await waitFor(boEvents, 'conversation.updated');
    expect(dinaEvents.find((e) => e.event === 'conversation.created')?.data).toMatchObject({
      id: conversation.body.id,
    });
    // Dina gets the group once, as new; someone outside the group gets nothing
    expect(dinaEvents.map((e) => e.event)).toEqual(['conversation.created']);
    expect(outsiderEvents).toEqual([]);
  });
});
