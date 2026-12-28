/*
Settings.

Lives behind the gear on Today rather than taking a tab: five tabs is the iOS
ceiling and this is not a daily destination.

THE SHAPE IS A GROUPED INSET LIST, the format every settings screen people
already know is drawn in. White groups on the page ground, sentence-case
headers above them, a one-line footer under a group only where a setting has
a consequence worth stating, and full-width rows with the value or a check on
the right. It replaces a stack of separately bordered boxes, each with its own
caption, which read as a form rather than as settings.

Order is how often each thing is used: check-in cadence, medications, the
tutorial, then the two exits. Sign out and Reset sit in their own groups at
the bottom, and Reset needs a second tap that says exactly what it deletes.
Replaying the tutorial is kept well away from them, because "show me that
again" and "delete my history" must never be one mis-tap apart.
*/
import { Children, Fragment, useState } from "react";
import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { CADENCE_OPTIONS, DEFAULT_CADENCE } from "../data/checkinCadence";
import { MEDICATION_OPTIONS, isCustomMedication } from "../data/medications";
import { INTERACTION_DISCLAIMER } from "../data/peptideInteractions";
import { useResetAccount, useUpdateProfile } from "../lib/queries";
import { useAuthStore } from "../store/authStore";
import { PhoneModalFrame } from "./PhoneModalFrame";
import { Button, ErrorText } from "./primitives";
import { CheckMark, ChevronRight } from "./icons";
import { HIT, colors, font, radii, space, type } from "../theme";

const ROW_PAD = space.lg;

/* ------------------------------------------------------------ the parts */

/** A titled white group. Dividers are drawn between children, inset to the text. */
function Group({ title, footer, children }: { title?: string; footer?: ReactNode; children: ReactNode }) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={{ gap: space.sm }}>
      {title && <Text style={[type.label, { paddingHorizontal: ROW_PAD }]}>{title}</Text>}
      <View
        style={{
          backgroundColor: colors.panel,
          borderRadius: radii.xl,
          borderWidth: 1,
          borderColor: colors.hairline,
          overflow: "hidden",
        }}
      >
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 && <View style={{ height: 1, marginLeft: ROW_PAD, backgroundColor: colors.hairline }} />}
            {row}
          </Fragment>
        ))}
      </View>
      {footer && (
        <Text style={[type.metaSm, { paddingHorizontal: ROW_PAD }]}>{footer}</Text>
      )}
    </View>
  );
}

/** One row. A label, an optional second line, and whatever goes on the right. */
function Row({
  label, detail, trailing, onPress, tone = "ink", role = "button", checked, accessibilityLabel,
}: {
  label: string;
  detail?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  tone?: "ink" | "danger";
  role?: "button" | "radio" | "checkbox";
  checked?: boolean;
  accessibilityLabel?: string;
}) {
  const body = (
    <>
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={{
            fontFamily: font.regular,
            fontSize: 16,
            lineHeight: 22,
            color: tone === "danger" ? colors.red : colors.ink,
          }}
        >
          {label}
        </Text>
        {detail && <Text style={type.metaSm}>{detail}</Text>}
      </View>
      {trailing}
    </>
  );
  const style = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: ROW_PAD,
    paddingVertical: space.md,
  };
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityState={checked === undefined ? undefined : { checked }}
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [style, { backgroundColor: pressed ? colors.panelRaised : colors.panel }]}
    >
      {body}
    </Pressable>
  );
}

/** The trailing mark for a chosen row: a check, or an empty slot so labels line up. */
function Tick({ on }: { on: boolean }) {
  return <View style={{ width: 18, alignItems: "flex-end" }}>{on && <CheckMark size={16} color={colors.signalInk} />}</View>;
}

/** A square box for the multi-select, so it reads differently from the single choice above it. */
function Box({ on }: { on: boolean }) {
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: radii.sm,
        borderWidth: on ? 0 : 1.5,
        borderColor: colors.edge,
        backgroundColor: on ? colors.signalInk : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {on && <CheckMark size={13} color={colors.panel} />}
    </View>
  );
}

/* ------------------------------------------------------------ the sheet */

export function SettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const updateProfile = useUpdateProfile();
  const resetAccount = useResetAccount();

  const [cadenceError, setCadenceError] = useState<string | null>(null);
  const [meds, setMeds] = useState<string[]>(user?.medications ?? []);
  const [customMed, setCustomMed] = useState("");
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const customMeds = meds.filter(isCustomMedication);
  const saved0 = user?.medications ?? [];
  /* The save button appears only when there is something to save. A
     permanently visible "Save medications" under an untouched list is a
     button asking to be pressed for no reason. */
  const dirty =
    customMed.trim().length > 0 ||
    meds.length !== saved0.length ||
    meds.some((m) => !saved0.includes(m));

  function toggleMed(id: string) {
    setSaved(false);
    setMeds((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  }

  async function saveMeds() {
    setError(null);
    const next = customMed.trim() ? [...meds, customMed.trim()] : meds;
    try {
      await updateProfile.mutateAsync({ medications: next });
      setMeds(next);
      setCustomMed("");
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that. Try again.");
    }
  }

  async function replayFirstRun() {
    setError(null);
    try {
      await resetAccount.mutateAsync({ replayFirstRun: true });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't restart the tutorial. Try again.");
    }
  }

  async function wipe() {
    setError(null);
    try {
      await resetAccount.mutateAsync({ clearData: true, replayFirstRun: true });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't reset. Try again.");
      setConfirmWipe(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <PhoneModalFrame backgroundColor={colors.bg}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: space.lg,
            paddingTop: 56,
            paddingBottom: space.screen,
            gap: space.section,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingLeft: space.xs }}>
            <Text style={type.title}>Settings</Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close settings"
              style={({ pressed }) => ({
                minHeight: HIT,
                minWidth: HIT,
                alignItems: "flex-end",
                justifyContent: "center",
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Text style={{ fontFamily: font.semibold, fontSize: 16, color: colors.signalInk }}>Done</Text>
            </Pressable>
          </View>

          {user && (
            <Group title="Account">
              <Row label="Signed in as" trailing={<Text style={type.meta} numberOfLines={1}>{user.email}</Text>} />
            </Group>
          )}

          {/* Saved on tap. One choice of four: the tap IS the decision. */}
          <Group
            title="Check-in reminder"
            footer={
              cadenceError ? (
                <Text style={type.error}>{cadenceError}</Text>
              ) : (
                "Sets when Progress says you're due. Nothing is blocked or marked late."
              )
            }
          >
            {CADENCE_OPTIONS.map((c) => {
              const on = (user?.checkinCadence ?? DEFAULT_CADENCE) === c.id;
              return (
                <Row
                  key={c.id}
                  label={c.label}
                  detail={c.blurb}
                  role="radio"
                  checked={on}
                  trailing={<Tick on={on} />}
                  onPress={() => {
                    if (on) return;
                    setCadenceError(null);
                    updateProfile.mutate(
                      { checkinCadence: c.id },
                      { onError: () => setCadenceError("Couldn't save that. Try again.") },
                    );
                  }}
                />
              );
            })}
          </Group>

          <View style={{ gap: space.md }}>
            <Group title="Medications" footer={INTERACTION_DISCLAIMER}>
              {MEDICATION_OPTIONS.map((m) => {
                const on = meds.includes(m.id);
                return (
                  <Row
                    key={m.id}
                    label={m.label}
                    detail={m.examples}
                    role="checkbox"
                    checked={on}
                    trailing={<Box on={on} />}
                    onPress={() => toggleMed(m.id)}
                  />
                );
              })}
              {customMeds.map((c) => (
                <Row
                  key={c}
                  label={c}
                  trailing={
                    <Pressable
                      onPress={() => toggleMed(c)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${c}`}
                      hitSlop={8}
                      style={({ pressed }) => ({ minHeight: HIT, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
                    >
                      <Text style={{ fontFamily: font.medium, fontSize: 15, color: colors.red }}>Remove</Text>
                    </Pressable>
                  }
                />
              ))}
              <TextInput
                value={customMed}
                onChangeText={(v) => {
                  setCustomMed(v);
                  setSaved(false);
                }}
                placeholder="Add something else you take"
                placeholderTextColor={colors.ink3}
                accessibilityLabel="Add another medication"
                style={{
                  minHeight: 52,
                  paddingHorizontal: ROW_PAD,
                  fontFamily: font.regular,
                  fontSize: 16,
                  color: colors.ink,
                }}
              />
            </Group>

            {(dirty || saved) && (
              <Button
                label={saved && !dirty ? "Saved" : "Save medications"}
                loadingLabel="Saving…"
                variant={saved && !dirty ? "secondary" : "primary"}
                disabled={saved && !dirty}
                onPress={saveMeds}
                loading={updateProfile.isPending}
              />
            )}
          </View>

          {/*
            Sharing is not in here. It is the Care tab, because a feature
            nobody finds is not there, and two doors into one feature is how
            somebody ends up unsure which is the real one.
          */}
          <Group title="Help" footer="Nothing you've logged is affected.">
            <Row
              label={resetAccount.isPending && !confirmWipe ? "Restarting…" : "Replay the tutorial"}
              trailing={<ChevronRight size={14} color={colors.ink3} />}
              onPress={replayFirstRun}
            />
          </Group>

          <ErrorText>{error}</ErrorText>

          <Group>
            <Row
              label="Sign out"
              onPress={() => {
                void signOut();
                onClose();
              }}
            />
          </Group>

          {confirmWipe ? (
            <View
              style={{
                gap: space.md,
                padding: ROW_PAD,
                borderRadius: radii.xl,
                borderWidth: 1,
                borderColor: colors.red,
                backgroundColor: colors.redFaint,
              }}
            >
              <Text style={[type.headingSm, { color: colors.red }]}>Delete everything you've tracked?</Text>
              <Text style={type.bodySm}>
                Every stack item, injection log, check-in and photo on this account, permanently. Your
                login and profile answers stay, and the tutorial runs again. This can't be undone.
              </Text>
              <Button
                label="Yes, delete everything"
                loadingLabel="Resetting…"
                variant="dangerSolid"
                onPress={wipe}
                loading={resetAccount.isPending}
              />
              <Button label="Keep my data" variant="quiet" onPress={() => setConfirmWipe(false)} />
            </View>
          ) : (
            <Group footer="Clears everything you've tracked and starts you from scratch.">
              <Row label="Reset all my data" tone="danger" onPress={() => setConfirmWipe(true)} />
            </Group>
          )}
        </ScrollView>
      </PhoneModalFrame>
    </Modal>
  );
}
