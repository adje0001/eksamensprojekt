import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConversationParticipant } from '../conversations/entities/conversation-participant.entity.js';
import { MessagesController } from './messages.controller.js';
import { Message } from './entities/message.entity.js';
import { MessagesService } from './messages.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Message, ConversationParticipant])],
  controllers: [MessagesController],
  providers: [MessagesService],
})
export class MessagesModule {}
