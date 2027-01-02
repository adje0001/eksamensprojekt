import Link from "next/link";
import { logout } from "../actions";

const links = [
  { href: "/conversations", label: "Conversations" },
  { href: "/profile", label: "Profile" },
] as const;

const itemClass = "rounded-full px-3.5 py-1.5 text-sm font-semibold";

// The top bar on every page that needs login. Each layout says which link it belongs to, so the
// user can see where they are. The height (h-14) is also used by conversations/layout.tsx.
export function Header({ current }: { current: (typeof links)[number]["href"] }) {
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-4 border-b border-border bg-background px-4">
      {/* Narrow screens only have room for the links */}
      <Link href="/conversations" className="hidden text-lg font-bold sm:block">
        Chat app
      </Link>
      <nav aria-label="Main" className="flex gap-1 sm:ml-auto">
        {links.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={href === current ? "true" : undefined}
            className={`${itemClass} ${href === current ? "bg-primary-soft text-primary" : "hover:bg-surface"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      <form action={logout} className="ml-auto sm:ml-0">
        <button type="submit" className={`${itemClass} border border-border hover:bg-surface`}>
          Log out
        </button>
      </form>
    </header>
  );
}
