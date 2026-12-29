import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { logout } from "./actions";
import { buttonClass, pageClass } from "./ui/field";

export default function Home() {
  return (
    <main className={pageClass}>
      <h1 className="text-2xl font-semibold">Chat app</h1>

      <Suspense fallback={<p>Loading…</p>}>
        <Welcome />
      </Suspense>
    </main>
  );
}

async function Welcome() {
  const user = await getCurrentUser();

  return (
    <div className="flex flex-col gap-4">
      <p>
        Logged in as {user.firstName} {user.lastName}
      </p>

      <Link href="/conversations" className="underline">
        View conversations
      </Link>

      <Link href="/profile" className="underline">
        Edit profile
      </Link>

      <form action={logout}>
        <button type="submit" className={buttonClass}>
          Log out
        </button>
      </form>
    </div>
  );
}
