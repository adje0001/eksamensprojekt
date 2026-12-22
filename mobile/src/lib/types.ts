// Shapes of the API's responses, copied from the API (see "Shared types" in CLAUDE.md)

export type CurrentUser = { id: number; firstName: string; lastName: string; email: string };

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

export const fullName = (user: PublicUser) => `${user.firstName} ${user.lastName}`;

// A group shows its title. A direct conversation has no title, so it shows the other person
// (same as the web app). If they deleted their account, only the current user is left.
export function conversationTitle(conversation: Conversation, currentUserId: number | undefined) {
  if (conversation.title) return conversation.title;

  const other = conversation.participants.find((participant) => participant.id !== currentUserId);
  return other ? fullName(other) : "Deleted user";
}
