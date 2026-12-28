/*
THE CARE TAB — the patient's side of sharing.

TWO SCREENS IN ONE, and which you get depends on whether anybody is
actually there.

Before: an invite. After: the conversation, full height, with your
provider's name at the top and a gear for everything else. The first
version of this screen showed both at once -- an invite form you would
never use again sitting above a list of grants, five scope pills per card,
and the conversation hidden behind the smallest text link on the page. The
person it was built for looked at it and could not tell what half of it
was for. They were right: a screen that treats "set this up once" and "use
this every week" as equals is a screen that has not decided what it is.

So the rare controls went behind the gear (see CareSettingsSheet) and the
weekly one became the screen.

WHAT THIS DELIBERATELY IS NOT. There is no "monitoring", no supervision and
no advice. You hand someone a read-only window onto categories you pick,
and the two of you can talk. That wording is not timidity: the app is built
around not being a dosing advisor, and a feature described as a doctor
overseeing your protocol would undo that in a sentence.
*/
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCreateGrant, useGrants } from "../lib/sharing";
import { useAuthStore } from "../store/authStore";
import { expiresIn, partyName } from "../components/careBits";
import { CareSettingsSheet } from "../components/CareSettingsSheet";
import { GetHelpButton, GetHelpSheet } from "../components/GetHelp";
import { GearIcon } from "../components/icons";
import { Thread } from "../components/Thread";
import { ThreadSheet } from "../components/ThreadSheet";
import { TourTarget } from "../components/tour";
import { Button, ErrorText, SectionLabel } from "../components/primitives";
import { HIT, colors, font, radii, space, type } from "../theme";

export function CareScreen() {
  const insets = useSafeAreaInsets();
  const me = useAuthStore((s) => s.user);
  const grants = useGrants();
  const createGrant = useCreateGrant();

  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [past, setPast] = useState<{ id: string; title: string } | null>(null);
  const [help, setHelp] = useState(false);
  const [focusComposer, setFocusComposer] = useState(0);
  /* The keyboard has to lift the composer by exactly what is above it, and
     what is above it includes a safe-area inset this screen cannot know
     until it has been laid out once. */
  const [headerH, setHeaderH] = useState(0);

  const all = grants.data ?? [];
  const live = all.filter((g) => g.acceptedAt && !g.revokedAt);
  const waiting = all.filter((g) => !g.acceptedAt && !g.revokedAt);

  const current = live.find((g) => g.id === picked) ?? live[0] ?? null;

  const invite = async () => {
    setError(null);
    try {
      await createGrant.mutateAsync({ label: label.trim() || undefined });
      setLabel("");
    } catch {
      setError("Could not create the invite.");
    }
  };

  /* ------------------------------------------------------------------
     CONNECTED: the conversation is the screen.
     ------------------------------------------------------------------ */
  if (current) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <TourTarget id="care-invite">
          <View
            onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: space.sm,
              paddingHorizontal: space.xl,
              paddingTop: insets.top + space.md,
              paddingBottom: space.md,
              borderBottomWidth: 1,
              borderBottomColor: colors.hairline,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={type.title} numberOfLines={1}>
                {partyName(current, "clinician")}
              </Text>
              {/*
                "Can see your record" rather than anything about care,
                monitoring or review. Every one of those words implies a
                clinician is overseeing a protocol, which is the one claim
                this product must never make -- see the note at the top of
                this file, and CareSettingsSheet for the plainer version
                the patient reads before they decide.
              */}
              <Text style={type.metaSm}>Can see your record</Text>
            </View>
            <Pressable
              onPress={() => setSettings(true)}
              hitSlop={HIT}
              accessibilityRole="button"
              accessibilityLabel="Sharing settings"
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
              <GearIcon size={18} color={colors.ink2} />
            </Pressable>
          </View>
        </TourTarget>

        {/* First thing under the name, before the conversation, so it is
            found without scrolling on the one tab built for reaching
            someone. */}
        <View style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
          <GetHelpButton onPress={() => setHelp(true)} />
        </View>

        {/*
          Only when there is a choice to make. Most people have one
          provider, and a row of one button is a control that cannot do
          anything, asking to be read anyway.
        */}
        {live.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0, flexShrink: 0, height: 36 + space.md * 2 }}
            contentContainerStyle={{ gap: space.xs, paddingHorizontal: space.md, alignItems: "center" }}
          >
            {live.map((g) => {
              const on = g.id === current.id;
              return (
                <Pressable
                  key={g.id}
                  onPress={() => setPicked(g.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => ({
                    minHeight: 36,
                    paddingHorizontal: 14,
                    justifyContent: "center",
                    borderRadius: radii.md,
                    borderWidth: 1,
                    borderColor: on ? colors.signalDim : colors.hairline,
                    backgroundColor: on ? colors.signalFaint : "transparent",
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      fontFamily: font.semibold,
                      fontSize: 13,
                      letterSpacing: 0.3,
                      color: on ? colors.signalInk : colors.ink3,
                    }}
                  >
                    {partyName(g, "clinician")}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <Thread
          grantId={current.id}
          meId={me?.id ?? ""}
          bottomInset={space.sm}
          keyboardOffset={headerH}
          focusSignal={focusComposer}
        />

        <GetHelpSheet
          visible={help}
          onClose={() => setHelp(false)}
          onMessageClinician={() => setFocusComposer((n) => n + 1)}
        />

        <CareSettingsSheet
          visible={settings}
          grants={all}
          onClose={() => setSettings(false)}
          onOpenThread={(id, title) => {
            setSettings(false);
            setPast({ id, title });
          }}
        />

        {/* A finished conversation, opened from Past. Read only by the
            server's own answer, not by anything decided here. */}
        <ThreadSheet
          grantId={past?.id ?? null}
          title={past?.title ?? ""}
          subtitle="Sharing ended"
          meId={me?.id ?? ""}
          onClose={() => setPast(null)}
        />
      </View>
    );
  }

  /* ------------------------------------------------------------------
     NOBODY YET: one job on the screen, which is to invite somebody.
     ------------------------------------------------------------------ */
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
          <Text style={type.title}>Care</Text>
          <Text style={type.meta}>
            Let a doctor or a coach see your record and message you. You choose what they see, and
            you can end it at any time.
          </Text>
        </View>

        <GetHelpButton onPress={() => setHelp(true)} />

        {waiting.length > 0 ? (
          <>
            <SectionLabel>Give them this code</SectionLabel>
            {waiting.map((g) => (
              <View
                key={g.id}
                style={{
                  borderWidth: 1,
                  borderColor: colors.hairline,
                  backgroundColor: colors.panel,
                  borderRadius: radii.md,
                  padding: space.lg,
                  gap: 4,
                }}
              >
                <Text style={type.metaSm}>{partyName(g, "clinician")}</Text>
                <Text
                  accessibilityLabel={`Invite code ${g.code.split("").join(" ")}`}
                  style={{
                    fontFamily: font.numeralMedium,
                    fontSize: 34,
                    letterSpacing: 6,
                    color: colors.ink,
                  }}
                >
                  {g.code}
                </Text>
                {/*
                  WHAT TO DO WITH IT, AND HOW LONG IT LASTS.

                  This is the screen the code is actually read out from, so
                  it is the screen that owes both facts. The expiry was
                  missing everywhere: the server answers a dead code and a
                  wrong code with the same sentence on purpose -- otherwise
                  the box becomes a way to test whether a code is live --
                  which means nobody could ever be told which it was. The
                  only honest place to pay for that is before it is handed
                  over.
                */}
                <Text style={type.metaSm}>
                  They sign up as a provider and enter it.
                </Text>
                <Text style={type.metaSm}>{expiresIn(g.expiresAt)}</Text>
              </View>
            ))}
          </>
        ) : (
          <TourTarget id="care-invite">
            <View style={{ gap: space.sm }}>
              <SectionLabel>Invite someone</SectionLabel>
              <TextInput
                value={label}
                onChangeText={setLabel}
                placeholder="Who is this for"
                placeholderTextColor={colors.ink3}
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
          </TourTarget>
        )}

        <ErrorText>{error}</ErrorText>
      </ScrollView>

      {/* Nobody to write to yet, so the sheet offers the calls only. */}
      <GetHelpSheet visible={help} onClose={() => setHelp(false)} />
    </View>
  );
}
