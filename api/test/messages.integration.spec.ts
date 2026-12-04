import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/setup.js';

const EMAIL_PREFIX = 'message-test-';
const PASSWORD = 'Secret123!';

let counter = 0;

const uniqueEmail = () => `${EMAIL_PREFIX}${Date.now()}-${counter++}@example.com`;

describe('Messages endpoints (integration)', () => {
  let app: INestApplication;
  let db: DataSource;

  const http = () => request(app.getHttpServer());

  const createUser = async (firstName: string) => {
    const email = uniqueEmail();

    const signup = await http().post('/auth/signup').send({
      firstName,
      lastName: 'Test',
      email,
      password: PASSWORD,
      confirmPassword: PASSWORD,
    });

    const login = await http().post('/auth/login').send({
      email,
      password: PASSWORD,
    });

    expect(signup.status).toBe(201);
    expect(login.status).toBe(200);

    return {
      id: signup.body.id as number,
      token: login.body.accessToken as string,
    };
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    db = app.get(DataSource);
  });

  afterAll(async () => {
    await db.query(
      `
        DELETE FROM conversations
        WHERE created_by IN (
          SELECT id
          FROM users
          WHERE email LIKE $1
        )
      `,
      [`${EMAIL_PREFIX}%`],
    );

    await db.query('DELETE FROM users WHERE email LIKE $1', [`${EMAIL_PREFIX}%`]);

    await app.close();
  });

  it('allows a participant to send a message', async () => {
    const creator = await createUser('Creator');
    const participant = await createUser('Participant');

    const conversation = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({
        isGroup: false,
        participantIds: [participant.id],
      });

    expect(conversation.status).toBe(201);

    const response = await http()
      .post(`/conversations/${conversation.body.id}/messages`)
      .set('Authorization', `Bearer ${participant.token}`)
      .send({
        body: '  Hej fra integrationstesten  ',
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      conversationId: conversation.body.id,
      senderId: participant.id,
      body: 'Hej fra integrationstesten',
    });

    expect(typeof response.body.id).toBe('string');

    const messages = await db.query(
      `
        SELECT id, conversation_id, sender_id, body
        FROM messages
        WHERE id = $1
      `,
      [response.body.id],
    );

    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      id: response.body.id,
      conversation_id: conversation.body.id,
      sender_id: participant.id,
      body: 'Hej fra integrationstesten',
    });
  });

  it('hides the conversation from users who are not participants', async () => {
    const creator = await createUser('Creator');
    const participant = await createUser('Participant');
    const outsider = await createUser('Outsider');

    const conversation = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({
        isGroup: false,
        participantIds: [participant.id],
      });

    expect(conversation.status).toBe(201);

    const response = await http()
      .post(`/conversations/${conversation.body.id}/messages`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({
        body: 'Jeg deltager ikke i denne conversation',
      });

    expect(response.status).toBe(404);
    expect(response.body.message).toBe('Conversation not found');

    const messages = await db.query(
      `
      SELECT id
      FROM messages
      WHERE conversation_id = $1
    `,
      [conversation.body.id],
    );

    expect(messages).toEqual([]);
  });

  it('returns conversation messages in chronological order', async () => {
    const creator = await createUser('Creator');
    const participant = await createUser('Participant');

    const conversation = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({
        isGroup: false,
        participantIds: [participant.id],
      });

    expect(conversation.status).toBe(201);

    const firstMessage = await http()
      .post(`/conversations/${conversation.body.id}/messages`)
      .set('Authorization', `Bearer ${creator.token}`)
      .send({
        body: 'Første besked',
      });

    const secondMessage = await http()
      .post(`/conversations/${conversation.body.id}/messages`)
      .set('Authorization', `Bearer ${participant.token}`)
      .send({
        body: 'Anden besked',
      });

    expect(firstMessage.status).toBe(201);
    expect(secondMessage.status).toBe(201);

    const response = await http()
      .get(`/conversations/${conversation.body.id}/messages`)
      .set('Authorization', `Bearer ${participant.token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      expect.objectContaining({
        id: firstMessage.body.id,
        senderId: creator.id,
        body: 'Første besked',
      }),
      expect.objectContaining({
        id: secondMessage.body.id,
        senderId: participant.id,
        body: 'Anden besked',
      }),
    ]);
  });

  it('returns only the 50 newest messages, oldest first', async () => {
    const creator = await createUser('Creator');
    const participant = await createUser('Participant');

    const conversation = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({
        isGroup: false,
        participantIds: [participant.id],
      });

    expect(conversation.status).toBe(201);

    // 51 messages, one minute apart, so "Besked 1" is the oldest and must be left out
    await db.query(
      `
        INSERT INTO messages (conversation_id, sender_id, body, created_at)
        SELECT $1, $2, 'Besked ' || n, now() - (51 - n) * interval '1 minute'
        FROM generate_series(1, 51) AS n
      `,
      [conversation.body.id, creator.id],
    );

    const response = await http()
      .get(`/conversations/${conversation.body.id}/messages`)
      .set('Authorization', `Bearer ${participant.token}`);

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(50);
    expect(response.body[0].body).toBe('Besked 2');
    expect(response.body[49].body).toBe('Besked 51');
  });

  it('allows only the sender to update a message', async () => {
    const creator = await createUser('Creator');
    const participant = await createUser('Participant');

    const conversation = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({
        isGroup: false,
        participantIds: [participant.id],
      });

    expect(conversation.status).toBe(201);

    const message = await http()
      .post(`/conversations/${conversation.body.id}/messages`)
      .set('Authorization', `Bearer ${creator.token}`)
      .send({
        body: 'Oprindelig besked',
      });

    expect(message.status).toBe(201);

    const forbiddenUpdate = await http()
      .patch(`/conversations/${conversation.body.id}/messages/${message.body.id}`)
      .set('Authorization', `Bearer ${participant.token}`)
      .send({
        body: 'Jeg prøver at ændre en andens besked',
      });

    expect(forbiddenUpdate.status).toBe(404);
    expect(forbiddenUpdate.body.message).toBe('Message not found');

    const senderUpdate = await http()
      .patch(`/conversations/${conversation.body.id}/messages/${message.body.id}`)
      .set('Authorization', `Bearer ${creator.token}`)
      .send({
        body: '  Rettet besked  ',
      });

    expect(senderUpdate.status).toBe(200);
    expect(senderUpdate.body).toMatchObject({
      id: message.body.id,
      conversationId: conversation.body.id,
      senderId: creator.id,
      body: 'Rettet besked',
    });

    const messages = await db.query(
      `
      SELECT body
      FROM messages
      WHERE id = $1
    `,
      [message.body.id],
    );

    expect(messages).toEqual([
      {
        body: 'Rettet besked',
      },
    ]);
  });

  it('allows only the sender to delete a message', async () => {
    const creator = await createUser('Creator');
    const participant = await createUser('Participant');

    const conversation = await http()
      .post('/conversations')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({
        isGroup: false,
        participantIds: [participant.id],
      });

    expect(conversation.status).toBe(201);

    const message = await http()
      .post(`/conversations/${conversation.body.id}/messages`)
      .set('Authorization', `Bearer ${creator.token}`)
      .send({
        body: 'Denne besked skal slettes',
      });

    expect(message.status).toBe(201);

    const forbiddenDelete = await http()
      .delete(`/conversations/${conversation.body.id}/messages/${message.body.id}`)
      .set('Authorization', `Bearer ${participant.token}`);

    expect(forbiddenDelete.status).toBe(404);
    expect(forbiddenDelete.body.message).toBe('Message not found');

    const existingMessages = await db.query(
      `
      SELECT id
      FROM messages
      WHERE id = $1
    `,
      [message.body.id],
    );

    expect(existingMessages).toHaveLength(1);

    const senderDelete = await http()
      .delete(`/conversations/${conversation.body.id}/messages/${message.body.id}`)
      .set('Authorization', `Bearer ${creator.token}`);

    expect(senderDelete.status).toBe(204);
    expect(senderDelete.body).toEqual({});

    const deletedMessages = await db.query(
      `
      SELECT id
      FROM messages
      WHERE id = $1
    `,
      [message.body.id],
    );

    expect(deletedMessages).toEqual([]);
  });

  it('rejects an invalid message id before querying the database', async () => {
    const user = await createUser('User');

    const response = await http()
      .patch('/conversations/1/messages/not-a-number')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        body: 'Rettet besked',
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Validation failed (positive bigint string is expected)');
  });
});
