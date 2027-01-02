# Requirements Specification: Chat App

Status: updated 29 December 2026 against `main` (commit `3dc8d9b`).

**How this document came about.** The scope was first set with MoSCoW in `CLAUDE.md` on 25 November 2026. The user stories below were written down on 16 December, after several of them had already been built. The status and evidence below were checked against the code and tests on `main` on 29 December.

## 1. Purpose and users

A chat app in the style of Messenger. People create an account, find each other and write together in 1:1 or group conversations.

| Role | Description |
| --- | --- |
| Visitor | Not logged in. Can only sign up and log in |
| User | Logged in. Can chat and manage their own account |
| Creator | The user who created a conversation. Can rename the group and delete the conversation |
| Admin | A user with the role `admin`. Can delete any message and any conversation (moderation). Only made with SQL, never through the API |

## 2. Overview

A story is only done when a user can do it, not when the endpoint exists.

| ID | Story | MoSCoW | API | Web | Mobile |
| --- | --- | --- | --- | --- | --- |
| US-01 | Sign up | Must | Done | Done | Done |
| US-02 | Log in | Must | Done | Done | Done |
| US-03 | Log out | Must | n/a | Done | Done |
| US-04 | View and edit my profile | Must | Done | Done | Done |
| US-05 | Delete my account | Must | Done | Done | Done |
| US-06 | Find other users | Must | Done | Done | Done |
| US-07 | Start a 1:1 conversation | Must | Done | Done | Done |
| US-08 | Create a group | Must | Done | Done | Done |
| US-09 | See my conversations | Must | Done | Done | Done |
| US-10 | Read a conversation | Must | Done | Done | Done |
| US-11 | Send a message | Must | Done | Done | Done |
| US-12 | Receive messages in real time | Must | Done | Done | Done |
| US-13 | Edit and delete my own messages | Should | Done | Done | Done |
| US-14 | Rename or delete a group I created | Should | Done | Done | Done |
| US-15 | Invite someone to an existing group | Should | Done | Done | Done |
| US-16 | Chat from my phone | Must (raised from Should on 16 December) | n/a | n/a | Done, shown in Expo Go |
| US-17 | Typing indicator, images, push notifications | Could | To do | To do | To do |

**Won't have this time:** a browser version of the Expo app, and a build for the App Store or Google Play. Next.js is the only web client, and the mobile app is shown in Expo Go.

## 3. User stories and acceptance tests

We did not estimate story points (see report section 2.5).

### US-01 Sign up
As a visitor, I want to create an account, so that I can start chatting.

1. Given a valid name, email and matching passwords, when I submit the form, then the account is created and I am sent to the login page.
2. Given an email that is already registered, when I submit, then I get an error and the form keeps my input.
3. Given two different passwords, when I submit, then I get an error.
4. Given a request that tries to set the role to admin, when it is sent, then it is rejected.

Evidence: `web/e2e/auth.spec.ts` (1, 2a, 2b), `api/test/signup.integration.spec.ts`

### US-02 Log in
As a user, I want to log in, so that only I can reach my conversations.

1. Given the correct email and password, when I log in, then I see my own name.
2. Given a wrong password, when I log in, then I get an error.
3. Given an unknown email, when I log in, then I get the same error as for a wrong password.
4. Given I am not logged in, when I open a protected page, then I am sent to the login page.

Evidence: `web/e2e/auth.spec.ts` (3, 4, 5, 5b), `api/test/jwt-auth.integration.spec.ts`

### US-03 Log out
As a user, I want to log out, so that others on the same computer cannot use my account.

1. Given I am logged in, when I log out, then the login cookie is removed.
2. Given I have logged out, when I open a protected page, then I am sent to the login page.
3. Given I have logged out, when I log in again, then I see my own name.

Evidence: `web/e2e/auth.spec.ts` (6) covers tests 1 and 2. Test 3 has no test of its own.

### US-04 View and edit my profile
As a user, I want to change my name and email, so that my details are correct.

1. Given I am logged in, when I save a new name, then the new name is shown.
2. Given an email that belongs to someone else, when I save, then I get an error.
3. Given a request that contains another user's id, when it is sent, then it is rejected.

Evidence: `web/e2e/auth.spec.ts` (7a, 7b), `api/test/jwt-auth.integration.spec.ts`

### US-05 Delete my account
As a user, I want to delete my account, so that I can leave the service.

1. Given I delete my account, when I try to log in again, then I get an error.
2. Given the API refuses the deletion, when I try, then the page does not claim the account is deleted.
3. Given I have sent messages, when I delete my account, then the messages stay in the conversation without my name.

Evidence: `web/e2e/auth.spec.ts` (8, 8b). Test 3 is a database rule (`ON DELETE SET NULL`), but we have no test for it yet.

### US-06 Find other users
As a user, I want to search for people, so that I can start a conversation with them.

1. Given a user named Emma, when I search for "emm", then Emma is in the list.
2. Given no match, when I search, then I see an empty result.
3. Given a search result, when I read it, then no email addresses are shown.

Evidence: `api/test/users.integration.spec.ts`, `web/e2e/chat.spec.ts` (9)

### US-07 Start a 1:1 conversation
As a user, I want to start a conversation with one person, so that we can write privately.

1. Given I pick one person, when I create the conversation, then both of us are participants.
2. Given I pick myself, when I create it, then it is rejected.
3. Given a user who does not exist, when I create it, then no conversation is saved.

Evidence: `api/test/conversations.integration.spec.ts`, `web/e2e/chat.spec.ts` (9)

### US-08 Create a group
As a user, I want to create a group with a title, so that several people can write together.

1. Given a title and at least two other people, when I create the group, then all of us are participants.
2. Given no title, when I create the group, then it is rejected.
3. Given only one other person, when I create the group, then it is rejected.

Evidence: `api/src/conversations/conversations.service.spec.ts`, `api/test/conversations.integration.spec.ts`, `web/e2e/chat.spec.ts` (10)

### US-09 See my conversations
As a user, I want a list of my conversations, so that I can find the one I need.

1. Given I am in two conversations, when I open the app, then I see both.
2. Given a conversation I am not part of, when I open the app, then it is not in my list.
3. Given I have no conversations, when I open the app, then I see a message that tells me how to start one.

Evidence (API): `api/src/conversations/conversations.service.spec.ts` for test 1. Tests 2 and 3 to do.

### US-10 Read a conversation
As a participant, I want to read the messages, so that I can follow the conversation.

1. Given more than 50 messages, when I open the conversation, then I see the 50 newest with the oldest of them first.
2. Given I am not a participant, when I request the conversation, then I get 404, so I cannot tell that it exists.
3. Given a message from a deleted account, when I read it, then the sender is shown as a deleted user.

Evidence: `api/test/messages.integration.spec.ts` for tests 1 and 2, `web/e2e/chat.spec.ts` (13)

### US-11 Send a message
As a participant, I want to send a message, so that the others can read it.

1. Given I am a participant, when I send "Hello", then the message is shown in the conversation.
2. Given an empty message, when I send it, then it is rejected.
3. Given I am not a participant, when I try to send, then I get 404.

Evidence: `api/test/messages.integration.spec.ts` for tests 1 and 3, `web/e2e/chat.spec.ts` (9). Test 2 is enforced by validation in `create-message.dto.ts`, but we have no test for it yet.

### US-12 Receive messages in real time
As a participant, I want new messages to appear by themselves, so that I do not have to reload.

1. Given two participants have the same conversation open, when one sends a message, then the other sees it within 2 seconds without reloading.
2. Given a logged-in user who is not a participant, when a message is sent, then that user does not receive it.
3. Given a connection without a valid token, when it tries to connect, then it is refused.

Evidence: `api/test/realtime.integration.spec.ts`, `web/e2e/chat.spec.ts` (15, 16, 17)

### US-13 Edit and delete my own messages
As a sender, I want to edit or delete my message, so that I can correct mistakes.

1. Given my own message, when I edit it, then the new text is shown.
2. Given my own message, when I delete it, then it is gone.
3. Given someone else's message, when I try to edit or delete it, then I get 404.

Evidence: `api/test/messages.integration.spec.ts`, `web/e2e/chat.spec.ts` (11)

### US-14 Rename or delete a group I created
As a creator, I want to manage my group, so that it stays relevant.

1. Given I created the group, when I change the title, then the new title is shown.
2. Given I created the group, when I delete it, then it is gone.
3. Given I am only a participant, when I try to rename or delete it, then I get 404.

Evidence: `api/test/conversations.integration.spec.ts`, `web/e2e/chat.spec.ts` (10, 12). Known weakness: if the creator deletes their account, nobody can manage the group.

### US-15 Invite someone to an existing group
As a participant in a group, I want to add a person, so that they can join later.

1. Given a group I am in, when I add a user, then that user sees the group in their list.
2. Given a user who is already in the group, when I add them, then I get an error.
3. Given a group I am not in, when I try to add someone, then I get 404.
4. Given a 1:1 conversation, when I try to add a third person, then it is rejected.

Decision: any participant of a group may add people.

Evidence: `api/test/participants.integration.spec.ts`, `web/e2e/chat.spec.ts` (18, 19), PR #47

### US-16 Chat from my phone
As a user, I want to use the app on my phone, so that I can chat anywhere.

1. Given the correct email and password, when I log in on the phone, then I see my conversations.
2. Given a conversation, when I open it, then I see its messages.
3. Given an open conversation, when I send a message, then it is also shown in the web client.

Evidence: `mobile/src/__tests__/` (API mocked). Nothing tests the phone against the real API.

## 4. Non-functional requirements

| ID | Requirement | How we check it | Status |
| --- | --- | --- | --- |
| NFR-01 | Passwords are stored as bcrypt hashes and never returned by the API | Integration test | Met |
| NFR-02 | Protected routes answer 401 without a valid token | Integration test | Met |
| NFR-03 | The API's database role cannot change the schema | CI step tries `DROP TABLE` and must fail | Met |
| NFR-04 | Our own containers run as non-root | CI step checks the user in both images | Met |
| NFR-05 | Only the reverse proxy is reachable from outside in production | CI step and `scripts/verify-prod.sh` | Met |
| NFR-06 | No secrets in the repository | `.gitignore` and review. No automatic scan | Partly met |
| NFR-10 | Login and signup are rate limited | Integration test, 10 a minute per IP in production | Met |
| NFR-11 | Dependencies are checked for known vulnerabilities | `npm audit` in CI, Dependabot | Met |
| NFR-07 | Nothing reaches `main` without a review and green CI | Ruleset on GitHub | Met |
| NFR-08 | A new developer can start the system with Docker Compose | `README.md` | Met for the database and API. Web starts with npm |
| NFR-09 | Traffic, incl. passwords, is encrypted with HTTPS | `scripts/verify-prod.sh` checks the certificate and that HTTP redirects | Met, with a Let's Encrypt certificate for the server's IP address |

## 5. Work that is not a user story

| ID | Task | Status |
| --- | --- | --- |
| T-01 | C4 diagrams: context, container, component | Done (report chapter 4) |
| T-02 | Risk analysis | Done (report table 8.1) |
| T-03 | Makefile for the most used commands | To do |
| T-04 | Add a Prettier check to CI | Done |
| T-05 | E2E test for the chat flow | Done |
| T-06 | Collect AI prompt examples from all three members | In progress |
| T-07 | Deploy the chat version to production | Done |
| T-08 | Reverse proxy with HTTPS in front of `web` and `api` | Done |
| T-09 | Admin role with role-based access | Done (#54) |
| T-10 | Clean up the duplicate conversation list and update the docs | In review (list removed in #45, docs in #55) |
| T-11 | Better UI and navigation in the web app | In review (#82) |
| T-12 | Better UI in the mobile app, matching the web app | In review (#86) |

## 6. Setting up the board

The board: https://github.com/users/adje0001/projects/1 (public). Issue #18 is US-01 and US-02, #56 to #70 are US-03 to US-17, and #71 to #80 are T-01 to T-10, #83 is T-11 and #85 is T-12.

Instructions for the person or agent that creates the GitHub Project.

1. Columns: Backlog, To do, In progress, In review, Done.
2. One issue per story (US-01 to US-17) and task (T-01 to T-12). Use the ID and title as the issue title, and copy the story and acceptance tests into the body.
3. Labels: `must`, `should`, `could`, `api`, `web`, `mobile`, `docs`.
4. Set each status from the tables above, then check it against `main`. For finished work, add the line "Recorded on 29 December after the work was finished" and links to the pull requests that did it.
5. Issue #18 already covers US-01 and US-02. Link it, do not duplicate it.
6. Do not fill in story points or assignees.
7. Link the board to the repository and make it public, so the examiner can see it.
8. From now on, pull requests link to their issue with `Closes #<number>`.
