"use client";

import { useActionState, useState } from "react";
import type { PublicUser } from "@/lib/types";
import { createConversation, type FormState } from "../../actions";
import { buttonClass, Field, FormMessage } from "../../ui/field";
import { SelectedPeople, UserSearch } from "../user-search";

// The picked people live in state, so the user can search several times before creating.
export function NewConversationForm({ currentUserId }: { currentUserId: number }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createConversation, {});
  const [selected, setSelected] = useState<PublicUser[]>([]);

  const isGroup = selected.length > 1;

  return (
    <>
      {/* The API adds the creator itself and rejects them in participantIds, so hide them */}
      <UserSearch
        hiddenIds={[currentUserId]}
        selectedIds={selected.map((user) => user.id)}
        onAdd={(user) => setSelected([...selected, user])}
      />

      <form action={formAction} className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">With</h2>
        <SelectedPeople
          people={selected}
          name="participantIds"
          onRemove={(user) => setSelected(selected.filter((s) => s.id !== user.id))}
        />
        {isGroup && <Field label="Group title" name="title" defaultValue={state.values?.title} />}
        <FormMessage error={state.error} />
        <button type="submit" disabled={pending || selected.length === 0} className={buttonClass}>
          {isGroup ? "Create group" : "Start conversation"}
        </button>
      </form>
    </>
  );
}
