import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { pageClass } from "../../ui/field";
import { NewConversationForm } from "./new-conversation-form";

export default function NewConversationPage() {
  return (
    <main className={pageClass}>
      <h1 className="text-2xl font-semibold">New conversation</h1>
      <p className="text-sm">
        Pick one person for a direct conversation, or more for a group. A group needs a title.
      </p>
      <Suspense fallback={<p>Loading…</p>}>
        <Form />
      </Suspense>
      <Link href="/conversations" className="text-sm underline">
        Back to conversations
      </Link>
    </main>
  );
}

async function Form() {
  const user = await getCurrentUser();
  return <NewConversationForm currentUserId={user.id} />;
}
