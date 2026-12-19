import type { Conversation } from "@/lib/types";

// Direct conversations have no title in the API, and the API does not list the participants,
// so there is no name to show for them yet.
export function conversationTitle(conversation: Conversation) {
  return conversation.title ?? "Direct message";
}
