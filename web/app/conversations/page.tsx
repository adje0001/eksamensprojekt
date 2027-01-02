// The list itself is in layout.tsx. Wide screens have room next to it, narrow screens only show the list.
export default function ConversationsPage() {
  return (
    <main className="hidden h-full items-center justify-center text-muted md:flex">
      Pick a conversation, or start a new one.
    </main>
  );
}
