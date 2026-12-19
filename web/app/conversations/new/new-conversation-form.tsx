"use client";

import { useActionState, useState, useTransition } from "react";
import type { PublicUser } from "@/lib/types";
import { createConversation, searchUsers, type FormState } from "../../actions";
import { buttonClass, Field, FormMessage, inputClass } from "../../ui/field";

const fullName = (user: PublicUser) => `${user.firstName} ${user.lastName}`;

// The picked people live in state, so the user can search several times before creating.
// They are sent to the Server Action as hidden participantIds fields.
export function NewConversationForm({ currentUserId }: { currentUserId: number }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createConversation, {});
  const [results, setResults] = useState<PublicUser[] | null>(null);
  const [selected, setSelected] = useState<PublicUser[]>([]);
  const [searching, startSearch] = useTransition();

  const isGroup = selected.length > 1;
  const isSelected = (user: PublicUser) => selected.some((s) => s.id === user.id);

  return (
    <>
      {/* A separate form, so Enter in the search box searches instead of creating */}
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const search = String(new FormData(event.currentTarget).get("search") ?? "");
          // The API adds the creator itself and rejects them in participantIds, so hide them here
          startSearch(async () =>
            setResults((await searchUsers(search)).filter((user) => user.id !== currentUserId)),
          );
        }}
      >
        <label htmlFor="search" className="text-sm font-medium">
          Find people
        </label>
        <div className="flex gap-2">
          <input id="search" name="search" type="search" placeholder="Name or email" className={`${inputClass} flex-1`} />
          <button type="submit" disabled={searching} className={buttonClass}>
            Search
          </button>
        </div>
        {results?.length === 0 && <p className="text-sm">No users found.</p>}
        {results && results.length > 0 && (
          <ul className="flex flex-col gap-1">
            {results.map((user) => (
              <li key={user.id} className="flex items-center justify-between">
                <span>{fullName(user)}</span>
                <button
                  type="button"
                  disabled={isSelected(user)}
                  onClick={() => setSelected([...selected, user])}
                  className="text-sm underline disabled:no-underline disabled:opacity-50"
                  aria-label={`Add ${fullName(user)}`}
                >
                  {isSelected(user) ? "Added" : "Add"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>

      <form action={formAction} className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">With</h2>
        {selected.length === 0 ? (
          <p className="text-sm">Nobody yet. Search and add someone above.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {selected.map((user) => (
              <li key={user.id} className="flex items-center justify-between">
                <span>{fullName(user)}</span>
                <input type="hidden" name="participantIds" value={user.id} />
                <button
                  type="button"
                  onClick={() => setSelected(selected.filter((s) => s.id !== user.id))}
                  className="text-sm underline"
                  aria-label={`Remove ${fullName(user)}`}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {isGroup && <Field label="Group title" name="title" defaultValue={state.values?.title} />}
        <FormMessage error={state.error} />
        <button type="submit" disabled={pending || selected.length === 0} className={buttonClass}>
          {isGroup ? "Create group" : "Start conversation"}
        </button>
      </form>
    </>
  );
}
