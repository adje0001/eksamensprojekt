import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/setup.js';

// Integration test: POST /conversations/:id/participants (invite people to a group, US-15)
// against the dev database.
const EMAIL_PREFIX = 'participants-test-';
const PASSWORD = 'Secret123!';
let counter = 0;

type TestUser = { id: number; token: string };

describe('POST /conversations/:id/participants (integration)', () => {
  let app: INestApplication;
  let db: DataSource;

  const http = () => request(app.getHttpServer());

  const createUser = async (firstName: string): Promise<TestUser> => {
    const email = `${EMAIL_PREFIX}${Date.now()}-${counter++}@example.com`;
    const signup = await http()
      .post('/auth/signup')
      .send({ firstName, lastName: 'Test', email, password: PASSWORD, confirmPassword: PASSWORD });
    const login = await http().post('/auth/login').send({ email, password: PASSWORD });
    return { id: signup.body.id, token: login.body.accessToken };
  };

  const createConversation = async (creator: TestUser, others: TestUser[], isGroup: boolean) => {
    const res = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({
        isGroup,
        participantIds: others.map((user) => user.id),
        ...(isGroup && { title: 'Study group' }),
      });
    expect(res.status).toBe(201);
    return res.body.id as number;
  };

  const addParticipants = (conversationId: number, as: TestUser, userIds: number[]) =>
    http()
      .post(`/conversations/${conversationId}/participants`)
      .set('Authorization', `Bearer ${as.token}`)
      .send({ userIds });

  const participantIds = async (conversationId: number) => {
    const rows: { user_id: number }[] = await db.query(
      'SELECT user_id FROM conversation_participants WHERE conversation_id = $1 ORDER BY user_id',
      [conversationId],
    );
    return rows.map((row) => row.user_id);
  };

  const listFor = async (user: TestUser) =>
    (await http().get('/conversations').set('Authorization', `Bearer ${user.token}`)).body as {
      id: number;
    }[];

  let anna: TestUser;
  let bo: TestUser;
  let carl: TestUser;
  let dina: TestUser;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);

    anna = await createUser('Anna');
    bo = await createUser('Bo');
    carl = await createUser('Carl');
    dina = await createUser('Dina');
  });

  afterAll(async () => {
    await db.query(
      'DELETE FROM conversations WHERE created_by IN (SELECT id FROM users WHERE email LIKE $1)',
      [`${EMAIL_PREFIX}%`],
    );
    await db.query('DELETE FROM users WHERE email LIKE $1', [`${EMAIL_PREFIX}%`]);
    await app.close();
  });

  it('lets any participant of a group add a user, who then sees the group in their list', async () => {
    const id = await createConversation(anna, [bo, carl], true);

    // Bo is a participant, not the creator
    const res = await addParticipants(id, bo, [dina.id]);

    expect(res.status).toBe(201);
    expect(res.body.participants.map((p: { id: number }) => p.id)).toContain(dina.id);
    expect(res.body.participants[0]).not.toHaveProperty('email');
    expect((await listFor(dina)).map((conversation) => conversation.id)).toContain(id);
  });

  it('answers 409 and changes nothing when a user is already in the group', async () => {
    const id = await createConversation(anna, [bo, carl], true);
    const before = await participantIds(id);

    // Dina is new, Carl is already in: the whole list is refused
    const res = await addParticipants(id, anna, [dina.id, carl.id]);

    expect(res.status).toBe(409);
    expect(await participantIds(id)).toEqual(before);
  });

  it('answers 404 for a group the user is not in (denied access)', async () => {
    const id = await createConversation(anna, [bo, carl], true);

    const res = await addParticipants(id, dina, [dina.id]);

    expect(res.status).toBe(404);
    expect(await participantIds(id)).not.toContain(dina.id);
  });

  it('answers 400 for a 1:1 conversation', async () => {
    const id = await createConversation(anna, [bo], false);

    const res = await addParticipants(id, anna, [carl.id]);

    expect(res.status).toBe(400);
    expect(await participantIds(id)).toEqual([anna.id, bo.id].sort((a, b) => a - b));
  });

  it('adds nobody when one of the user ids does not exist', async () => {
    const id = await createConversation(anna, [bo, carl], true);
    const before = await participantIds(id);

    const res = await addParticipants(id, anna, [dina.id, 2_000_000_000]);

    expect(res.status).toBe(400);
    expect(await participantIds(id)).toEqual(before);
  });

  it('validates the body', async () => {
    const id = await createConversation(anna, [bo, carl], true);

    expect((await addParticipants(id, anna, [])).status).toBe(400);
    expect((await addParticipants(id, anna, [dina.id, dina.id])).status).toBe(400);
  });

  it('needs login', async () => {
    const id = await createConversation(anna, [bo, carl], true);

    const res = await http()
      .post(`/conversations/${id}/participants`)
      .send({ userIds: [dina.id] });

    expect(res.status).toBe(401);
  });
});
