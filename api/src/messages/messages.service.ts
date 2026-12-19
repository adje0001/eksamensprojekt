import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { ConversationParticipant } from '../conversations/entities/conversation-participant.entity.js';
import { CreateMessageDto } from './dto/create-message.dto.js';
import { UpdateMessageDto } from './dto/update-message.dto.js';
import { Message } from './entities/message.entity.js';

const LATEST_MESSAGES = 50;

@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Message)
    private readonly messagesRepository: Repository<Message>,

    @InjectRepository(ConversationParticipant)
    private readonly participantsRepository: Repository<ConversationParticipant>,

    private readonly realtime: RealtimeGateway,
  ) {}

  async create(conversationId: number, senderId: number, dto: CreateMessageDto): Promise<Message> {
    await this.ensureParticipant(conversationId, senderId);

    const message = this.messagesRepository.create({
      conversationId,
      senderId,
      body: dto.body,
    });

    const saved = await this.messagesRepository.save(message);
    await this.realtime.sendToConversation(conversationId, 'message.created', saved);

    return saved;
  }

  async findAllForConversation(conversationId: number, userId: number): Promise<Message[]> {
    await this.ensureParticipant(conversationId, userId);

    // Newest messages first, so Postgres can use the (conversation_id, created_at DESC) index
    // and stop after LATEST_MESSAGES rows. Reversed so the client gets them oldest first.
    const newest = await this.messagesRepository.find({
      where: {
        conversationId,
      },
      // id breaks ties when two messages share the same created_at
      order: {
        createdAt: 'DESC',
        id: 'DESC',
      },
      take: LATEST_MESSAGES,
    });

    return newest.reverse();
  }

  async update(
    conversationId: number,
    messageId: string,
    userId: number,
    dto: UpdateMessageDto,
  ): Promise<Message> {
    await this.ensureParticipant(conversationId, userId);

    const message = await this.messagesRepository.findOne({
      where: {
        id: messageId,
        conversationId,
        senderId: userId,
      },
    });

    if (!message) {
      throw new NotFoundException('Message not found');
    }

    message.body = dto.body;

    const saved = await this.messagesRepository.save(message);
    await this.realtime.sendToConversation(conversationId, 'message.updated', saved);

    return saved;
  }

  async remove(conversationId: number, messageId: string, userId: number): Promise<void> {
    await this.ensureParticipant(conversationId, userId);

    const result = await this.messagesRepository.delete({
      id: messageId,
      conversationId,
      senderId: userId,
    });

    if (!result.affected) {
      throw new NotFoundException('Message not found');
    }

    await this.realtime.sendToConversation(conversationId, 'message.deleted', {
      id: messageId,
      conversationId,
    });
  }

  private async ensureParticipant(conversationId: number, userId: number): Promise<void> {
    const participant = await this.participantsRepository.findOne({
      where: {
        conversationId,
        userId,
      },
    });

    if (!participant) {
      throw new NotFoundException('Conversation not found');
    }
  }
}
