import type { Conversation } from "@/lib/types";

// A group shows its title. A direct conversation has no title, so it shows the other person.
// If they deleted their account, only the current user is left in the conversation.
export function conversationTitle(conversation: Conversation, currentUserId: number) {
  if (conversation.title) return conversation.title;

  const other = conversation.participants.find((participant) => participant.id !== currentUserId);
  return other ? `${other.firstName} ${other.lastName}` : "Deleted user";
}
