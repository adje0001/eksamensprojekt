import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Button, FormMessage, Screen } from "@/components/form";
import { PeoplePicker } from "@/components/people-picker";
import { errorMessage } from "@/lib/api";
import { useApi } from "@/lib/session";
import type { Conversation, PublicUser } from "@/lib/types";

// Add people to a group (US-15), opened from the group's screen with ?id=<conversation id>.
// Any participant may add people. The API adds them all, or nobody if one is already in the group.
export default function AddPeople() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const call = useApi();
  const [participantIds, setParticipantIds] = useState<number[]>([]);
  const [selected, setSelected] = useState<PublicUser[]>([]);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  // People already in the group are hidden from the search
  useEffect(() => {
    call(`/conversations/${id}`).then((res) => {
      if (!res.ok) return setError(errorMessage(res.data));
      setParticipantIds((res.data as Conversation).participants.map((p) => p.id));
    });
  }, [call, id]);

  async function add() {
    setPending(true);
    const res = await call(`/conversations/${id}/participants`, {
      method: "POST",
      body: { userIds: selected.map((user) => user.id) },
    });
    setPending(false);
    if (!res.ok) return setError(errorMessage(res.data));

    // Back to the group, which loads again when it is shown
    router.back();
  }

  return (
    <Screen>
      <PeoplePicker hiddenIds={participantIds} selected={selected} onChange={setSelected} heading="Adding" />
      <FormMessage error={error} />
      <Button title="Add to group" onPress={add} disabled={pending || selected.length === 0} />
    </Screen>
  );
}
