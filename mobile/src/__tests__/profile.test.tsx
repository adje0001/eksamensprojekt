import { Alert } from "react-native";
import { fireEvent, screen } from "expo-router/testing-library";
import { ada, apiReplies, apiRequest, renderApp, storedToken } from "@/testing/app";

// Logged in on the start screen, then open the profile (GET /users/me twice)
async function openProfile() {
  apiReplies(200, ada);
  apiReplies(200, ada);
  await renderApp({ token: "jwt-123" });
  await fireEvent.press(await screen.findByText("Edit profile"));
  expect(await screen.findByDisplayValue("Lovelace")).toBeOnTheScreen();
}

// Press "Delete" in the confirm dialog
function confirmAlerts() {
  jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.style === "destructive")?.onPress?.();
  });
}

describe("profile", () => {
  it("saves changes", async () => {
    await openProfile();
    apiReplies(200, { ...ada, lastName: "King" });

    await fireEvent.changeText(screen.getByLabelText("Last name"), "King");
    await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Profile saved")).toBeOnTheScreen();
    expect(apiRequest(2)).toMatchObject({
      method: "PATCH",
      body: { firstName: "Ada", lastName: "King", email: "ada@example.com" },
    });
  });

  it("shows the API's error when the email is taken", async () => {
    await openProfile();
    apiReplies(409, { message: "Email is already registered" });

    await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Email is already registered")).toBeOnTheScreen();
  });

  it("logs out when the token has expired", async () => {
    await openProfile();
    apiReplies(401, { message: "Unauthorized" });

    await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("button", { name: "Log in" })).toBeOnTheScreen();
    expect(await storedToken()).toBeNull();
  });

  it("deletes the account and logs out", async () => {
    await openProfile();
    confirmAlerts();
    apiReplies(204);

    await fireEvent.press(screen.getByRole("button", { name: "Delete account" }));

    expect(await screen.findByRole("button", { name: "Log in" })).toBeOnTheScreen();
    expect(apiRequest(2).method).toBe("DELETE");
    expect(await storedToken()).toBeNull();
  });

  it("stays logged in when deleting fails", async () => {
    await openProfile();
    confirmAlerts();
    apiReplies(500, { message: "Internal server error" });

    await fireEvent.press(screen.getByRole("button", { name: "Delete account" }));

    expect(await screen.findByText("Internal server error")).toBeOnTheScreen();
    expect(await storedToken()).toBe("jwt-123");
  });
});
