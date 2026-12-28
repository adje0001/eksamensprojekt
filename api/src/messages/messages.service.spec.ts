import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConversationParticipant } from '../conversations/entities/conversation-participant.entity.js';
import { Message } from './entities/message.entity.js';
import { MessagesService } from './messages.service.js';
import { CreateMessageDto } from './dto/create-message.dto.js';
import { UpdateMessageDto } from './dto/update-message.dto.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';

describe('MessagesService', () => {
  let service: MessagesService;

  const messagesRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    delete: jest.fn(),
  };

  const participantsRepository = {
    findOne: jest.fn(),
  };

  const realtime = {
    sendToConversation: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagesService,
        {
          provide: getRepositoryToken(Message),
          useValue: messagesRepository,
        },
        {
          provide: getRepositoryToken(ConversationParticipant),
          useValue: participantsRepository,
        },
        {
          provide: RealtimeGateway,
          useValue: realtime,
        },
      ],
    }).compile();

    service = module.get<MessagesService>(MessagesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates a message when the sender is a participant', async () => {
    const dto: CreateMessageDto = {
      body: 'Hej allesammen',
    };

    const participant = {
      conversationId: 3,
      userId: 7,
    } as ConversationParticipant;

    const unsavedMessage = {
      conversationId: 3,
      senderId: 7,
      body: 'Hej allesammen',
    } as Message;

    const savedMessage = {
      ...unsavedMessage,
      id: '42',
      createdAt: new Date('2026-12-03T12:00:00Z'),
    } as Message;

    participantsRepository.findOne.mockImplementation(async () => participant);
    messagesRepository.create.mockImplementation(() => unsavedMessage);
    messagesRepository.save.mockImplementation(async () => savedMessage);

    const result = await service.create(3, 7, dto);

    expect(participantsRepository.findOne).toHaveBeenCalledWith({
      where: {
        conversationId: 3,
        userId: 7,
      },
    });

    expect(messagesRepository.create).toHaveBeenCalledWith({
      conversationId: 3,
      senderId: 7,
      body: 'Hej allesammen',
    });

    expect(messagesRepository.save).toHaveBeenCalledWith(unsavedMessage);
    expect(result).toEqual(savedMessage);
    expect(realtime.sendToConversation).toHaveBeenCalledWith(3, 'message.created', savedMessage);
  });

  it('throws NotFoundException when the sender is not a participant', async () => {
    const dto: CreateMessageDto = {
      body: 'Jeg burde ikke kunne sende denne',
    };

    participantsRepository.findOne.mockImplementation(async () => null);

    await expect(service.create(3, 99, dto)).rejects.toThrow('Conversation not found');

    expect(participantsRepository.findOne).toHaveBeenCalledWith({
      where: {
        conversationId: 3,
        userId: 99,
      },
    });

    expect(messagesRepository.create).not.toHaveBeenCalled();
    expect(messagesRepository.save).not.toHaveBeenCalled();
    expect(realtime.sendToConversation).not.toHaveBeenCalled();
  });

  it('returns the messages when the user is a participant', async () => {
    const participant = {
      conversationId: 3,
      userId: 7,
    } as ConversationParticipant;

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

    participantsRepository.findOne.mockImplementation(async () => participant);
    // The repository returns newest first, the service returns oldest first
    messagesRepository.find.mockImplementation(async () => [...messages].reverse());

    const result = await service.findAllForConversation(3, 7);

    expect(participantsRepository.findOne).toHaveBeenCalledWith({
      where: {
        conversationId: 3,
        userId: 7,
      },
    });

    expect(messagesRepository.find).toHaveBeenCalledWith({
      where: {
        conversationId: 3,
      },
      order: {
        createdAt: 'DESC',
        id: 'DESC',
      },
      take: 50,
    });

    expect(result).toEqual(messages);
  });

  it('throws NotFoundException when an outsider tries to read messages', async () => {
    participantsRepository.findOne.mockImplementation(async () => null);

    await expect(service.findAllForConversation(3, 99)).rejects.toThrow('Conversation not found');

    expect(participantsRepository.findOne).toHaveBeenCalledWith({
      where: {
        conversationId: 3,
        userId: 99,
      },
    });

    expect(messagesRepository.find).not.toHaveBeenCalled();
  });

  it('allows the sender to update their own message', async () => {
    const dto: UpdateMessageDto = {
      body: 'Rettet besked',
    };

    const participant = {
      conversationId: 3,
      userId: 7,
    } as ConversationParticipant;

    const existingMessage = {
      id: '42',
      conversationId: 3,
      senderId: 7,
      body: 'Oprindelig besked',
      createdAt: new Date('2026-12-03T12:00:00Z'),
    } as Message;

    const savedMessage = {
      ...existingMessage,
      body: 'Rettet besked',
    } as Message;

    participantsRepository.findOne.mockImplementation(async () => participant);
    messagesRepository.findOne.mockImplementation(async () => existingMessage);
    messagesRepository.save.mockImplementation(async () => savedMessage);

    const result = await service.update(3, '42', 7, dto);

    expect(messagesRepository.findOne).toHaveBeenCalledWith({
      where: {
        id: '42',
        conversationId: 3,
        senderId: 7,
      },
    });

    expect(messagesRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: '42',
        body: 'Rettet besked',
      }),
    );

    expect(result).toEqual(savedMessage);
    expect(realtime.sendToConversation).toHaveBeenCalledWith(3, 'message.updated', savedMessage);
  });

  it('does not allow another participant to update the message', async () => {
    const dto: UpdateMessageDto = {
      body: 'Forsøg på ændring',
    };

    const participant = {
      conversationId: 3,
      userId: 8,
    } as ConversationParticipant;

    participantsRepository.findOne.mockImplementation(async () => participant);
    messagesRepository.findOne.mockImplementation(async () => null);

    await expect(service.update(3, '42', 8, dto)).rejects.toThrow('Message not found');

    expect(messagesRepository.findOne).toHaveBeenCalledWith({
      where: {
        id: '42',
        conversationId: 3,
        senderId: 8,
      },
    });

    expect(messagesRepository.save).not.toHaveBeenCalled();
  });

  it('allows the sender to delete their own message', async () => {
    const participant = {
      conversationId: 3,
      userId: 7,
    } as ConversationParticipant;

    participantsRepository.findOne.mockImplementation(async () => participant);
    messagesRepository.delete.mockImplementation(async () => ({
      affected: 1,
      raw: [],
    }));

    await expect(service.remove(3, '42', 7)).resolves.toBeUndefined();

    expect(messagesRepository.delete).toHaveBeenCalledWith({
      id: '42',
      conversationId: 3,
      senderId: 7,
    });
    expect(realtime.sendToConversation).toHaveBeenCalledWith(3, 'message.deleted', {
      id: '42',
      conversationId: 3,
    });
  });

  it('does not allow another participant to delete the message', async () => {
    const participant = {
      conversationId: 3,
      userId: 8,
    } as ConversationParticipant;

    participantsRepository.findOne.mockImplementation(async () => participant);
    messagesRepository.delete.mockImplementation(async () => ({
      affected: 0,
      raw: [],
    }));

    await expect(service.remove(3, '42', 8)).rejects.toThrow('Message not found');
    expect(realtime.sendToConversation).not.toHaveBeenCalled();

    expect(messagesRepository.delete).toHaveBeenCalledWith({
      id: '42',
      conversationId: 3,
      senderId: 8,
    });
  });

  it('lets an admin delete any message, without a participant check', async () => {
    messagesRepository.findOneBy.mockImplementation(async () => ({
      id: '42',
      conversationId: 3,
      senderId: 8,
    }));
    messagesRepository.delete.mockImplementation(async () => ({ affected: 1 }));

    await service.removeAsAdmin('42');

    expect(participantsRepository.findOne).not.toHaveBeenCalled();
    expect(messagesRepository.delete).toHaveBeenCalledWith({ id: '42', conversationId: 3 });
    expect(realtime.sendToConversation).toHaveBeenCalledWith(3, 'message.deleted', {
      id: '42',
      conversationId: 3,
    });
  });

  it('answers 404 to an admin for a message that does not exist', async () => {
    messagesRepository.findOneBy.mockImplementation(async () => null);

    await expect(service.removeAsAdmin('42')).rejects.toThrow('Message not found');
    expect(messagesRepository.delete).not.toHaveBeenCalled();
  });
});
