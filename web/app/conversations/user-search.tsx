"use client";

import { useState, useTransition } from "react";
import type { PublicUser } from "@/lib/types";
import { searchUsers } from "../actions";
import { inputClass, secondaryButtonClass, textButtonClass } from "../ui/field";

const fullName = (user: PublicUser) => `${user.firstName} ${user.lastName}`;

// "Find people": search users and pick some. Used by "New conversation" and "Add people".
// hiddenIds are never shown (the current user, or people already in the group).
// A separate form, so Enter in the search box searches instead of submitting the outer form.
export function UserSearch({
  hiddenIds,
  selectedIds,
  onAdd,
}: {
  hiddenIds: number[];
  selectedIds: number[];
  onAdd: (user: PublicUser) => void;
}) {
  const [results, setResults] = useState<PublicUser[] | null>(null);
  const [searching, startSearch] = useTransition();
  // Filtered when rendering, not when searching: someone added to the group a moment ago
  // must disappear from the old results too
  const shown = results?.filter((user) => !hiddenIds.includes(user.id));

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const search = String(new FormData(event.currentTarget).get("search") ?? "");
        startSearch(async () => setResults(await searchUsers(search)));
      }}
    >
      <label htmlFor="search" className="text-sm font-semibold">
        Find people
      </label>
      <div className="flex gap-2">
        <input id="search" name="search" type="search" placeholder="Name or email" className={`${inputClass} flex-1`} />
        <button type="submit" disabled={searching} className={secondaryButtonClass}>
          Search
        </button>
      </div>
      {shown?.length === 0 && <p className="text-sm text-muted">No users found.</p>}
      {shown && shown.length > 0 && (
        <ul className="flex flex-col gap-2">
          {shown.map((user) => {
            const added = selectedIds.includes(user.id);
            return (
              <li key={user.id} className="flex items-center justify-between">
                <span>{fullName(user)}</span>
                <button
                  type="button"
                  disabled={added}
                  onClick={() => onAdd(user)}
                  className={textButtonClass}
                  aria-label={`Add ${fullName(user)}`}
                >
                  {added ? "Added" : "Add"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </form>
  );
}

// The people picked so far, with a Remove button each. Each one is sent to the Server Action as a
// hidden field called `name`.
export function SelectedPeople({
  people,
  name,
  onRemove,
}: {
  people: PublicUser[];
  name: string;
  onRemove: (user: PublicUser) => void;
}) {
  if (people.length === 0) return <p className="text-sm text-muted">Nobody yet. Search and add someone above.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {people.map((user) => (
        <li key={user.id} className="flex items-center justify-between">
          <span>{fullName(user)}</span>
          <input type="hidden" name={name} value={user.id} />
          <button
            type="button"
            onClick={() => onRemove(user)}
            className={textButtonClass}
            aria-label={`Remove ${fullName(user)}`}
          >
            Remove
          </button>
        </li>
      ))}
    </ul>
  );
}
