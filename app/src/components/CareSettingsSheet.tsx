/*
EVERYTHING ABOUT SHARING THAT IS NOT THE CONVERSATION.

The Care tab used to put all of this on one screen: an invite form, a list
of grants, five scope pills per grant and a pair of text links, with the
conversation reachable only through the smallest control on the page. That
is backwards. Talking to your doctor is the thing you do weekly; changing
what they can see is the thing you do twice. The frequent thing is now the
screen and the rare thing is behind a gear, which is what a gear is for.

ENDED GRANTS LIVE HERE AND NOWHERE ELSE. On the main screen a revoked
invite was a row saying "Ended" with no explanation and nothing to do --
the user who asked for this redesign could not tell what it was for, which
is a fair verdict on a row that exists only so the app can be seen to be
honest. The conversation is still readable, because the server keeps it
readable and quietly dropping it would look like deletion, but it belongs
in the drawer rather than on the front page.
*/
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import {
  SCOPES,
  type ScopeKey,
  type ShareGrant,
  useCreateGrant,
  useRevokeGrant,
  useUpdateGrantScopes,
} from "../lib/sharing";
import { PhoneModalFrame } from "./PhoneModalFrame";
import { CheckMark } from "./icons";
import { Button, ErrorText, SectionLabel } from "./primitives";
import { expiresIn, partyName } from "./careBits";
import { HIT, colors, font, radii, space, type } from "../theme";

/*
  A scope as a settings row, not a pill.

  Five pills in a wrapping row read as a filter bar -- a set of things you
  are choosing BETWEEN -- when they are five independent switches, and at a
  glance nobody could tell which were on. A row with the name on the left
  and its state on the right is the shape every settings screen on the
  phone already uses, and the state is a tick rather than a colour, so it
  survives both a greyscale screenshot and a red-green reader.
*/
function ScopeRow({
  label, on, disabled, onPress, first,
}: {
  label: string;
  on: boolean;
  disabled: boolean;
  onPress: () => void;
  first: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: on, disabled }}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: 48,
        paddingHorizontal: space.lg,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.hairline,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ fontFamily: font.regular, fontSize: 15, color: colors.ink }}>{label}</Text>
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: radii.sm,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 1,
          borderColor: on ? colors.signal : colors.hairline2,
          backgroundColor: on ? colors.signal : "transparent",
        }}
      >
        {on && <CheckMark size={14} color={colors.onSignal} />}
      </View>
    </Pressable>
  );
}

function Group({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors.hairline,
        backgroundColor: colors.panel,
        borderRadius: radii.md,
        overflow: "hidden",
      }}
    >
      {children}
    </View>
  );
}

export function CareSettingsSheet({
  visible, grants, onClose, onOpenThread,
}: {
  visible: boolean;
  grants: ShareGrant[];
  onClose: () => void;
  onOpenThread: (grantId: string, title: string) => void;
}) {
  const createGrant = useCreateGrant();
  const updateScopes = useUpdateGrantScopes();
  const revoke = useRevokeGrant();

  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);

  /*
    WHEN ONE OF THESE CONTROLS DOES NOT WORK.

    Both mutations carried an onSuccess and no onError, and both call sites
    fired and moved on: `(revoke.mutate(g.id), setConfirmRevoke(null))` closes
    the confirmation in the same expression that starts the request, so it
    closed whether or not the request ever arrived.

    On a dead network that produced the worst reading available. The
    confirmation disappears, which is exactly what it does when it works, and
    the row stays, because the refetch only runs on success. A patient is left
    unable to tell whether they have ended their clinician's access, on the one
    screen where that question has an answer they are entitled to.

    Keyed by grant id because only one of these runs at a time and the message
    belongs against the row it came from, not at the top of the sheet.
  */
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);

  const failed = (id: string, fallback: string) => (e: unknown) =>
    setRowError({ id, message: e instanceof Error && e.message ? e.message : fallback });
  const [adding, setAdding] = useState(false);

  const live = grants.filter((g) => !g.revokedAt && g.acceptedAt);
  const waiting = grants.filter((g) => !g.revokedAt && !g.acceptedAt);
  const past = grants.filter((g) => g.revokedAt);

  const invite = async () => {
    setError(null);
    try {
      await createGrant.mutateAsync({ label: label.trim() || undefined });
      setLabel("");
      setAdding(false);
    } catch {
      setError("Could not create the invite.");
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <PhoneModalFrame backgroundColor={colors.bg}>
        <View style={{ flex: 1 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: space.xl,
              paddingVertical: space.md,
              borderBottomWidth: 1,
              borderBottomColor: colors.hairline,
            }}
          >
            <Text style={type.headingSm}>Sharing</Text>
            <Pressable onPress={onClose} hitSlop={HIT} accessibilityRole="button" accessibilityLabel="Close">
              <Text style={{ fontFamily: font.medium, fontSize: 15, color: colors.ink2 }}>Done</Text>
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={{
              padding: space.xl,
              paddingBottom: space.section,
              gap: space.lg,
            }}
          >
            {live.map((g) => (
              <View key={g.id} style={{ gap: space.sm }}>
                <SectionLabel>{partyName(g, "clinician")} can see</SectionLabel>

                {/*
                  WHO THIS ACTUALLY IS, which this app does not know.

                  Every telehealth product that shows a credential behind a
                  name has a credentialing process behind the credential --
                  an NPI lookup, a state licence check, monitoring. This has
                  none of those, so a tick beside a doctor's name would be a
                  claim made out of nothing, and the one place it would be
                  believed is the screen where somebody decides to hand over
                  their medical record.

                  So it says what is true. The name came from the person who
                  typed it, the code is what let them in, and the patient is
                  the only verification in the system.
                */}
                <Text style={type.metaSm}>
                  Name entered by them. Not verified by peptide-RX.
                </Text>
                <Group>
                  {SCOPES.map((s, i) => (
                    <ScopeRow
                      key={s.key}
                      label={s.label}
                      on={g[s.key]}
                      first={i === 0}
                      disabled={updateScopes.isPending}
                      onPress={() => {
                        setRowError(null);
                        updateScopes.mutate(
                          { id: g.id, [s.key]: !g[s.key] } as {
                            id: string;
                          } & Partial<Record<ScopeKey, boolean>>,
                          { onError: failed(g.id, "Could not change what they can see.") },
                        );
                      }}
                    />
                  ))}
                </Group>

                {/*
                  Two taps, and the second one says what it does. Ending
                  access is not destructive -- the grant is marked revoked,
                  never deleted, and the conversation stays readable -- but
                  it is invisible from this side once done, so a stray tap
                  would be noticed only by the person who lost access.
                */}
                <Pressable
                  onPress={() =>
                    confirmRevoke === g.id
                      ? (setRowError(null),
                        revoke.mutate(g.id, {
                          onSuccess: () => setConfirmRevoke(null),
                          onError: failed(g.id, "Could not end access."),
                        }))
                      : (setRowError(null), setConfirmRevoke(g.id))
                  }
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    minHeight: 44,
                    justifyContent: "center",
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Text
                    style={{
                      fontFamily: font.medium,
                      fontSize: 14,
                      color: confirmRevoke === g.id ? colors.amber : colors.ink3,
                    }}
                  >
                    {confirmRevoke === g.id
                      ? revoke.isPending
                        ? "Ending access…"
                        : "Confirm, end access"
                      : "End access"}
                  </Text>
                </Pressable>

                {rowError?.id === g.id && <ErrorText>{rowError.message}</ErrorText>}

                {/*
                  WHAT ENDING ACCESS DOES AND DOES NOT DO, said before it is
                  done rather than after.

                  Revocation only ever works forwards. Access stops, the
                  conversation freezes and stays readable to both sides, and
                  nothing is deleted -- which means anything this person has
                  already looked at, they have already looked at. A product
                  that let somebody press "End access" believing it unsaw
                  their record would be lying about the only control on this
                  screen that matters.
                */}
                {confirmRevoke === g.id && (
                  <Text style={type.metaSm}>
                    They stop seeing new entries. Messages are kept, read only. They may have
                    already seen what was shared.
                  </Text>
                )}
              </View>
            ))}

            {waiting.length > 0 && (
              <View style={{ gap: space.sm }}>
                <SectionLabel>Waiting to be accepted</SectionLabel>
                {waiting.map((g) => (
                  <View
                    key={g.id}
                    style={{
                      borderWidth: 1,
                      borderColor: colors.hairline,
                      backgroundColor: colors.panel,
                      borderRadius: radii.md,
                      padding: space.lg,
                      gap: 3,
                    }}
                  >
                    <Text style={type.metaSm}>{partyName(g, "clinician")}</Text>
                    {/*
                      The code shows only while it can still be used.
                      Leaving a dead code on screen invites someone to read
                      it out and be told it does not work, with no way to
                      tell whether the fault was the code, the typing or
                      the account.
                    */}
                    <Text
                      accessibilityLabel={`Invite code ${g.code.split("").join(" ")}`}
                      style={{
                        fontFamily: font.numeralMedium,
                        fontSize: 26,
                        letterSpacing: 4,
                        color: colors.ink,
                      }}
                    >
                      {g.code}
                    </Text>

                    {/*
                      WHEN IT STOPS WORKING, and a way out of it.

                      Both of these were missing and they are the same
                      omission twice. A code that quietly dies in 72 hours
                      is a code somebody reads out and is told is invalid,
                      with no way to tell whether the fault was the code,
                      their typing or the account -- the server answers
                      every failure identically on purpose, so this is the
                      only screen where it can be said honestly.

                      And an invite handed to the wrong person could not be
                      taken back. The grant has always supported it; there
                      was simply no control for it. Two taps, because the
                      first one cannot be undone from here.
                    */}
                    <Text style={type.metaSm}>{expiresIn(g.expiresAt)}</Text>

                    <Pressable
                      onPress={() =>
                        confirmRevoke === g.id
                          ? (setRowError(null),
                            revoke.mutate(g.id, {
                              onSuccess: () => setConfirmRevoke(null),
                              onError: failed(g.id, "Could not cancel the invite."),
                            }))
                          : (setRowError(null), setConfirmRevoke(g.id))
                      }
                      accessibilityRole="button"
                      accessibilityLabel={
                        confirmRevoke === g.id
                          ? "Confirm, cancel this invite"
                          : "Cancel the invite for " + partyName(g, "clinician")
                      }
                      style={({ pressed }) => ({
                        minHeight: 40,
                        justifyContent: "center",
                        opacity: pressed ? 0.7 : 1,
                      })}
                    >
                      <Text
                        style={{
                          fontFamily: font.medium,
                          fontSize: 14,
                          color: confirmRevoke === g.id ? colors.amber : colors.ink3,
                        }}
                      >
                        {confirmRevoke === g.id
                          ? revoke.isPending
                            ? "Cancelling…"
                            : "Confirm, cancel invite"
                          : "Cancel invite"}
                      </Text>
                    </Pressable>

                    {rowError?.id === g.id && <ErrorText>{rowError.message}</ErrorText>}
                  </View>
                ))}
              </View>
            )}

            <SectionLabel>Add someone</SectionLabel>

            {adding ? (
              <View style={{ gap: space.sm }}>
                <TextInput
                  value={label}
                  onChangeText={setLabel}
                  placeholder="Who is this for"
                  placeholderTextColor={colors.ink3}
                  autoFocus
                  style={{
                    borderWidth: 1,
                    borderColor: colors.hairline,
                    backgroundColor: colors.panel,
                    borderRadius: radii.md,
                    paddingHorizontal: 12,
                    minHeight: 44,
                    fontFamily: font.regular,
                    fontSize: 15,
                    color: colors.ink,
                  }}
                />
                <Button label="Create invite" onPress={invite} loading={createGrant.isPending} />
              </View>
            ) : (
              <Button label="Invite someone" onPress={() => setAdding(true)} />
            )}

            {past.length > 0 && (
              <View style={{ gap: space.sm }}>
                <SectionLabel>Past</SectionLabel>
                <Group>
                  {past.map((g, i) => (
                    <Pressable
                      key={g.id}
                      onPress={() => onOpenThread(g.id, partyName(g, "clinician"))}
                      accessibilityRole="button"
                      accessibilityLabel={`Read the conversation with ${partyName(g, "clinician")}`}
                      style={({ pressed }) => ({
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        minHeight: 48,
                        paddingHorizontal: space.lg,
                        borderTopWidth: i === 0 ? 0 : 1,
                        borderTopColor: colors.hairline,
                        opacity: pressed ? 0.7 : 1,
                      })}
                    >
                      <Text style={{ fontFamily: font.regular, fontSize: 15, color: colors.ink }}>
                        {partyName(g, "clinician")}
                      </Text>
                      <Text style={type.metaSm}>Read only</Text>
                    </Pressable>
                  ))}
                </Group>
              </View>
            )}

            <ErrorText>{error}</ErrorText>
          </ScrollView>
        </View>
      </PhoneModalFrame>
    </Modal>
  );
}
