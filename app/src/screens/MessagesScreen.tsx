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
*/
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePatients } from "../lib/sharing";
import { useAuthStore } from "../store/authStore";
import { Blank, Card, CardAction, partyName } from "../components/careBits";
import { ThreadSheet } from "../components/ThreadSheet";
import { colors, font, space, type } from "../theme";

export function MessagesScreen() {
  const insets = useSafeAreaInsets();
  const me = useAuthStore((s) => s.user);
  const patients = usePatients();
  const [thread, setThread] = useState<{ id: string; title: string } | null>(null);

  const rows = patients.data ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{
          padding: space.xl,
          paddingTop: insets.top + space.xl,
          paddingBottom: space.section,
          gap: space.lg,
        }}
      >
        <View style={{ gap: 4 }}>
          <Text style={type.title}>Messages</Text>
          <Text style={type.meta}>One conversation per patient.</Text>
        </View>

        {rows.length === 0 && (
          <Blank>No conversations yet. Accept an invite code on the Patients tab.</Blank>
        )}

        {rows.map((g) => (
          <Card key={g.id}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <Text style={[type.headingSm, { flex: 1 }]} numberOfLines={1}>
                {partyName(g, "patient")}
              </Text>
              {g.revokedAt && (
                <Text style={{ fontFamily: font.medium, fontSize: 12, color: colors.ink3 }}>
                  Read only
                </Text>
              )}
            </View>
            <CardAction
              label="Open conversation"
              onPress={() => setThread({ id: g.id, title: partyName(g, "patient") })}
            />
          </Card>
        ))}
      </ScrollView>

      <ThreadSheet
        grantId={thread?.id ?? null}
        title={thread?.title ?? ""}
        meId={me?.id ?? ""}
        onClose={() => setThread(null)}
      />
    </View>
  );
}
