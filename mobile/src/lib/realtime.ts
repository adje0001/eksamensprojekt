import { io, type Socket } from "socket.io-client";
import { API_URL } from "./api";

// Every event the API sends (api/src/realtime/realtime.gateway.ts). It only sends them to the
// participants of the conversation, so any event concerns this user.
export const REALTIME_EVENTS = [
  "conversation.created",
  "conversation.updated",
  "conversation.deleted",
  "message.created",
  "message.updated",
  "message.deleted",
];

// Opens the socket.io connection to the API with the JWT in auth.token.
// socket.io's path goes after the API's own path: https://<server>/api -> /api/socket.io/.
// The URL itself must not contain the path: socket.io would read it as a namespace.
export function connectRealtime(token: string): Socket {
  const [, origin, path] = API_URL.match(/^(https?:\/\/[^/]+)(.*)$/) ?? [];
  return io(origin, {
    path: `${path.replace(/\/$/, "")}/socket.io/`,
    auth: { token },
    transports: ["websocket"],
  });
}
