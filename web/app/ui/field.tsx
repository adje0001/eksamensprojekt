// A labelled input, used by every form. The label's htmlFor links it to the input,
// which screen readers need (and which the E2E tests use to find fields).
export function Field({
  label,
  name,
  type = "text",
  defaultValue,
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  autoComplete?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-semibold">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        required
        className={inputClass}
      />
    </div>
  );
}

export function FormMessage({ error, message }: { error?: string; message?: string }) {
  if (error)
    return (
      <p role="alert" className="text-sm text-danger">
        {error}
      </p>
    );
  if (message)
    return (
      <p aria-live="polite" className="text-sm text-success">
        {message}
      </p>
    );
  return null;
}

const buttonBase = "rounded-xl px-4 py-2.5 text-center font-semibold disabled:opacity-40";

export const buttonClass = `${buttonBase} bg-primary text-white enabled:hover:opacity-85`;

export const secondaryButtonClass = `${buttonBase} bg-surface enabled:hover:bg-border`;

export const dangerButtonClass = `${buttonBase} bg-danger text-white enabled:hover:opacity-85`;

// Small actions inside a row or under a message: Add, Remove, Edit, Save
export const textButtonClass = "text-sm font-semibold hover:underline disabled:no-underline disabled:opacity-40";

// Login and signup: a narrow column in the middle of the screen
export const cardClass = "m-auto flex w-full max-w-sm flex-col gap-5 p-6";

export const pageClass = "mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-8";

export const inputClass = "min-w-0 rounded-xl border border-border bg-surface px-3.5 py-2.5 placeholder:text-muted";
