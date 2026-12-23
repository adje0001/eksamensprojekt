"use client";

import { useActionState, useState } from "react";
import type { PublicUser } from "@/lib/types";
import type { FormState } from "../../actions";
import { buttonClass, FormMessage } from "../../ui/field";
import { SelectedPeople, UserSearch } from "../user-search";

// "Add people" on a group page (US-15). Any participant may add people. The page binds the
// conversation id into the action. People already in the group are not shown in the search.
export function AddPeopleForm({
  participantIds,
  action,
}: {
  participantIds: number[];
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [selected, setSelected] = useState<PublicUser[]>([]);
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await action(prev, formData);
    if (!result.error) setSelected([]);
    return result;
  }, {});

  return (
    <section className="flex flex-col gap-3 rounded border border-zinc-300 p-3 dark:border-zinc-700">
      <h2 className="font-medium">Add people</h2>
      <UserSearch
        hiddenIds={participantIds}
        selectedIds={selected.map((user) => user.id)}
        onAdd={(user) => setSelected([...selected, user])}
      />
      <form action={formAction} className="flex flex-col gap-3">
        <SelectedPeople
          people={selected}
          name="userIds"
          onRemove={(user) => setSelected(selected.filter((s) => s.id !== user.id))}
        />
        <FormMessage error={state.error} message={state.message} />
        <button type="submit" disabled={pending || selected.length === 0} className={`${buttonClass} self-start`}>
          Add to group
        </button>
      </form>
    </section>
  );
}
