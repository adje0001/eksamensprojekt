import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConversationParticipant } from '../conversations/entities/conversation-participant.entity.js';
import { CreateMessageDto } from './dto/create-message.dto.js';
import { UpdateMessageDto } from './dto/update-message.dto.js';
import { Message } from './entities/message.entity.js';

@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Message)
    private readonly messagesRepository: Repository<Message>,

    @InjectRepository(ConversationParticipant)
    private readonly participantsRepository: Repository<ConversationParticipant>,
  ) {}

  async create(conversationId: number, senderId: number, dto: CreateMessageDto): Promise<Message> {
    await this.ensureParticipant(conversationId, senderId);

    const message = this.messagesRepository.create({
      conversationId,
      senderId,
      body: dto.body,
    });

    return this.messagesRepository.save(message);
  }

  async findAllForConversation(conversationId: number, userId: number): Promise<Message[]> {
    await this.ensureParticipant(conversationId, userId);

    return this.messagesRepository.find({
      where: {
        conversationId,
      },
      order: {
        createdAt: 'ASC',
      },
    });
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

    return this.messagesRepository.save(message);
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
