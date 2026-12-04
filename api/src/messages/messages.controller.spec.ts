import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtAuthGuard, type JwtPayload } from '../auth/jwt-auth.guard.js';
import { Message } from './entities/message.entity.js';
import { MessagesController } from './messages.controller.js';
import { MessagesService } from './messages.service.js';

describe('MessagesController', () => {
  let controller: MessagesController;

  const create = jest.fn();
  const findAllForConversation = jest.fn();
  const update = jest.fn();
  const remove = jest.fn();

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [MessagesController],
      providers: [
        {
          provide: MessagesService,
          useValue: { create, findAllForConversation, update, remove },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<MessagesController>(MessagesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('creates a message using the authenticated user id', async () => {
    const user = {
      sub: 7,
    } as JwtPayload;

    const dto = {
      body: 'Hej allesammen',
    };

    const savedMessage = {
      id: '42',
      conversationId: 3,
      senderId: 7,
      body: 'Hej allesammen',
      createdAt: new Date('2026-12-03T12:00:00Z'),
    } as Message;

    create.mockImplementation(async () => savedMessage);

    const result = await controller.create(3, user, dto);

    expect(create).toHaveBeenCalledWith(3, 7, dto);
    expect(result).toEqual(savedMessage);
  });

  it('returns messages using the authenticated user id', async () => {
    const user = {
      sub: 7,
    } as JwtPayload;

    const messages = [
      {
        id: '41',
        conversationId: 3,
        senderId: 7,
        body: 'Første besked',
        createdAt: new Date('2026-12-03T12:00:00Z'),
      },
      {
        id: '42',
        conversationId: 3,
        senderId: 8,
        body: 'Anden besked',
        createdAt: new Date('2026-12-03T12:01:00Z'),
      },
    ] as Message[];

    findAllForConversation.mockImplementation(async () => messages);

    const result = await controller.findAll(3, user);

    expect(findAllForConversation).toHaveBeenCalledWith(3, 7);
    expect(result).toEqual(messages);
  });

  it('updates a message using the authenticated user id', async () => {
    const user = {
      sub: 7,
    } as JwtPayload;

    const dto = {
      body: 'Rettet besked',
    };

    const updatedMessage = {
      id: '42',
      conversationId: 3,
      senderId: 7,
      body: 'Rettet besked',
      createdAt: new Date('2026-12-03T12:00:00Z'),
    } as Message;

    update.mockImplementation(async () => updatedMessage);

    const result = await controller.update(3, '42', user, dto);

    expect(update).toHaveBeenCalledWith(3, '42', 7, dto);
    expect(result).toEqual(updatedMessage);
  });

  it('deletes a message using the authenticated user id', async () => {
    const user = {
      sub: 7,
    } as JwtPayload;

    remove.mockImplementation(async () => undefined);

    const result = await controller.remove(3, '42', user);

    expect(remove).toHaveBeenCalledWith(3, '42', 7);
    expect(result).toBeUndefined();
  });
});
