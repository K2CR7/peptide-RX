/*
THE PATIENTS TAB — what a provider account opens on.

A clinician does not get Today, Stack, Progress and Fuel. They have no
stack, no check-ins and no macros, so those four tabs are four empty
screens, and an app whose first screen tells a doctor to add a peptide has
not understood who signed in. See MainTabs for where that fork is made.

NOTHING ON THIS SCREEN IS A POWER. Every row here exists because a patient
created a grant, chose its categories and has not revoked it. There is no
search, no directory and no way to reach anyone who has not handed over a
code: a provider cannot find a patient, only be given one.
*/
import { useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type ShareGrant, useAcceptInvite, usePatients } from "../lib/sharing";
import { useAuthStore } from "../store/authStore";
import { Blank, Card, CardAction, grantedScopes, partyName } from "../components/careBits";
import { PatientRecordSheet } from "../components/PatientRecordSheet";
import { ThreadSheet } from "../components/ThreadSheet";
import { Button, ErrorText, SectionLabel } from "../components/primitives";
import { colors, font, radii, space, type } from "../theme";

export function PatientsScreen() {
  const insets = useSafeAreaInsets();
  const me = useAuthStore((s) => s.user);
  const patients = usePatients();
  const accept = useAcceptInvite();

  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [record, setRecord] = useState<ShareGrant | null>(null);
  const [thread, setThread] = useState<{ id: string; title: string } | null>(null);

  const theirs = patients.data ?? [];

  const redeem = async () => {
    setError(null);
    try {
      await accept.mutateAsync(code);
      setCode("");
    } catch {
      /*
        One message for every failure, because the server gives one
        response for every failure. A code that does not exist, a code
        already used and an expired code are deliberately indistinguishable
        from out here -- telling them apart would turn this box into a way
        to test whether a code is live.
      */
      setError("That code is not valid.");
    }
  };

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
          <Text style={type.title}>Patients</Text>
          <Text style={type.meta}>
            People who have shared a record with you. They choose what you can see and can end it
            at any time.
          </Text>
        </View>

        <SectionLabel>Add a patient</SectionLabel>

        <View style={{ flexDirection: "row", gap: space.sm }}>
          <TextInput
            value={code}
            onChangeText={(v) => setCode(v.toUpperCase())}
            placeholder="Invite code"
            placeholderTextColor={colors.ink3}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={8}
            style={{
              flex: 1,
              borderWidth: 1,
              borderColor: colors.hairline,
              backgroundColor: colors.panel,
              borderRadius: radii.md,
              paddingHorizontal: 12,
              minHeight: 44,
              fontFamily: font.numeralMedium,
              fontSize: 16,
              letterSpacing: 2,
              color: colors.ink,
            }}
          />
          <Button label="Accept" onPress={redeem} loading={accept.isPending} />
        </View>

        <SectionLabel>Shared with you</SectionLabel>

        {theirs.length === 0 && (
          <Blank>No one has shared a record with you. Ask them for an invite code.</Blank>
        )}

        {theirs.map((g) => (
          <Card key={g.id}>
            <Text style={type.headingSm} numberOfLines={1}>
              {partyName(g, "patient")}
            </Text>
            <Text style={type.metaSm}>{grantedScopes(g)}</Text>
            <View style={{ flexDirection: "row", gap: space.lg }}>
              {!g.revokedAt && (
                <CardAction label="Open record" onPress={() => setRecord(g)} />
              )}
              <CardAction
                label="Messages"
                onPress={() => setThread({ id: g.id, title: partyName(g, "patient") })}
              />
            </View>
          </Card>
        ))}

        <ErrorText>{error}</ErrorText>
      </ScrollView>

      <PatientRecordSheet grant={record} onClose={() => setRecord(null)} />

      <ThreadSheet
        grantId={thread?.id ?? null}
        title={thread?.title ?? ""}
        meId={me?.id ?? ""}
        onClose={() => setThread(null)}
      />
    </View>
  );
}
