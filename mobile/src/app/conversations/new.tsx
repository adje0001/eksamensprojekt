import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Button, Field, FormMessage, Screen } from "@/components/form";
import { PeoplePicker } from "@/components/people-picker";
import { errorMessage } from "@/lib/api";
import { useApi } from "@/lib/session";
import type { PublicUser } from "@/lib/types";

// One other person makes a direct conversation, more make a group. The API checks the rules
// (a group needs a title and at least two others, the creator is added automatically).
export default function NewConversation() {
  const call = useApi();
  const [myId, setMyId] = useState<number>();
  const [selected, setSelected] = useState<PublicUser[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    call("/users/me").then((res) => res.ok && setMyId(res.data.id));
  }, [call]);

  const isGroup = selected.length > 1;

  async function create() {
    setPending(true);
    const res = await call("/conversations", {
      method: "POST",
      body: { isGroup, participantIds: selected.map((user) => user.id), ...(isGroup && { title }) },
    });
    setPending(false);
    if (!res.ok) return setError(errorMessage(res.data));

    // Replace, so "back" from the new conversation goes to the list, not to this form
    router.replace(`/conversations/${res.data.id}`);
  }

  return (
    <Screen>
      {/* The API adds the creator itself and rejects them in participantIds, so hide them */}
      <PeoplePicker hiddenIds={[myId]} selected={selected} onChange={setSelected} heading="With" />
      {isGroup && <Field label="Group title" value={title} onChangeText={setTitle} autoCapitalize="sentences" />}
      <FormMessage error={error} />
      <Button
        title={isGroup ? "Create group" : "Start conversation"}
        onPress={create}
        disabled={pending || selected.length === 0}
      />
    </Screen>
  );
}
