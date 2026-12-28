"use client";

import { useActionState, useState } from "react";
import type { FormState } from "../../actions";
import { buttonClass, dangerButtonClass, FormMessage, inputClass } from "../../ui/field";

// The page binds the conversation and message ids into each action, so these only get form data
type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

export function SendMessageForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <label htmlFor="body" className="text-sm font-medium">
        Message
      </label>
      <textarea
        id="body"
        name="body"
        rows={3}
        required
        defaultValue={state.values?.body}
        className={inputClass}
      />
      <FormMessage error={state.error} />
      <button type="submit" disabled={pending} className={`${buttonClass} self-end`}>
        Send
      </button>
    </form>
  );
}

export function MessageItem({
  body,
  senderName,
  time,
  isMine,
  editAction,
  deleteAction,
  moderateAction,
}: {
  body: string;
  senderName: string;
  time: string;
  isMine: boolean;
  editAction: Action;
  deleteAction: Action;
  // Only passed for admins: delete someone else's message
  moderateAction?: Action;
}) {
  const [editing, setEditing] = useState(false);
  const [editState, editFormAction, editPending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await editAction(prev, formData);
    if (!result.error) setEditing(false);
    return result;
  }, {});
  const [deleteState, deleteFormAction, deletePending] = useActionState(
    isMine || !moderateAction ? deleteAction : moderateAction,
    {},
  );
  const canDelete = isMine || moderateAction !== undefined;

  return (
    <li
      className={`flex max-w-[80%] flex-col gap-1 rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 ${
        isMine ? "self-end bg-zinc-100 dark:bg-zinc-900" : "self-start"
      }`}
    >
      <p className="text-xs text-zinc-500">
        {senderName} · {time}
      </p>

      {editing ? (
        <form action={editFormAction} className="flex flex-col gap-2">
          <textarea
            name="body"
            aria-label="Edit message"
            rows={3}
            required
            defaultValue={editState.values?.body ?? body}
            className={inputClass}
          />
          <FormMessage error={editState.error} />
          <div className="flex gap-3">
            <button type="submit" disabled={editPending} className="text-sm underline">
              Save
            </button>
            <button type="button" onClick={() => setEditing(false)} className="text-sm underline">
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <p className="whitespace-pre-wrap">{body}</p>
      )}

      {canDelete && !editing && (
        <div className="flex gap-3">
          {isMine && (
            <button type="button" onClick={() => setEditing(true)} className="text-sm underline">
              Edit
            </button>
          )}
          <form
            action={deleteFormAction}
            onSubmit={(event) => {
              if (!window.confirm("Delete this message?")) event.preventDefault();
            }}
          >
            <button type="submit" disabled={deletePending} className="text-sm text-red-600 underline">
              {isMine ? "Delete" : "Delete (moderator)"}
            </button>
          </form>
        </div>
      )}
      <FormMessage error={deleteState.error} />
    </li>
  );
}

export function RenameForm({ title, action }: { title: string; action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <label htmlFor="title" className="text-sm font-medium">
        Group title
      </label>
      <div className="flex gap-2">
        <input
          id="title"
          name="title"
          required
          defaultValue={state.values?.title ?? title}
          className={`${inputClass} flex-1`}
        />
        <button type="submit" disabled={pending} className={buttonClass}>
          Rename
        </button>
      </div>
      <FormMessage error={state.error} message={state.message} />
    </form>
  );
}

export function DeleteConversationButton({
  action,
  label = "Delete conversation",
}: {
  action: Action;
  label?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        // Deletes every message for every participant, and cannot be undone
        if (!window.confirm("Delete this conversation for everyone? This cannot be undone.")) {
          event.preventDefault();
        }
      }}
    >
      <FormMessage error={state.error} />
      <button type="submit" disabled={pending} className={dangerButtonClass}>
        {label}
      </button>
    </form>
  );
}
