import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { type OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { Repository } from 'typeorm';
import type { JwtPayload } from '../auth/jwt-auth.guard.js';
import { ConversationParticipant } from '../conversations/entities/conversation-participant.entity.js';

// Realtime events over socket.io, on the same port as the HTTP API.
// The client sends its JWT when it connects: io(url, { auth: { token } }).
// Each user joins the room "user:<id>", so an event reaches all of that user's devices.
// Clients only listen. Every change still goes through the HTTP routes and their rules.
@WebSocketGateway()
export class RealtimeGateway implements OnGatewayConnection {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly jwt: JwtService,
    @InjectRepository(ConversationParticipant)
    private readonly participantsRepository: Repository<ConversationParticipant>,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(client.handshake.auth.token);
      await client.join(`user:${payload.sub}`);
    } catch {
      // No token, a wrong one or an expired one: no realtime events
      client.disconnect(true);
    }
  }

  async participantIds(conversationId: number): Promise<number[]> {
    const participants = await this.participantsRepository.find({ where: { conversationId } });
    return participants.map((participant) => participant.userId);
  }

  sendToUsers(userIds: number[], event: string, data: unknown): void {
    if (userIds.length === 0) {
      return;
    }

    this.server.to(userIds.map((userId) => `user:${userId}`)).emit(event, data);
  }

  async sendToConversation(conversationId: number, event: string, data: unknown): Promise<void> {
    this.sendToUsers(await this.participantIds(conversationId), event, data);
  }
}
