// The first letter in a circle. Decoration only: the name is always written next to it.
export function Avatar({ name, small }: { name: string; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-bold text-primary ${
        small ? "size-7 text-xs" : "size-11 text-lg"
      }`}
    >
      {name[0].toUpperCase()}
    </span>
  );
}
