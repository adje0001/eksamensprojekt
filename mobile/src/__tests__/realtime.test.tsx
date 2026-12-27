import { fireEvent, screen } from "expo-router/testing-library";
import { ada, alan, apiReplies, loggedInAsAda, openSockets, renderApp, serverSends } from "@/testing/app";

const adaPublic = { id: ada.id, firstName: ada.firstName, lastName: ada.lastName };
const direct = {
  id: 5,
  title: null,
  isGroup: false,
  createdById: 2,
  createdAt: "2026-12-01T10:00:00Z",
  participants: [adaPublic, alan],
};
const message = (id: string, body: string) => ({
  id,
  conversationId: 5,
  senderId: 2,
  body,
  createdAt: "2026-12-01T10:00:00Z",
});

describe("realtime", () => {
  it("does not connect when logged out", async () => {
    await renderApp();
    await screen.findByRole("button", { name: "Log in" });
    expect(openSockets()).toHaveLength(0);
  });

  it("connects with the token in auth.token after login", async () => {
    await loggedInAsAda();
    await screen.findByText("Logged in as Ada Lovelace");

    expect(openSockets()).toHaveLength(1);
    expect(openSockets()[0].options.auth).toEqual({ token: "jwt-123" });
    expect(openSockets()[0].options.path).toBe("/socket.io/");
  });

  it("shows a new conversation on the list without pulling to refresh", async () => {
    await loggedInAsAda([]);
    await screen.findByText("No conversations yet.");

    apiReplies("GET /conversations", 200, [direct]);
    await serverSends("conversation.created", direct);

    expect(await screen.findByText("Alan Turing")).toBeOnTheScreen();
  });

  it("shows new, edited and deleted messages in the open conversation", async () => {
    apiReplies("GET /conversations/5", 200, direct);
    apiReplies("GET /conversations/5/messages", 200, []);
    apiReplies("GET /users/2", 200, alan);
    await loggedInAsAda([direct]);
    await fireEvent.press(await screen.findByText("Alan Turing"));
    await screen.findByLabelText("Message");

    apiReplies("GET /conversations/5/messages", 200, [message("1", "Hi Ada")]);
    await serverSends("message.created", message("1", "Hi Ada"));
    expect(await screen.findByText("Hi Ada")).toBeOnTheScreen();

    apiReplies("GET /conversations/5/messages", 200, [message("1", "Hi again")]);
    await serverSends("message.updated", message("1", "Hi again"));
    expect(await screen.findByText("Hi again")).toBeOnTheScreen();

    apiReplies("GET /conversations/5/messages", 200, []);
    await serverSends("message.deleted", { id: "1", conversationId: 5 });
    await screen.findByLabelText("Message");
    expect(screen.queryByText("Hi again")).toBeNull();
  });

  it("loads the list again when socket.io reconnects, because events in between are lost", async () => {
    await loggedInAsAda([]);
    await screen.findByText("No conversations yet.");

    apiReplies("GET /conversations", 200, [direct]);
    await serverSends("connect", undefined);

    expect(await screen.findByText("Alan Turing")).toBeOnTheScreen();
  });

  it("disconnects on logout, so the device receives nothing, and reconnects with the new token after login", async () => {
    await loggedInAsAda();
    await screen.findByText("Logged in as Ada Lovelace");
    await fireEvent.press(screen.getByText("Profile"));
    await fireEvent.press(await screen.findByRole("button", { name: "Log out" }));
    await screen.findByRole("button", { name: "Log in" });

    expect(openSockets()).toHaveLength(0);

    apiReplies("POST /auth/login", 200, { accessToken: "jwt-new" });
    await fireEvent.changeText(screen.getByLabelText("Email"), "ada@example.com");
    await fireEvent.changeText(screen.getByLabelText("Password"), "secret123");
    await fireEvent.press(screen.getByRole("button", { name: "Log in" }));
    await screen.findByText("Logged in as Ada Lovelace");

    expect(openSockets()).toHaveLength(1);
    expect(openSockets()[0].options.auth).toEqual({ token: "jwt-new" });
  });
});
