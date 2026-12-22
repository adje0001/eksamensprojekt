import { fireEvent, screen } from "expo-router/testing-library";
import { ada, apiReplies, apiRequests, loggedInAsAda, renderApp, storedToken } from "@/testing/app";

// What the API answers with 429 (api/src/auth/rate-limit.guard.ts)
const TOO_MANY = "Too many attempts. Please wait a minute and try again.";

describe("login", () => {
  it("logs in, keeps the token and shows the start screen", async () => {
    await renderApp();
    apiReplies("POST /auth/login", 201, { accessToken: "jwt-123" });
    apiReplies("GET /users/me", 200, ada);
    apiReplies("GET /conversations", 200, []);

    await fireEvent.changeText(screen.getByLabelText("Email"), "ada@example.com");
    await fireEvent.changeText(screen.getByLabelText("Password"), "secret123");
    await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByText("Logged in as Ada Lovelace")).toBeOnTheScreen();
    expect(apiRequests("POST /auth/login")[0].body).toEqual({ email: "ada@example.com", password: "secret123" });
    expect(apiRequests("GET /users/me")[0].headers.Authorization).toBe("Bearer jwt-123");
    expect(await storedToken()).toBe("jwt-123");
  });

  it("shows the API's error on a wrong password and stays logged out", async () => {
    await renderApp();
    apiReplies("POST /auth/login", 401, { message: "Invalid email or password" });

    await fireEvent.changeText(screen.getByLabelText("Email"), "ada@example.com");
    await fireEvent.changeText(screen.getByLabelText("Password"), "wrong");
    await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByText("Invalid email or password")).toBeOnTheScreen();
    expect(await storedToken()).toBeNull();
  });

  it("shows the rate limit message after too many attempts", async () => {
    await renderApp();
    apiReplies("POST /auth/login", 429, { message: TOO_MANY });

    await fireEvent.changeText(screen.getByLabelText("Email"), "ada@example.com");
    await fireEvent.changeText(screen.getByLabelText("Password"), "secret123");
    await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByText(TOO_MANY)).toBeOnTheScreen();
    expect(await storedToken()).toBeNull();
  });

  it("shows an error when the API cannot be reached, and can try again", async () => {
    await renderApp();
    jest.mocked(fetch).mockRejectedValueOnce(new TypeError("Network request failed"));

    await fireEvent.changeText(screen.getByLabelText("Email"), "ada@example.com");
    await fireEvent.changeText(screen.getByLabelText("Password"), "secret123");
    await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByText("Could not connect to the server")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Log in" })).toBeEnabled();
    expect(await storedToken()).toBeNull();
  });
});

describe("signup", () => {
  async function fillSignup() {
    await renderApp();
    await fireEvent.press(screen.getByText("No account? Sign up"));
    await fireEvent.changeText(await screen.findByLabelText("First name"), "Ada");
    await fireEvent.changeText(screen.getByLabelText("Last name"), "Lovelace");
    await fireEvent.changeText(screen.getByLabelText("Email"), "ada@example.com");
    await fireEvent.changeText(screen.getByLabelText("Password"), "secret123");
    await fireEvent.changeText(screen.getByLabelText("Confirm password"), "secret123");
  }

  it("creates the account and goes to login", async () => {
    await fillSignup();
    apiReplies("POST /auth/signup", 201, { id: 1, firstName: "Ada", lastName: "Lovelace" });

    await fireEvent.press(screen.getByRole("button", { name: "Sign up" }));

    expect(await screen.findByText("Account created. Log in.")).toBeOnTheScreen();
    expect(apiRequests("POST /auth/signup")[0].body).toEqual({
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
      password: "secret123",
      confirmPassword: "secret123",
    });
  });

  it("shows the API's validation errors", async () => {
    await fillSignup();
    apiReplies("POST /auth/signup", 409, { message: "Email is already registered" });

    await fireEvent.press(screen.getByRole("button", { name: "Sign up" }));

    expect(await screen.findByText("Email is already registered")).toBeOnTheScreen();
  });

  it("shows the rate limit message after too many attempts", async () => {
    await fillSignup();
    apiReplies("POST /auth/signup", 429, { message: TOO_MANY });

    await fireEvent.press(screen.getByRole("button", { name: "Sign up" }));

    expect(await screen.findByText(TOO_MANY)).toBeOnTheScreen();
  });
});

describe("protected screens", () => {
  it("shows login, not the start screen, without a token", async () => {
    await renderApp();

    expect(screen.getByRole("button", { name: "Log in" })).toBeOnTheScreen();
    expect(screen.queryByText(/Logged in as/)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("logs out when the API rejects the stored token", async () => {
    apiReplies("GET /users/me", 401, { message: "Unauthorized" });
    apiReplies("GET /conversations", 401, { message: "Unauthorized" });
    await renderApp({ token: "expired" });

    expect(await screen.findByRole("button", { name: "Log in" })).toBeOnTheScreen();
    expect(await storedToken()).toBeNull();
  });

  it("logs out and forgets the token", async () => {
    await loggedInAsAda();
    await screen.findByText("Logged in as Ada Lovelace");
    await fireEvent.press(screen.getByText("Profile"));

    await fireEvent.press(await screen.findByRole("button", { name: "Log out" }));

    expect(await screen.findByRole("button", { name: "Log in" })).toBeOnTheScreen();
    expect(await storedToken()).toBeNull();
  });
});
