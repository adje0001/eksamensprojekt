import { Module } from '@nestjs/common';
import { ConversationsModule } from '../conversations/conversations.module.js';
import { MessagesModule } from '../messages/messages.module.js';
import { AdminController } from './admin.controller.js';

@Module({
  imports: [MessagesModule, ConversationsModule],
  controllers: [AdminController],
})
export class AdminModule {}
