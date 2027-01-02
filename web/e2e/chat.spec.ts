import { expect, test, type Page, type WebSocket } from "@playwright/test";
import {
  createConversationViaApi,
  createUserViaApi,
  deleteUserViaApi,
  logInViaForm,
  makeAdminViaDb,
  newUser,
  sendMessageViaApi,
  type TestUser,
} from "./helpers";

// Every test gets fresh users, deleted again afterwards. That also removes their memberships and
// messages. Conversations stay as empty rows (created_by is SET NULL), but nobody can open them.
let anna: TestUser;
let bo: TestUser;
let carl: TestUser;

test.beforeEach(async ({ request }) => {
  anna = newUser("Anna");
  bo = newUser("Bo");
  carl = newUser("Carl");
  for (const user of [anna, bo, carl]) await createUserViaApi(request, user);
});

test.afterEach(async ({ request }) => {
  for (const user of [anna, bo, carl]) await deleteUserViaApi(request, user);
});

// Searches by email, so other users with the same name in the database do not get in the way
async function addPerson(page: Page, user: TestUser) {
  await page.getByLabel("Find people").fill(user.email);
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: `Add ${user.firstName} ${user.lastName}` }).click();
}

// Rename, add people and delete are folded away under "Details"
const openDetails = (page: Page) => page.getByText("Details", { exact: true }).click();

async function send(page: Page, text: string) {
  await page.getByLabel("Message").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(text)).toBeVisible();
}

test("9. a user starts a direct conversation, and the other person can read the message", async ({ page, browser }) => {
  await logInViaForm(page, anna);
  await page.getByRole("link", { name: "New conversation" }).click();
  await addPerson(page, bo);
  await page.getByRole("button", { name: "Start conversation" }).click();

  await expect(page).toHaveURL(/\/conversations\/\d+$/);
  await expect(page.getByRole("heading", { name: "Bo Jensen" })).toBeVisible();
  await send(page, "Hej Bo!");

  // Bo, in his own browser context so the two cookies do not mix
  const boContext = await browser.newContext();
  const boPage = await boContext.newPage();
  await logInViaForm(boPage, bo);
  // A direct conversation shows the other person's name
  await boPage.getByRole("link", { name: /Anna Jensen/ }).click();
  await expect(boPage.getByText("Hej Bo!")).toBeVisible();
  const history = boPage.getByRole("list", { name: "Chat history" });
  await expect(history.getByText("Anna Jensen")).toBeVisible();
  await boContext.close();
});

test("10. a group needs a title, and its creator can rename it", async ({ page }) => {
  await logInViaForm(page, anna);
  await page.goto("/conversations/new");
  await addPerson(page, bo);
  await addPerson(page, carl);
  await page.getByLabel("Group title").fill("Friday bar");
  await page.getByRole("button", { name: "Create group" }).click();

  await expect(page.getByRole("heading", { name: "Friday bar" })).toBeVisible();
  await openDetails(page);
  await page.getByLabel("Group title").fill("Saturday bar");
  await page.getByRole("button", { name: "Rename" }).click();
  await expect(page.getByRole("heading", { name: "Saturday bar" })).toBeVisible();
});

test("11. a user can edit and delete their own message", async ({ page, request }) => {
  const id = await createConversationViaApi(request, anna, bo);
  await logInViaForm(page, anna);
  await page.goto(`/conversations/${id}`);
  await send(page, "Hej med dig");

  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Edit message").fill("Hej igen");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Hej igen")).toBeVisible();
  await expect(page.getByText("Hej med dig")).not.toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Hej igen")).not.toBeVisible();
  await expect(page.getByText("No messages yet. Say hello.")).toBeVisible();
});

test("12. only the creator can delete a conversation", async ({ page, browser, request }) => {
  const id = await createConversationViaApi(request, anna, bo);

  const boContext = await browser.newContext();
  const boPage = await boContext.newPage();
  await logInViaForm(boPage, bo);
  await boPage.goto(`/conversations/${id}`);
  await expect(boPage.getByText("No messages yet. Say hello.")).toBeVisible();
  await expect(boPage.getByRole("button", { name: "Delete conversation", includeHidden: true })).toHaveCount(0);
  await boContext.close();

  await logInViaForm(page, anna);
  await page.goto(`/conversations/${id}`);
  await openDetails(page);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete conversation" }).click();
  await expect(page).toHaveURL("/conversations");
  await expect(page.getByRole("heading", { name: "No conversations yet" })).toBeVisible();
});

test("13. a user outside the conversation gets not found (denied access)", async ({ page, request }) => {
  const id = await createConversationViaApi(request, anna, bo);
  await logInViaForm(page, carl);

  await page.goto(`/conversations/${id}`);
  await expect(page.getByText("This page could not be found.")).toBeVisible();
});

test("14. conversation pages need login (denied access)", async ({ page }) => {
  for (const path of ["/conversations/new", "/conversations/1"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/login");
  }
});

// Collects the page's socket.io connections (each page opens its own) and the packets each one
// receives, from the first packet on. "40" is the connect packet, "42[...]" an event.
type LiveSocket = { ws: WebSocket; frames: string[] };
function liveSockets(page: Page) {
  const sockets: LiveSocket[] = [];
  page.on("websocket", (ws) => {
    if (!ws.url().includes("/socket.io/")) return;
    const socket = { ws, frames: [] as string[] };
    sockets.push(socket);
    ws.on("framereceived", (frame) => socket.frames.push(String(frame.payload)));
  });
  return sockets;
}

// Waits until a socket opened after the first `before` ones has connected, so no event is sent
// before the page listens. Without `before`, an older page's socket could count.
// Wait for an open Socket.IO connection before sending an event.
async function connected(sockets: LiveSocket[]) {
  await expect
    .poll(() => sockets.some(({ ws, frames }) => !ws.isClosed() && frames.some((frame) => frame.startsWith("40"))))
    .toBe(true);
}

test("15. the other participant sees new, edited and deleted messages without reloading (realtime)", async ({
  page,
  browser,
  request,
}) => {
  const id = await createConversationViaApi(request, anna, bo);
  await logInViaForm(page, anna);
  await page.goto(`/conversations/${id}`);

  // Bo has the same conversation open in his own browser
  const boContext = await browser.newContext();
  const boPage = await boContext.newPage();
  const boSockets = liveSockets(boPage);
  await logInViaForm(boPage, bo);
  await boPage.goto(`/conversations/${id}`);
  await connected(boSockets);

  await send(page, "Hej Bo, realtime");
  await expect(boPage.getByText("Hej Bo, realtime")).toBeVisible({
    timeout: 2000,
  });

  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Edit message").fill("Rettet besked");
  await page.getByRole("button", { name: "Save" }).click();
  // The 2 seconds count from when the edit is done, as Anna sees it
  await expect(page.getByText("Rettet besked")).toBeVisible();
  await expect(boPage.getByText("Rettet besked")).toBeVisible({
    timeout: 2000,
  });

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Rettet besked")).not.toBeVisible();
  await expect(boPage.getByText("Rettet besked")).not.toBeVisible({
    timeout: 2000,
  });

  await boContext.close();
});

test("16. a user outside the conversation receives nothing (realtime, denied access)", async ({
  page,
  browser,
  request,
}) => {
  const id = await createConversationViaApi(request, anna, bo);
  await logInViaForm(page, anna);
  await page.goto(`/conversations/${id}`);

  // Carl listens for realtime events on his own conversation overview.
  const carlContext = await browser.newContext();
  const carlPage = await carlContext.newPage();
  const carlSockets = liveSockets(carlPage);
  await logInViaForm(carlPage, carl);
  await connected(carlSockets);

  await send(page, "Kun til Bo");
  await page.waitForTimeout(1000);

  // socket.io events arrive as "42[...]". Pings ("2") are fine
  expect(carlSockets.flatMap((socket) => socket.frames).filter((frame) => frame.startsWith("42"))).toEqual([]);
  await carlContext.close();
});

test("17. leaving the conversation overview closes the realtime connection", async ({ page }) => {
  const sockets = liveSockets(page);
  await logInViaForm(page, anna);
  await expect(page).toHaveURL("/conversations");
  await connected(sockets);

  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page).toHaveURL("/profile");
  await expect.poll(() => sockets.every(({ ws }) => ws.isClosed())).toBe(true);
});

test("18. any participant can add people to a group, and the new person sees it", async ({
  page,
  browser,
  request,
}) => {
  const dina = newUser("Dina");
  await createUserViaApi(request, dina);
  try {
    await logInViaForm(page, anna);
    await page.goto("/conversations/new");
    await addPerson(page, bo);
    await addPerson(page, carl);
    await page.getByLabel("Group title").fill("Book club");
    await page.getByRole("button", { name: "Create group" }).click();
    await expect(page.getByRole("heading", { name: "Book club" })).toBeVisible();

    // Bo is a participant, not the creator, and can still add Dina
    const boContext = await browser.newContext();
    const boPage = await boContext.newPage();
    await logInViaForm(boPage, bo);
    await boPage.getByRole("link", { name: /Book club/ }).click();
    await openDetails(boPage);
    await expect(boPage.getByText("Only the person who created the group can rename it.")).toBeVisible();
    await expect(boPage.getByRole("button", { name: "Rename" })).toHaveCount(0);
    await addPerson(boPage, dina);
    await boPage.getByRole("button", { name: "Add to group" }).click();
    await expect(boPage.getByText("1 person added")).toBeVisible();
    await expect(boPage.getByText(/People: .*Dina Jensen/)).toBeVisible();
    await boContext.close();

    // Dina has the group in her list
    const dinaContext = await browser.newContext();
    const dinaPage = await dinaContext.newPage();
    await logInViaForm(dinaPage, dina);
    await expect(dinaPage.getByRole("link", { name: /Book club/ })).toBeVisible();
    await dinaContext.close();
  } finally {
    await deleteUserViaApi(request, dina);
  }
});

test("19. a direct conversation has no Add people form", async ({ page, request }) => {
  const id = await createConversationViaApi(request, anna, bo);
  await logInViaForm(page, anna);
  await page.goto(`/conversations/${id}`);

  await expect(page.getByRole("heading", { name: "Bo Jensen" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Add people", includeHidden: true })).toHaveCount(0);
});

test("20. a normal user sees no moderation buttons", async ({ page, request }) => {
  // Bo created the conversation and wrote the message, so Anna may delete neither
  const id = await createConversationViaApi(request, bo, anna);
  const text = await sendMessageViaApi(request, bo, id, "Hello from Bo");
  await logInViaForm(page, anna);
  await page.goto(`/conversations/${id}`);

  await expect(page.getByText(text)).toBeVisible();
  await expect(page.getByRole("button", { name: /moderator/, includeHidden: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete conversation", includeHidden: true })).toHaveCount(0);
});

test("21. an admin can delete someone else's message and conversation", async ({ page, request }) => {
  const admin = newUser("Admin");
  await createUserViaApi(request, admin);
  try {
    makeAdminViaDb(admin);
    const id = await createConversationViaApi(request, bo, admin);
    const text = await sendMessageViaApi(request, bo, id, "Something rude");
    await logInViaForm(page, admin);
    await page.goto(`/conversations/${id}`);

    page.on("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Delete (moderator)" }).click();
    await expect(page.getByText(text)).toHaveCount(0);

    await openDetails(page);
    await page.getByRole("button", { name: "Delete conversation (moderator)" }).click();
    await expect(page).toHaveURL("/conversations");
  } finally {
    await deleteUserViaApi(request, admin);
  }
});

test("22. a long conversation opens at the newest message, and Enter sends", async ({ page, request }) => {
  const id = await createConversationViaApi(request, anna, bo);
  await sendMessageViaApi(request, bo, id, "The oldest message");
  await sendMessageViaApi(request, bo, id, "A tall message\n".repeat(60));
  await sendMessageViaApi(request, bo, id, "The newest message");
  await logInViaForm(page, anna);
  await page.goto(`/conversations/${id}`);

  await expect(page.getByText("The newest message")).toBeInViewport();
  await expect(page.getByText("The oldest message")).not.toBeInViewport();

  const input = page.getByLabel("Message");
  await expect(input).toBeInViewport();
  await input.fill("First line");
  await input.press("Shift+Enter");
  await input.pressSequentially("Second line");
  await expect(input).toHaveValue("First line\nSecond line");
  await input.press("Enter");

  await expect(page.getByRole("listitem").filter({ hasText: "Second line" })).toBeInViewport();
  await expect(input).toHaveValue("");
});

test("23. a wide screen shows the list next to the chat, a narrow one shows one at a time", async ({
  page,
  request,
}) => {
  const withBo = await createConversationViaApi(request, anna, bo);
  await createConversationViaApi(request, anna, carl);
  await logInViaForm(page, anna);

  const list = page.getByRole("list", { name: "Conversations" });
  await list.getByRole("link", { name: /Bo Jensen/ }).click();
  await expect(page.getByRole("heading", { name: "Bo Jensen" })).toBeVisible();
  await list.getByRole("link", { name: /Carl Jensen/ }).click();
  await expect(page.getByRole("heading", { name: "Carl Jensen" })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto(`/conversations/${withBo}`);
  await expect(page.getByRole("heading", { name: "Bo Jensen" })).toBeVisible();
  await expect(list).toBeHidden();
  await page.getByRole("link", { name: "Back to conversations" }).click();
  await expect(list).toBeVisible();
});

test("24. messages in a row from one person show the name once", async ({ page, request }) => {
  const id = await createConversationViaApi(request, anna, bo);
  await sendMessageViaApi(request, bo, id, "First");
  await sendMessageViaApi(request, bo, id, "Second");
  await logInViaForm(page, anna);
  await page.goto(`/conversations/${id}`);

  const history = page.getByRole("list", { name: "Chat history" });
  await expect(history.getByText("Second")).toBeVisible();
  await expect(history.getByText("Bo Jensen")).toHaveCount(1);
});
