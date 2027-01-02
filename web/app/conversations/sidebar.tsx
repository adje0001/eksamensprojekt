"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const sidebarClass =
  "w-full shrink-0 flex-col gap-4 overflow-y-auto border-border p-4 md:flex md:w-80 md:border-r";

// The list of conversations. Wide screens always show it, next to the open page. Narrow screens
// have room for one thing at a time, so there it only shows on /conversations itself.
export function Sidebar({ children }: { children: ReactNode }) {
  const isListPage = usePathname() === "/conversations";
  return <aside className={`${sidebarClass} ${isListPage ? "flex" : "hidden"}`}>{children}</aside>;
}

// A conversation in the list. The open one is highlighted.
export function ConversationLink({ id, children }: { id: number; children: ReactNode }) {
  const href = `/conversations/${id}`;
  const isOpen = usePathname() === href;
  return (
    <Link
      href={href}
      aria-current={isOpen ? "page" : undefined}
      className={`flex items-center gap-3 rounded-xl p-2.5 hover:bg-surface ${isOpen ? "bg-surface" : ""}`}
    >
      {children}
    </Link>
  );
}
