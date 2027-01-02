import Link from "next/link";
import { cardClass } from "../ui/field";
import { SignupForm } from "./signup-form";

export default function SignupPage() {
  return (
    <main className={cardClass}>
      <header>
        <h1 className="text-2xl font-bold">Sign up</h1>
        <p className="mt-1 text-sm text-muted">Create an account to start chatting.</p>
      </header>
      <SignupForm />
      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-foreground hover:underline">
          Log in
        </Link>
      </p>
    </main>
  );
}
