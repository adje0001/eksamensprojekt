import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { ConversationParticipant } from '../conversations/entities/conversation-participant.entity.js';
import { MessagesController } from './messages.controller.js';
import { Message } from './entities/message.entity.js';
import { MessagesService } from './messages.service.js';

@Module({
  imports: [RealtimeModule, TypeOrmModule.forFeature([Message, ConversationParticipant])],
  controllers: [MessagesController],
  providers: [MessagesService],
  exports: [MessagesService],
})
export class MessagesModule {}
