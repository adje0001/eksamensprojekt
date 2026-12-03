import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard, type JwtPayload } from '../auth/jwt-auth.guard.js';
import { CreateMessageDto } from './dto/create-message.dto.js';
import { MessagesService } from './messages.service.js';
import { UpdateMessageDto } from './dto/update-message.dto.js';
import { ParseBigIntPipe } from '../common/pipes/parse-bigint.pipe.js';

@UseGuards(JwtAuthGuard)
@Controller('conversations/:conversationId/messages')
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Post()
  create(
    @Param('conversationId', ParseIntPipe) conversationId: number,
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateMessageDto,
  ) {
    return this.messagesService.create(conversationId, user.sub, dto);
  }

  @Get()
  findAll(
    @Param('conversationId', ParseIntPipe) conversationId: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.messagesService.findAllForConversation(conversationId, user.sub);
  }

  @Patch(':messageId')
  update(
    @Param('conversationId', ParseIntPipe) conversationId: number,
    @Param('messageId', ParseBigIntPipe) messageId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateMessageDto,
  ) {
    return this.messagesService.update(conversationId, messageId, user.sub, dto);
  }

  @Delete(':messageId')
  @HttpCode(204)
  remove(
    @Param('conversationId', ParseIntPipe) conversationId: number,
    @Param('messageId', ParseBigIntPipe) messageId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.messagesService.remove(conversationId, messageId, user.sub);
  }
}
