/*
THE PATIENTS TAB — what a provider account opens on.

A clinician does not get Today, Stack, Progress and Fuel. They have no
stack, no check-ins and no food log, so those four tabs are four empty
screens, and an app whose first screen tells a doctor to add a peptide has
not understood who signed in. See MainTabs for where that fork is made.

NOTHING ON THIS SCREEN IS A POWER. Every row here exists because a patient
created a grant, chose its categories and has not revoked it. There is no
search, no directory and no way to reach anyone who has not handed over a
code: a provider cannot find a patient, only be given one.

WHAT THIS SCREEN WAS, and it was the same mistake the patient's Care tab
made. A code box and an "Add a patient" heading pinned to the top of the
page forever -- a control used once per relationship, sitting above the
work, read every single time. Then a paragraph explaining the feature to
somebody who has been using it for a month. Then "Shared with you" over a
stack of bordered cards, each with two text links in it.

The code box is now a + in the header, where every list in every app keeps
the thing that adds to it. The paragraph only appears when the list is
empty, which is the one time it is information rather than furniture. And
a patient is a row you touch, not a card with a link on it reading "Open
record".
*/
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type ShareGrant, useAcceptInvite, usePatients } from "../lib/sharing";
import { Blank, Initials, RowRule, grantedScopes, partyName } from "../components/careBits";
import { PatientRecordSheet } from "../components/PatientRecordSheet";
import { ThreadSheet } from "../components/ThreadSheet";
import { useAuthStore } from "../store/authStore";
import { ChevronRight, Disclosure } from "../components/icons";
import { Button, ErrorText } from "../components/primitives";
import { HIT, colors, font, radii, space, type } from "../theme";

/** The day access started, which is the one date a provider actually uses:
    it bounds how far back anything they are looking at can go. */
const since = (g: ShareGrant) =>
  g.acceptedAt
    ? new Date(g.acceptedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })
    : null;

export function PatientsScreen() {
  const insets = useSafeAreaInsets();
  const me = useAuthStore((s) => s.user);
  const patients = usePatients();
  const accept = useAcceptInvite();

  const [code, setCode] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [record, setRecord] = useState<ShareGrant | null>(null);
  /*
    Opened FROM the record rather than from the list, so the two are never
    on screen at once: a modal over a modal is a thing react-native-web
    renders at the document root twice and gets wrong.
  */
  const [thread, setThread] = useState<{ id: string; title: string; closed: boolean } | null>(null);

  const theirs = patients.data ?? [];

  const redeem = async () => {
    setError(null);
    try {
      await accept.mutateAsync(code);
      setCode("");
      setAdding(false);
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

  /* Open on its own when there is nobody yet: on an empty list the code box
     is not a rare control, it is the only thing to do on the screen. */
  const open = adding || theirs.length === 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space.xl,
          paddingTop: insets.top + space.xl,
          paddingBottom: space.section,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: space.sm,
            paddingBottom: space.md,
          }}
        >
          <Text style={[type.title, { flex: 1 }]}>Patients</Text>
          {theirs.length > 0 && (
            <Pressable
              onPress={() => setAdding((v) => !v)}
              hitSlop={HIT}
              accessibilityRole="button"
              accessibilityLabel={adding ? "Close the invite code box" : "Add a patient with an invite code"}
              accessibilityState={{ expanded: adding }}
              style={({ pressed }) => ({
                width: 40,
                height: 40,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: radii.md,
                borderWidth: 1,
                borderColor: colors.hairline,
                backgroundColor: colors.panel,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Disclosure size={18} color={colors.ink2} open={adding} />
            </Pressable>
          )}
        </View>

        {open && (
          <View style={{ gap: space.sm, paddingBottom: space.lg }}>
            {theirs.length === 0 && (
              <Text style={type.meta}>
                Patients appear here when they give you an invite code. You see only what they
                choose, and they can end it at any time.
              </Text>
            )}
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <TextInput
                value={code}
                onChangeText={(v) => setCode(v.toUpperCase())}
                placeholder="Invite code"
                placeholderTextColor={colors.ink3}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={8}
                accessibilityLabel="Invite code"
                style={{
                  flex: 1,
                  borderWidth: 1,
                  borderColor: colors.hairline2,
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
            <ErrorText>{error}</ErrorText>
          </View>
        )}

        {theirs.length === 0 && !accept.isPending && (
          <Blank>Nobody has shared a record with you yet.</Blank>
        )}

        {theirs.map((g, i) => {
          const name = partyName(g, "patient");
          const started = since(g);
          return (
            <View key={g.id}>
              {i > 0 && <RowRule />}
              <Pressable
                onPress={() => setRecord(g)}
                accessibilityRole="button"
                accessibilityLabel={`${name}. ${grantedScopes(g)}.${started ? ` Shared since ${started}.` : ""} Open their record.`}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.md,
                  paddingVertical: space.md,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Initials name={name} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontFamily: font.semibold, fontSize: 15, color: colors.ink }} numberOfLines={1}>
                    {name}
                  </Text>
                  {/*
                    What they share and since when, on one line. These are
                    the two facts that bound everything behind the row: what
                    is in there, and how far back it can possibly go.
                  */}
                  <Text style={type.metaSm} numberOfLines={1}>
                    {grantedScopes(g)}
                    {started && !g.revokedAt ? ` · since ${started}` : ""}
                  </Text>
                </View>
                <ChevronRight size={16} color={colors.ink3} />
              </Pressable>
            </View>
          );
        })}
      </ScrollView>

      <PatientRecordSheet
        grant={record}
        onClose={() => setRecord(null)}
        onMessage={() => {
          if (!record) return;
          const open = {
            id: record.id,
            title: partyName(record, "patient"),
            closed: record.revokedAt !== null,
          };
          setRecord(null);
          setThread(open);
        }}
      />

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
