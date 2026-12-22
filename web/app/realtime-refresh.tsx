"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { io } from "socket.io-client";

// Every event the API sends (api/src/realtime/realtime.gateway.ts). It only sends them to the
// participants of the conversation, so any event concerns this user.
const EVENTS = [
  "conversation.created",
  "conversation.updated",
  "conversation.deleted",
  "message.created",
  "message.updated",
  "message.deleted",
];

// Listens for realtime events from the API and reloads the page's data from the server.
// It only listens: every change still goes through the HTTP routes (Server Actions).
// The browser sends the httpOnly token cookie with the socket handshake, so no token is needed here.
//
// apiUrl is the API's address as the browser sees it: "/api" in production (Caddy, same origin).
// Without it (local development) the browser connects straight to the API on port 3000.
export function RealtimeRefresh({ apiUrl }: { apiUrl: string | null }) {
  const router = useRouter();

  useEffect(() => {
    const url = new URL(apiUrl ?? `${location.protocol}//${location.hostname}:3000`, location.href);
    const socket = io(url.origin, {
      path: `${url.pathname.replace(/\/$/, "")}/socket.io/`,
      transports: ["websocket"],
    });
    for (const event of EVENTS) socket.on(event, () => router.refresh());
    // Events sent while the connection was down (network, laptop asleep) are lost, so load again
    socket.io.on("reconnect", () => router.refresh());

    // Leaving the page or logging out closes the connection
    return () => {
      socket.disconnect();
    };
  }, [apiUrl, router]);

  return null;
}
