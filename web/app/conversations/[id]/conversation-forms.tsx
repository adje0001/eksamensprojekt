"use client";

import { useActionState, useState } from "react";
import type { FormState } from "../../actions";
import { Avatar } from "../../ui/avatar";
import { dangerButtonClass, FormMessage, inputClass, secondaryButtonClass, textButtonClass } from "../../ui/field";

// The page binds the conversation and message ids into each action, so these only get form data
type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

export function SendMessageForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="flex flex-col gap-2 border-t border-border py-3">
      <FormMessage error={state.error} />
      <div className="flex items-end gap-2">
        <label htmlFor="body" className="sr-only">
          Message
        </label>
        <textarea
          id="body"
          name="body"
          rows={1}
          required
          placeholder="Write a message"
          defaultValue={state.values?.body}
          onKeyDown={(event) => {
            // Enter sends, Shift+Enter makes a new line. isComposing: Enter only picks a suggestion
            // (e.g. Japanese input). pending: a second Enter must not send the same text twice.
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (!pending) event.currentTarget.form?.requestSubmit();
          }}
          className="field-sizing-content max-h-40 min-w-0 flex-1 resize-none rounded-3xl bg-surface px-4 py-2.5 placeholder:text-muted"
        />
        <button
          type="submit"
          aria-label="Send"
          disabled={pending}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-white enabled:hover:opacity-85 disabled:opacity-40"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="currentColor">
            <path d="M3 20.5 21.5 12 3 3.5v6.6L15 12 3 13.9z" />
          </svg>
        </button>
      </div>
    </form>
  );
}

export function MessageItem({
  body,
  senderName,
  time,
  showTime,
  isFirst,
  isLast,
  isMine,
  editAction,
  deleteAction,
  moderateAction,
}: {
  body: string;
  senderName: string;
  time: string;
  showTime: boolean;
  // First and last in a row of messages from the same person: the name is above the first one,
  // the avatar next to the last one
  isFirst: boolean;
  isLast: boolean;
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
    <li className={`group flex flex-col ${isFirst ? "mt-3" : "mt-0.5"}`}>
      {showTime && <p className="my-2 text-center text-xs text-muted">{time}</p>}
      {/* Your own messages are on the right in blue, which a screen reader cannot tell */}
      {isFirst && <p className={isMine ? "sr-only" : "mb-1 ml-12 text-xs text-muted"}>{senderName}</p>}

      <div className={`flex items-end gap-2 ${isMine ? "flex-row-reverse" : ""}`}>
        {!isMine && (isLast ? <Avatar name={senderName} small /> : <span className="w-7 shrink-0" />)}
        {editing ? (
          <form action={editFormAction} className="flex w-80 max-w-full flex-col gap-2">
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
              <button type="submit" disabled={editPending} className={textButtonClass}>
                Save
              </button>
              <button type="button" onClick={() => setEditing(false)} className={textButtonClass}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <p
            title={time}
            className={`max-w-[75%] min-w-0 rounded-3xl px-4 py-2 wrap-break-word whitespace-pre-wrap ${
              isMine ? "bg-primary text-white" : "bg-surface"
            }`}
          >
            {body}
          </p>
        )}

        {canDelete && !editing && (
          // Shown on hover or keyboard focus. Touch screens cannot hover, so there it always shows.
          <div className="flex shrink-0 gap-3 self-center opacity-0 group-hover:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
            {isMine && (
              <button type="button" onClick={() => setEditing(true)} className={textButtonClass}>
                Edit
              </button>
            )}
            <form
              action={deleteFormAction}
              onSubmit={(event) => {
                if (!window.confirm("Delete this message?")) event.preventDefault();
              }}
            >
              <button type="submit" disabled={deletePending} className={`${textButtonClass} text-danger`}>
                {isMine ? "Delete" : "Delete (moderator)"}
              </button>
            </form>
          </div>
        )}
      </div>
      <FormMessage error={deleteState.error} />
    </li>
  );
}

export function RenameForm({ title, action }: { title: string; action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <label htmlFor="title" className="text-sm font-semibold">
        Group title
      </label>
      <div className="flex gap-2">
        <input
          id="title"
          name="title"
          required
          defaultValue={state.values?.title ?? title}
          className={`${inputClass} w-full flex-1`}
        />
        <button type="submit" disabled={pending} className={secondaryButtonClass}>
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
      <button type="submit" disabled={pending} className={`${dangerButtonClass} w-full`}>
        {label}
      </button>
    </form>
  );
}
