// Shapes of the API's responses, copied from the API (see "Shared types" in CLAUDE.md)

export type CurrentUser = { id: number; firstName: string; lastName: string; email: string };

export type PublicUser = { id: number; firstName: string; lastName: string };

export type Conversation = {
  id: number;
  title: string | null;
  isGroup: boolean;
  createdById: number | null;
  createdAt: string;
};

export type Message = {
  id: string; // BIGINT in Postgres, so the API sends it as a string
  conversationId: number;
  senderId: number | null; // null when the sender has deleted their account
  body: string;
  createdAt: string;
};

export const fullName = (user: PublicUser) => `${user.firstName} ${user.lastName}`;

// Direct conversations have no title in the API, and the API does not list the participants,
// so there is no name to show for them yet (same as the web app).
export const conversationTitle = (conversation: Conversation) => conversation.title ?? "Direct message";
