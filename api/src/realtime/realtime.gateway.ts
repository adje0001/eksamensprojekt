import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { type OnGatewayInit, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server } from 'socket.io';
import { Repository } from 'typeorm';
import type { JwtPayload } from '../auth/jwt-auth.guard.js';
import { ConversationParticipant } from '../conversations/entities/conversation-participant.entity.js';

// Realtime events over socket.io, on the same port as the HTTP API.
// The client sends its JWT when it connects. Mobile: io(url, { auth: { token } }).
// Web: the JWT is in an httpOnly cookie that browser JavaScript cannot read, so the browser sends
// it in the Cookie header of the handshake instead (same origin behind Caddy, same site in dev).
// A browser sends that cookie for any page on the same site (sameSite only ignores the port and
// subdomains), so the cookie is only accepted from the web app's own origin (WEB_ORIGIN).
// Each user joins the room "user:<id>", so an event reaches all of that user's devices.
// Clients only listen. Every change still goes through the HTTP routes and their rules.
//
// Events (sent to every participant of the conversation):
// - conversation.created, conversation.updated: the conversation
// - conversation.deleted: { id }
// - message.created, message.updated: the message
// - message.deleted: { id, conversationId }
// Where the web app runs, as the browser sends it in the Origin header. Production sets it in
// docker-compose.prod.yml; the default is the web app in local development.
function webOrigin(): string {
  return process.env.WEB_ORIGIN ?? 'http://localhost:3001';
}

// The "token" cookie that the web app sets (web/lib/token-cookie.ts). It is sameSite "lax", so a
// browser does not send it when another site opens a socket to the API.
function tokenFromCookie(header: string | undefined): string | undefined {
  const pair = header
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('token='));
  return pair && decodeURIComponent(pair.slice('token='.length));
}

@WebSocketGateway()
export class RealtimeGateway implements OnGatewayInit {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    private readonly jwt: JwtService,
    @InjectRepository(ConversationParticipant)
    private readonly participantsRepository: Repository<ConversationParticipant>,
  ) {}

  // Middleware runs before the connection is accepted, so a client without a valid token
  // never connects (it gets connect_error) and never joins a room.
  afterInit(server: Server): void {
    server.use(async (socket, next) => {
      try {
        let token: string | undefined = socket.handshake.auth.token;
        if (!token && socket.handshake.headers.origin === webOrigin()) {
          token = tokenFromCookie(socket.handshake.headers.cookie);
        }
        if (!token) throw new Error('No token');
        const payload = await this.jwt.verifyAsync<JwtPayload & { exp: number }>(token);
        await socket.join(`user:${payload.sub}`);

        // The token is only checked here, so close the socket when the token expires
        const timer = setTimeout(() => socket.disconnect(true), payload.exp * 1000 - Date.now());
        socket.on('disconnect', () => clearTimeout(timer));

        next();
      } catch {
        next(new Error('Unauthorized'));
      }
    });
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

  // Called after a write has succeeded. A failure here must not turn that into an error
  // for the client, so it is logged instead of thrown.
  async sendToConversation(conversationId: number, event: string, data: unknown): Promise<void> {
    try {
      this.sendToUsers(await this.participantIds(conversationId), event, data);
    } catch (error) {
      this.logger.error(`Could not send ${event} for conversation ${conversationId}`, error);
    }
  }
}
