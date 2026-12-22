// Shapes of the API's responses, copied from the API (see "Shared types" in CLAUDE.md)

export type PublicUser = { id: number; firstName: string; lastName: string };

export type Conversation = {
  id: number;
  title: string | null;
  isGroup: boolean;
  createdById: number | null;
  createdAt: string;
  participants: PublicUser[]; // everyone in the conversation, including the current user
};

export type Message = {
  id: string; // BIGINT in Postgres, so the API sends it as a string
  conversationId: number;
  senderId: number | null; // null when the sender has deleted their account
  body: string;
  createdAt: string;
};
