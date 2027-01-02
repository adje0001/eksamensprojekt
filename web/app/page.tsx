import { redirect } from "next/navigation";

// The conversations are the start page. Without a login, proxy.ts has already sent the user to /login.
export default function Home() {
  redirect("/conversations");
}
