import { Alert } from "react-native";
import { act, fireEvent, screen } from "expo-router/testing-library";
import { ada, alan, apiReplies, apiRequests, grace, loggedInAsAda } from "@/testing/app";

const adaPublic = { id: ada.id, firstName: ada.firstName, lastName: ada.lastName };
const direct = {
  id: 5,
  title: null,
  isGroup: false,
  createdById: 1,
  createdAt: "2026-12-01T10:00:00Z",
  participants: [adaPublic, alan],
};
const group = {
  id: 6,
  title: "Study group",
  isGroup: true,
  createdById: 2,
  createdAt: "2026-12-01T10:00:00Z",
  participants: [adaPublic, alan, grace],
};
const myGroup = { ...group, createdById: 1 };

const message = (id: string, senderId: number | null, body: string) => ({
  id,
  conversationId: 6,
  senderId,
  body,
  createdAt: "2026-12-01T10:00:00Z",
});

// Press "Delete" in the confirm dialog
function confirmAlerts() {
  jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.style === "destructive")?.onPress?.();
  });
}

// Logged in as Ada, then open conversation 6 with these messages
async function openGroup(conversation = group, messages = [message("1", 2, "Hi Ada"), message("2", 1, "Hi Alan")]) {
  apiReplies("GET /conversations/6", 200, conversation);
  apiReplies("GET /conversations/6/messages", 200, messages);
  apiReplies("GET /users/2", 200, alan);
  await loggedInAsAda([conversation]);
  await fireEvent.press(await screen.findByText(conversation.title));
  await screen.findByLabelText("Message");
}

// Opens "Details" from the header of the open conversation
async function openDetails(conversation = group) {
  await openGroup(conversation);
  await fireEvent.press(screen.getByText("Details"));
  await screen.findByText("People");
}

// Hold a message down and press this button in the menu that opens
async function holdAndPress(messageText: string, buttonText: string) {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  await fireEvent(screen.getByText(messageText), "longPress");
  const buttons = alert.mock.lastCall?.[2];
  await act(async () => buttons?.find((button) => button.text === buttonText)?.onPress?.());
}

describe("conversation list", () => {
  it("lists the user's conversations", async () => {
    await loggedInAsAda([direct, group]);

    // A direct conversation shows the other person, a group its title
    expect(await screen.findByText("Alan Turing")).toBeOnTheScreen();
    expect(screen.getByText("Study group")).toBeOnTheScreen();
  });

  it("shows Deleted user when the other person deleted their account", async () => {
    await loggedInAsAda([{ ...direct, participants: [adaPublic] }]);

    expect(await screen.findByText("Deleted user")).toBeOnTheScreen();
  });

  it("says so when there are none", async () => {
    await loggedInAsAda([]);

    expect(await screen.findByText("No conversations yet.")).toBeOnTheScreen();
  });
});

describe("new conversation", () => {
  async function searchAndAdd(...users: (typeof alan)[]) {
    await loggedInAsAda();
    await fireEvent.press(await screen.findByLabelText("New conversation"));
    // Ada is in the results too, but she is the creator, so the screen hides her
    apiReplies("GET /users?search=a", 200, [ada, ...users]);
    await fireEvent.changeText(await screen.findByLabelText("Find people"), "a");
    await fireEvent.press(screen.getByRole("button", { name: "Search" }));
    for (const user of users) {
      await fireEvent.press(await screen.findByLabelText(`Add ${user.firstName} ${user.lastName}`));
    }
    expect(screen.queryByLabelText("Add Ada Lovelace")).toBeNull();
  }

  it("starts a direct conversation and opens it", async () => {
    await searchAndAdd(alan);
    apiReplies("POST /conversations", 201, direct);
    apiReplies("GET /conversations/5", 200, direct);
    apiReplies("GET /conversations/5/messages", 200, []);

    await fireEvent.press(screen.getByRole("button", { name: "Start conversation" }));

    expect(await screen.findByText("No messages yet. Say hello.")).toBeOnTheScreen();
    expect(apiRequests("POST /conversations")[0].body).toEqual({ isGroup: false, participantIds: [2] });
  });

  it("creates a group with a title", async () => {
    await searchAndAdd(alan, grace);
    apiReplies("POST /conversations", 201, myGroup);
    apiReplies("GET /conversations/6", 200, myGroup);
    apiReplies("GET /conversations/6/messages", 200, []);

    await fireEvent.changeText(screen.getByLabelText("Group title"), "Study group");
    await fireEvent.press(screen.getByRole("button", { name: "Create group" }));

    expect(await screen.findByText("No messages yet. Say hello.")).toBeOnTheScreen();
    expect(apiRequests("POST /conversations")[0].body).toEqual({
      isGroup: true,
      participantIds: [2, 3],
      title: "Study group",
    });
  });

  it("shows the API's error when a group has no title", async () => {
    await searchAndAdd(alan, grace);
    apiReplies("POST /conversations", 400, { message: ["title should not be empty"] });

    await fireEvent.press(screen.getByRole("button", { name: "Create group" }));

    expect(await screen.findByText("title should not be empty")).toBeOnTheScreen();
  });
});

describe("conversation", () => {
  it("shows the messages with the sender's name", async () => {
    await openGroup();

    expect(screen.getByText("Hi Ada")).toBeOnTheScreen();
    expect(screen.getByText("Alan Turing")).toBeOnTheScreen();
    expect(screen.getByLabelText(/^You, .*: Hi Alan$/)).toBeOnTheScreen();
  });

  it("shows the name once for messages in a row from the same person", async () => {
    await openGroup(group, [message("1", 2, "Hi Ada"), message("2", 2, "Are you there?")]);

    expect(screen.getByText("Are you there?")).toBeOnTheScreen();
    expect(screen.getAllByText("Alan Turing")).toHaveLength(1);
  });

  it("shows the API's error when the user is not a participant", async () => {
    apiReplies("GET /conversations/6", 404, { message: "Conversation 6 not found" });
    apiReplies("GET /conversations/6/messages", 404, { message: "Conversation not found" });
    await loggedInAsAda([group]);

    await fireEvent.press(await screen.findByText("Study group"));

    expect(await screen.findByText("Conversation 6 not found")).toBeOnTheScreen();
  });

  it("sends a message and shows it", async () => {
    await openGroup();
    apiReplies("POST /conversations/6/messages", 201, message("3", 1, "How are you?"));
    apiReplies("GET /conversations/6/messages", 200, [message("1", 2, "Hi Ada"), message("3", 1, "How are you?")]);

    await fireEvent.changeText(screen.getByLabelText("Message"), "How are you?");
    await fireEvent.press(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("How are you?")).toBeOnTheScreen();
    expect(apiRequests("POST /conversations/6/messages")[0].body).toEqual({ body: "How are you?" });
    expect(screen.getByLabelText("Message")).toHaveDisplayValue("");
  });

  it("keeps the text when sending fails", async () => {
    await openGroup();
    apiReplies("POST /conversations/6/messages", 400, {
      message: ["body must be shorter than or equal to 10000 characters"],
    });

    await fireEvent.changeText(screen.getByLabelText("Message"), "Too long");
    await fireEvent.press(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("body must be shorter than or equal to 10000 characters")).toBeOnTheScreen();
    expect(screen.getByLabelText("Message")).toHaveDisplayValue("Too long");
  });

  it("edits the user's own message", async () => {
    await openGroup();
    apiReplies("PATCH /conversations/6/messages/2", 200, message("2", 1, "Hi Alan!"));
    apiReplies("GET /conversations/6/messages", 200, [message("1", 2, "Hi Ada"), message("2", 1, "Hi Alan!")]);

    await fireEvent.changeText(screen.getByLabelText("Message"), "Half-written");
    await holdAndPress("Hi Alan", "Edit");
    await fireEvent.changeText(screen.getByLabelText("Edit message"), "Hi Alan!");
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Hi Alan!")).toBeOnTheScreen();
    expect(apiRequests("PATCH /conversations/6/messages/2")[0].body).toEqual({ body: "Hi Alan!" });
    // What the user was writing before is still there
    expect(screen.getByLabelText("Message")).toHaveDisplayValue("Half-written");
  });

  it("deletes the user's own message", async () => {
    await openGroup();
    apiReplies("DELETE /conversations/6/messages/2", 204);
    apiReplies("GET /conversations/6/messages", 200, [message("1", 2, "Hi Ada")]);

    await holdAndPress("Hi Alan", "Delete");

    expect(await screen.findByText("Hi Ada")).toBeOnTheScreen();
    expect(screen.queryByText("Hi Alan")).toBeNull();
  });

  it("only lets the sender edit or delete a message", async () => {
    await openGroup(group, [message("1", 2, "Hi Ada")]);

    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    alert.mockClear();
    await fireEvent(screen.getByText("Hi Ada"), "longPress");

    expect(alert).not.toHaveBeenCalled();
  });

  it("only lets the creator rename or delete the conversation", async () => {
    await openDetails();

    expect(screen.getByText("Only the person who created the group can rename it.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Rename" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete conversation" })).toBeNull();
  });

  it("lets the creator rename the group", async () => {
    await openDetails(myGroup);
    apiReplies("PATCH /conversations/6", 200, { ...myGroup, title: "Exam group" });

    await fireEvent.changeText(screen.getByLabelText("Group title"), "Exam group");
    await fireEvent.press(screen.getByRole("button", { name: "Rename" }));

    expect(await screen.findByText("Title saved")).toBeOnTheScreen();
    expect(apiRequests("PATCH /conversations/6")[0].body).toEqual({ title: "Exam group" });
  });

  it("lets the creator delete the conversation and goes back to the list", async () => {
    await openDetails(myGroup);
    confirmAlerts();
    apiReplies("DELETE /conversations/6", 204);
    apiReplies("GET /conversations", 200, []);

    await fireEvent.press(screen.getByRole("button", { name: "Delete conversation" }));

    expect(await screen.findByText("No conversations yet.")).toBeOnTheScreen();
  });
});

describe("details", () => {
  it("shows the people in a direct conversation, but nothing that only groups have", async () => {
    apiReplies("GET /conversations/5", 200, direct);
    apiReplies("GET /conversations/5/messages", 200, []);
    await loggedInAsAda([direct]);
    await fireEvent.press(await screen.findByText("Alan Turing"));
    await fireEvent.press(await screen.findByText("Details"));

    expect(await screen.findByText("People")).toBeOnTheScreen();
    expect(screen.getByText("You")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Delete conversation" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Add people" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Rename" })).toBeNull();
  });

  it("opens in a direct conversation someone else started, without the delete button", async () => {
    const fromAlan = { ...direct, createdById: 2 };
    apiReplies("GET /conversations/5", 200, fromAlan);
    apiReplies("GET /conversations/5/messages", 200, []);
    await loggedInAsAda([fromAlan]);
    await fireEvent.press(await screen.findByText("Alan Turing"));
    await fireEvent.press(await screen.findByText("Details"));

    expect(await screen.findByText("You")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Delete conversation" })).toBeNull();
  });
});

describe("add people to a group", () => {
  const katherine = { id: 4, firstName: "Katherine", lastName: "Johnson" };

  async function openAddPeople() {
    await openDetails();
    await fireEvent.press(screen.getByRole("button", { name: "Add people" }));
    // People already in the group (Ada, Alan, Grace) are hidden from the search
    apiReplies("GET /users?search=a", 200, [ada, alan, grace, katherine]);
    await fireEvent.changeText(await screen.findByLabelText("Find people"), "a");
    await fireEvent.press(screen.getByRole("button", { name: "Search" }));
    await fireEvent.press(await screen.findByLabelText("Add Katherine Johnson"));
  }

  it("lists the people in a group", async () => {
    await openDetails();

    for (const name of ["You", "Alan Turing", "Grace Hopper"]) expect(screen.getByText(name)).toBeOnTheScreen();
  });

  it("lets any participant add someone, then goes back to the details", async () => {
    await openAddPeople();
    expect(screen.queryByLabelText("Add Alan Turing")).toBeNull();
    apiReplies("POST /conversations/6/participants", 201, group);

    await fireEvent.press(screen.getByRole("button", { name: "Add to group" }));

    expect(apiRequests("POST /conversations/6/participants")[0].body).toEqual({ userIds: [4] });
    expect(await screen.findByRole("button", { name: "Add people" })).toBeOnTheScreen();
  });

  it("shows the API's error and stays on the screen", async () => {
    await openAddPeople();
    apiReplies("POST /conversations/6/participants", 409, {
      message: "One or more users are already in the conversation",
    });

    await fireEvent.press(screen.getByRole("button", { name: "Add to group" }));

    expect(await screen.findByText("One or more users are already in the conversation")).toBeOnTheScreen();
  });
});
