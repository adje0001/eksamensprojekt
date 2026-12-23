import { expect, test, type Page } from "@playwright/test";
import {
  createConversationViaApi,
  createUserViaApi,
  deleteUserViaApi,
  logInViaForm,
  newUser,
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

async function send(page: Page, text: string) {
  await page.getByLabel("Message").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(text)).toBeVisible();
}

test("9. a user starts a direct conversation, and the other person can read the message", async ({
  page,
  browser,
}) => {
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
  await expect(boPage.getByText(/Anna Jensen ·/)).toBeVisible();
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
  await expect(boPage.getByRole("button", { name: "Delete conversation" })).not.toBeVisible();
  await boContext.close();

  await logInViaForm(page, anna);
  await page.goto(`/conversations/${id}`);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete conversation" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText("No conversations yet.")).toBeVisible();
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

test("18. any participant can add people to a group, and the new person sees it", async ({ page, browser, request }) => {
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
  await expect(page.getByRole("heading", { name: "Add people" })).toHaveCount(0);
});
