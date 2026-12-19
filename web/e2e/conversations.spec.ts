import { expect, test } from "@playwright/test";
import {
  API_URL,
  createUserViaApi,
  deleteUserViaApi,
  logInViaForm,
  newUser,
} from "./helpers";

test.describe("conversations", () => {
  test("a logged-in user without conversations sees the empty state", async ({
    page,
    request,
  }) => {
    const user = newUser();
    await createUserViaApi(request, user);

    try {
      await logInViaForm(page, user);

      await page.getByRole("link", { name: "View conversations" }).click();

      await expect(page).toHaveURL("/conversations");
      await expect(
        page.getByRole("heading", {
          name: "Conversations",
          level: 1,
        }),
      ).toBeVisible();

      await expect(
        page.getByRole("heading", {
          name: "No conversations yet",
        }),
      ).toBeVisible();

      await expect(
        page.getByText("Your conversations will appear here."),
      ).toBeVisible();
    } finally {
      await deleteUserViaApi(request, user);
    }
  });

  test("a logged-in user sees their group conversation", async ({
    page,
    request,
  }) => {
    const owner = newUser("Olivia");
    const participantOne = newUser("Peter");
    const participantTwo = newUser("Sofie");

    const createdParticipantOne = await createUserViaApi(
      request,
      participantOne,
    );
    const createdParticipantTwo = await createUserViaApi(
      request,
      participantTwo,
    );
    await createUserViaApi(request, owner);

    let accessToken: string | undefined;
    let conversationId: number | undefined;

    try {
      const loginResponse = await request.post(`${API_URL}/auth/login`, {
        data: {
          email: owner.email,
          password: owner.password,
        },
      });

      expect(loginResponse.ok()).toBeTruthy();

      ({ accessToken } = await loginResponse.json());

      const createResponse = await request.post(`${API_URL}/conversations`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        data: {
          title: "Eksamensgruppen",
          isGroup: true,
          participantIds: [createdParticipantOne.id, createdParticipantTwo.id],
        },
      });

      expect(createResponse.status()).toBe(201);

      const conversation = await createResponse.json();
      conversationId = conversation.id;

      await logInViaForm(page, owner);
      await page.goto("/conversations");

      await expect(
        page.getByRole("heading", {
          name: "Eksamensgruppen",
        }),
      ).toBeVisible();

      await expect(
        page.getByText("Group conversation", { exact: true }),
      ).toBeVisible();
    } finally {
      if (accessToken && conversationId) {
        await request.delete(`${API_URL}/conversations/${conversationId}`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });
      }

      await deleteUserViaApi(request, owner);
      await deleteUserViaApi(request, participantOne);
      await deleteUserViaApi(request, participantTwo);
    }
  });
});
