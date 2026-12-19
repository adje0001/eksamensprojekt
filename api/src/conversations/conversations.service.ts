import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, QueryFailedError, Repository } from 'typeorm';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { Conversation } from './entities/conversation.entity.js';
import { ConversationParticipant } from './entities/conversation-participant.entity.js';
import { CreateConversationDto } from './dto/create-conversation.dto.js';
import { UpdateConversationDto } from './dto/update-conversation.dto.js';

const POSTGRES_FOREIGN_KEY_VIOLATION_CODE = '23503';

// Only public fields: other participants must never see a user's email or password hash
export type Participant = { id: number; firstName: string; lastName: string };
export type ConversationWithParticipants = Conversation & { participants: Participant[] };

@Injectable()
export class ConversationsService {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversationsRepository: Repository<Conversation>,

    @InjectRepository(ConversationParticipant)
    private readonly participantsRepository: Repository<ConversationParticipant>,

    private readonly dataSource: DataSource,

    private readonly realtime: RealtimeGateway,
  ) {}

  async create(currentUserId: number, dto: CreateConversationDto): Promise<Conversation> {
    if (dto.participantIds.includes(currentUserId)) {
      throw new BadRequestException('The creator must not be included in participantIds');
    }

    if (!dto.isGroup && dto.participantIds.length !== 1) {
      throw new BadRequestException(
        'A direct conversation must have exactly one other participant',
      );
    }

    if (dto.isGroup && !dto.title) {
      throw new BadRequestException('A group conversation must have a title');
    }

    if (dto.isGroup && dto.participantIds.length < 2) {
      throw new BadRequestException(
        'A group conversation must have at least two other participants',
      );
    }

    if (!dto.isGroup && dto.title !== undefined) {
      throw new BadRequestException('A direct conversation must not have a title');
    }

    let created: Conversation;

    try {
      created = await this.dataSource.transaction(async (manager) => {
        const conversationsRepository = manager.getRepository(Conversation);

        const participantsRepository = manager.getRepository(ConversationParticipant);

        const conversation = conversationsRepository.create({
          title: dto.title ?? null,
          isGroup: dto.isGroup,
          createdById: currentUserId,
        });

        const savedConversation = await conversationsRepository.save(conversation);

        const participantIds = [currentUserId, ...dto.participantIds];

        const participants = participantsRepository.create(
          participantIds.map((userId) => ({
            conversationId: savedConversation.id,
            userId,
          })),
        );

        await participantsRepository.save(participants);

        return savedConversation;
      });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        error.driverError.code === POSTGRES_FOREIGN_KEY_VIOLATION_CODE
      ) {
        throw new BadRequestException('One or more participants were not found');
      }

      throw error;
    }

    // Sent after the transaction, so nobody hears about a conversation that was rolled back
    this.realtime.sendToUsers(
      [currentUserId, ...dto.participantIds],
      'conversation.created',
      created,
    );

    return created;
  }

  async findAllForUser(currentUserId: number): Promise<ConversationWithParticipants[]> {
    const memberships = await this.participantsRepository.find({
      where: { userId: currentUserId },
      relations: { conversation: true },
      order: { joinedAt: 'DESC' },
    });

    return this.withParticipants(memberships.map((membership) => membership.conversation));
  }

  async findOneForUser(
    conversationId: number,
    currentUserId: number,
  ): Promise<ConversationWithParticipants> {
    const membership = await this.participantsRepository.findOne({
      where: {
        conversationId,
        userId: currentUserId,
      },
      relations: { conversation: true },
    });

    if (!membership) {
      throw new NotFoundException(`Conversation ${conversationId} not found`);
    }

    const [conversation] = await this.withParticipants([membership.conversation]);
    return conversation;
  }

  // One query for the participants of all the given conversations, not one per conversation
  private async withParticipants(
    conversations: Conversation[],
  ): Promise<ConversationWithParticipants[]> {
    if (conversations.length === 0) {
      return [];
    }

    const participants = await this.participantsRepository.find({
      where: { conversationId: In(conversations.map((conversation) => conversation.id)) },
      relations: { user: true },
      // Everyone added at creation has the same joined_at, so userId keeps the order stable
      order: { joinedAt: 'ASC', userId: 'ASC' },
    });

    return conversations.map((conversation) => ({
      ...conversation,
      participants: participants
        .filter((participant) => participant.conversationId === conversation.id)
        .map(({ user }) => ({ id: user.id, firstName: user.firstName, lastName: user.lastName })),
    }));
  }

  async updateTitle(
    conversationId: number,
    currentUserId: number,
    dto: UpdateConversationDto,
  ): Promise<Conversation> {
    const conversation = await this.conversationsRepository.findOne({
      where: {
        id: conversationId,
        createdById: currentUserId,
        isGroup: true,
      },
    });

    if (!conversation) {
      throw new NotFoundException(`Conversation ${conversationId} not found`);
    }

    conversation.title = dto.title;

    const saved = await this.conversationsRepository.save(conversation);
    await this.realtime.sendToConversation(conversationId, 'conversation.updated', saved);

    return saved;
  }

  async remove(conversationId: number, currentUserId: number): Promise<void> {
    // Read before deleting: the delete also removes the participants (ON DELETE CASCADE)
    const participantIds = await this.realtime.participantIds(conversationId);

    const result = await this.conversationsRepository.delete({
      id: conversationId,
      createdById: currentUserId,
    });

    if (!result.affected) {
      throw new NotFoundException(`Conversation ${conversationId} not found`);
    }

    this.realtime.sendToUsers(participantIds, 'conversation.deleted', { id: conversationId });
  }
}
