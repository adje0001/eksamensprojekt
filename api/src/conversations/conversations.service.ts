import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, QueryFailedError, Repository } from 'typeorm';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { Conversation } from './entities/conversation.entity.js';
import { ConversationParticipant } from './entities/conversation-participant.entity.js';
import { AddParticipantsDto } from './dto/add-participants.dto.js';
import { CreateConversationDto } from './dto/create-conversation.dto.js';
import { UpdateConversationDto } from './dto/update-conversation.dto.js';

const POSTGRES_FOREIGN_KEY_VIOLATION_CODE = '23503';
const POSTGRES_UNIQUE_VIOLATION_CODE = '23505';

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

  // Any participant of a group may add people. All are added in one transaction: if one user is
  // already in the group (409) or does not exist (400), nobody is added.
  async addParticipants(
    conversationId: number,
    currentUserId: number,
    dto: AddParticipantsDto,
  ): Promise<ConversationWithParticipants> {
    // 404 for a conversation the user is not in, so outsiders cannot tell whether it exists
    const conversation = await this.findOneForUser(conversationId, currentUserId);

    if (!conversation.isGroup) {
      throw new BadRequestException('Only a group conversation can get more participants');
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        const participantsRepository = manager.getRepository(ConversationParticipant);
        // insert, not save: save would update a row that already exists instead of failing
        await participantsRepository.insert(
          dto.userIds.map((userId) => ({ conversationId, userId })),
        );
      });
    } catch (error) {
      if (error instanceof QueryFailedError) {
        // The primary key (conversation_id, user_id) stops a user from being added twice
        if (error.driverError.code === POSTGRES_UNIQUE_VIOLATION_CODE) {
          throw new ConflictException('One or more users are already in the conversation');
        }
        if (error.driverError.code === POSTGRES_FOREIGN_KEY_VIOLATION_CODE) {
          throw new BadRequestException('One or more users were not found');
        }
      }
      throw error;
    }

    const updated = await this.findOneForUser(conversationId, currentUserId);

    // The new participants get the group in their list; the others see the new names
    const existingIds = conversation.participants.map((participant) => participant.id);
    this.realtime.sendToUsers(dto.userIds, 'conversation.created', updated);
    this.realtime.sendToUsers(existingIds, 'conversation.updated', updated);

    return updated;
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
    await this.deleteAndNotify({ id: conversationId, createdById: currentUserId });
  }

  // Moderation: no creator check. Only AdminController calls this, behind @Roles('admin').
  async removeAsAdmin(conversationId: number): Promise<void> {
    await this.deleteAndNotify({ id: conversationId });
  }

  private async deleteAndNotify(where: { id: number; createdById?: number }): Promise<void> {
    // Read before deleting: the delete also removes the participants (ON DELETE CASCADE)
    const participantIds = await this.realtime.participantIds(where.id);

    const result = await this.conversationsRepository.delete(where);

    if (!result.affected) {
      throw new NotFoundException(`Conversation ${where.id} not found`);
    }

    this.realtime.sendToUsers(participantIds, 'conversation.deleted', { id: where.id });
  }
}
