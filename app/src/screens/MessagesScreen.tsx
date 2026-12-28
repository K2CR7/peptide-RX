/*
THE MESSAGES TAB — every conversation a provider has, in one list.

It reads the same rows as the Patients tab, because a conversation does not
exist on its own: there is exactly one thread per grant, it opens when the
grant is redeemed, and it closes to new messages when the grant is revoked.
A separate conversations table would have been a second place to ask who is
allowed to talk to whom, and the answer would have had to agree with the
grant forever.

That is also why an ended relationship still appears here. The thread stays
readable after access is withdrawn -- whatever was said was said, and
hiding it would look like the app had deleted the record of a conversation
somebody might need. It is marked, and it will not take new messages.

WHAT THIS SCREEN WAS. A page of bordered cards, each holding a name and a
text link reading "Open conversation", sorted by whenever the grant
happened to be accepted. It told you nothing a messages list exists to
tell you: not what was said, not when, not whether anybody is waiting on
you. You had to open all of them to find out which one needed opening.

Now it is a list. Who, the last line, when, and how much is waiting --
ordered by the conversation rather than by the paperwork behind it, so the
thing that moved most recently is at the top where every mail client in
the world has taught people to look for it.
*/
import { useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type ShareGrant, usePatients } from "../lib/sharing";
import { useAuthStore } from "../store/authStore";
import { Blank, ConversationRow, RowRule, partyName } from "../components/careBits";
import { ThreadSheet } from "../components/ThreadSheet";
import { colors, space, type } from "../theme";

/*
  WHEN A CONVERSATION LAST MOVED.

  The last message if there is one, and the moment access was granted if
  there is not -- a brand new patient who has said nothing belongs at the
  top of the list on the day they arrive, not at the bottom under threads
  that went quiet months ago.
*/
const movedAt = (g: ShareGrant) =>
  new Date(g.lastMessage?.createdAt ?? g.acceptedAt ?? g.createdAt).getTime();

export function MessagesScreen() {
  const insets = useSafeAreaInsets();
  const me = useAuthStore((s) => s.user);
  const patients = usePatients();
  const [thread, setThread] = useState<{ id: string; title: string; closed: boolean } | null>(null);

  const rows = useMemo(
    () => [...(patients.data ?? [])].sort((a, b) => movedAt(b) - movedAt(a)),
    [patients.data],
  );

  const waiting = rows.reduce((n, g) => n + (g.unreadCount ?? 0), 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space.xl,
          paddingTop: insets.top + space.xl,
          paddingBottom: space.section,
        }}
      >
        <View style={{ gap: 4, paddingBottom: space.md }}>
          <Text style={type.title}>Messages</Text>
          {/*
            The count, or nothing. "One conversation per patient" was a
            caption restating the screen's own structure to somebody who
            can see it; how many are waiting is the one thing a list of
            conversations can say that the list itself cannot.
          */}
          {waiting > 0 && (
            <Text style={[type.meta, { color: colors.signalInk }]}>
              {waiting === 1 ? "1 waiting" : `${waiting} waiting`}
            </Text>
          )}
        </View>

        {rows.length === 0 && <Blank>Accept an invite code on Patients to start.</Blank>}

        {rows.map((g, i) => {
          const name = partyName(g, "patient");
          const last = g.lastMessage;
          return (
            <View key={g.id}>
              {i > 0 && <RowRule />}
              <ConversationRow
                name={name}
                preview={
                  last ? (last.senderId === me?.id ? `You: ${last.body}` : last.body) : null
                }
                at={last?.createdAt ?? null}
                unread={g.unreadCount ?? 0}
                muted={g.revokedAt !== null}
                onPress={() =>
                  setThread({ id: g.id, title: name, closed: g.revokedAt !== null })
                }
              />
            </View>
          );
        })}
      </ScrollView>

      <ThreadSheet
        grantId={thread?.id ?? null}
        title={thread?.title ?? ""}
        subtitle={thread?.closed ? "Sharing ended" : "Patient"}
        meId={me?.id ?? ""}
        onClose={() => setThread(null)}
      />
    </View>
  );
}
