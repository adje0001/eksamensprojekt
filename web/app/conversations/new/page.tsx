import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { pageClass } from "../../ui/field";
import { NewConversationForm } from "./new-conversation-form";

export default function NewConversationPage() {
  return (
    <main className={pageClass}>
      <header>
        <h1 className="text-2xl font-bold">New conversation</h1>
        <p className="mt-1 text-sm text-muted">
          Pick one person for a direct conversation, or more for a group. A group needs a title.
        </p>
      </header>
      <Suspense fallback={<p>Loading…</p>}>
        <Form />
      </Suspense>
      <Link href="/conversations" className="text-center text-sm text-muted hover:underline">
        Cancel
      </Link>
    </main>
  );
}

async function Form() {
  const user = await getCurrentUser();
  return <NewConversationForm currentUserId={user.id} />;
}
