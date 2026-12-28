import { Controller, Delete, HttpCode, Param, ParseIntPipe, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { ConversationsService } from '../conversations/conversations.service.js';
import { MessagesService } from '../messages/messages.service.js';
import { ParseBigIntPipe } from '../common/pipes/parse-bigint.pipe.js';

// Moderation: an admin may delete any message and any conversation, also ones they are not in.
// Separate admin-only routes instead of extending the normal delete routes, because the rule is
// different. Here a normal user gets 403: the route exists, but their role may not use it. On the
// normal routes an outsider gets 404, so they cannot even learn that a conversation exists.
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly messagesService: MessagesService,
    private readonly conversationsService: ConversationsService,
  ) {}

  @Delete('messages/:messageId')
  @HttpCode(204)
  removeMessage(@Param('messageId', ParseBigIntPipe) messageId: string) {
    return this.messagesService.removeAsAdmin(messageId);
  }

  @Delete('conversations/:id')
  @HttpCode(204)
  removeConversation(@Param('id', ParseIntPipe) id: number) {
    return this.conversationsService.removeAsAdmin(id);
  }
}
