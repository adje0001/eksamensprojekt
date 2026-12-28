import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/setup.js';

// Integration test: the admin-only moderation routes (DELETE /admin/...) against the dev database.
// "Signup with role admin is rejected" is in signup.integration.spec.ts.
const EMAIL_PREFIX = 'admin-test-';
const PASSWORD = 'Secret123!';
let counter = 0;

type TestUser = { id: number; email: string; token: string };

describe('Admin moderation (integration)', () => {
  let app: INestApplication;
  let db: DataSource;

  const http = () => request(app.getHttpServer());

  const login = async (email: string) =>
    (await http().post('/auth/login').send({ email, password: PASSWORD })).body
      .accessToken as string;

  const createUser = async (firstName: string): Promise<TestUser> => {
    const email = `${EMAIL_PREFIX}${Date.now()}-${counter++}@example.com`;
    const signup = await http()
      .post('/auth/signup')
      .send({ firstName, lastName: 'Test', email, password: PASSWORD, confirmPassword: PASSWORD });
    return { id: signup.body.id, email, token: await login(email) };
  };

  // Same statement as the documented way to create an admin (README, "Users and roles")
  const makeAdmin = async (user: TestUser): Promise<TestUser> => {
    await db.query("UPDATE users SET role = 'admin' WHERE email = $1", [user.email]);
    // The role is in the token, so the user must log in again to get an admin token
    return { ...user, token: await login(user.email) };
  };

  const createConversation = async (creator: TestUser, other: TestUser) => {
    const res = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({ isGroup: false, participantIds: [other.id] });
    expect(res.status).toBe(201);
    return res.body.id as number;
  };

  const sendMessage = async (conversationId: number, sender: TestUser) => {
    const res = await http()
      .post(`/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${sender.token}`)
      .send({ body: 'Something to moderate' });
    expect(res.status).toBe(201);
    return res.body.id as string;
  };

  const exists = async (table: 'messages' | 'conversations', id: number | string) =>
    // The table name is one of two fixed strings, never user input
    (await db.query(`SELECT 1 FROM ${table} WHERE id = $1`, [id])).length === 1;

  let admin: TestUser;
  let anna: TestUser;
  let bo: TestUser;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);

    admin = await makeAdmin(await createUser('Admin'));
    anna = await createUser('Anna');
    bo = await createUser('Bo');
  });

  afterAll(async () => {
    await db.query(
      'DELETE FROM conversations WHERE created_by IN (SELECT id FROM users WHERE email LIKE $1)',
      [`${EMAIL_PREFIX}%`],
    );
    await db.query('DELETE FROM users WHERE email LIKE $1', [`${EMAIL_PREFIX}%`]);
    await app.close();
  });

  it('shows the role on the own profile', async () => {
    const me = await http().get('/users/me').set('Authorization', `Bearer ${admin.token}`);

    expect(me.body.role).toBe('admin');
  });

  it("lets an admin delete someone else's message in a conversation they are not in", async () => {
    const conversationId = await createConversation(anna, bo);
    const messageId = await sendMessage(conversationId, anna);

    const res = await http()
      .delete(`/admin/messages/${messageId}`)
      .set('Authorization', `Bearer ${admin.token}`);

    expect(res.status).toBe(204);
    expect(await exists('messages', messageId)).toBe(false);
  });

  it('lets an admin delete any conversation', async () => {
    const conversationId = await createConversation(anna, bo);

    const res = await http()
      .delete(`/admin/conversations/${conversationId}`)
      .set('Authorization', `Bearer ${admin.token}`);

    expect(res.status).toBe(204);
    expect(await exists('conversations', conversationId)).toBe(false);
  });

  it('answers 404 to an admin when the message or conversation does not exist', async () => {
    const auth = `Bearer ${admin.token}`;

    expect(
      (await http().delete('/admin/messages/999999999').set('Authorization', auth)).status,
    ).toBe(404);
    expect(
      (await http().delete('/admin/conversations/999999999').set('Authorization', auth)).status,
    ).toBe(404);
  });

  it('gives a normal user 403 and changes nothing, also in their own conversation', async () => {
    const conversationId = await createConversation(anna, bo);
    const messageId = await sendMessage(conversationId, bo);
    const auth = `Bearer ${anna.token}`;

    const message = await http().delete(`/admin/messages/${messageId}`).set('Authorization', auth);
    const conversation = await http()
      .delete(`/admin/conversations/${conversationId}`)
      .set('Authorization', auth);

    expect(message.status).toBe(403);
    expect(conversation.status).toBe(403);
    expect(await exists('messages', messageId)).toBe(true);
    expect(await exists('conversations', conversationId)).toBe(true);
  });

  it('answers 401 without a token', async () => {
    const conversationId = await createConversation(anna, bo);
    const messageId = await sendMessage(conversationId, anna);

    expect((await http().delete(`/admin/messages/${messageId}`)).status).toBe(401);
    expect((await http().delete(`/admin/conversations/${conversationId}`)).status).toBe(401);
  });
});
