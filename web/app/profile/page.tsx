import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { pageClass } from "../ui/field";
import { DeleteAccountButton, ProfileForm } from "./profile-form";

export default function ProfilePage() {
  return (
    <main className={`${pageClass} max-w-md`}>
      <h1 className="text-2xl font-bold">Your profile</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Profile />
      </Suspense>
    </main>
  );
}

async function Profile() {
  const user = await getCurrentUser();
  return (
    <>
      <ProfileForm user={user} />
      {/* The dangerous action stands apart at the bottom, so it is not pressed by mistake */}
      <section className="mt-4 flex flex-col gap-3 border-t border-border pt-5">
        <p className="text-sm text-muted">Deleting your account removes it for good.</p>
        <DeleteAccountButton />
      </section>
    </>
  );
}
