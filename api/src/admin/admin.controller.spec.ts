import { jest } from '@jest/globals';
import { Reflector } from '@nestjs/core';
import { AdminController } from './admin.controller.js';
import { ROLES_KEY } from '../auth/roles.decorator.js';
import type { ConversationsService } from '../conversations/conversations.service.js';
import type { MessagesService } from '../messages/messages.service.js';

describe('AdminController', () => {
  const messagesService = { removeAsAdmin: jest.fn<(id: string) => Promise<void>>() };
  const conversationsService = { removeAsAdmin: jest.fn<(id: number) => Promise<void>>() };
  const controller = new AdminController(
    messagesService as unknown as MessagesService,
    conversationsService as unknown as ConversationsService,
  );

  it('requires the admin role on the whole controller', () => {
    expect(new Reflector().get(ROLES_KEY, AdminController)).toEqual(['admin']);
  });

  it('deletes a message and a conversation through the services', async () => {
    await controller.removeMessage('42');
    await controller.removeConversation(7);

    expect(messagesService.removeAsAdmin).toHaveBeenCalledWith('42');
    expect(conversationsService.removeAsAdmin).toHaveBeenCalledWith(7);
  });
});
