import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConversationParticipant } from '../conversations/entities/conversation-participant.entity.js';
import { RealtimeGateway } from './realtime.gateway.js';

// Feature module: the socket.io gateway. Conversations and messages import it to send events.
@Module({
  imports: [TypeOrmModule.forFeature([ConversationParticipant])],
  providers: [RealtimeGateway],
  exports: [RealtimeGateway],
})
export class RealtimeModule {}
