/*
Get help.

A row at the top of Care, and the sheet it opens. Two ways out of a bad
moment: call emergency services, or write to the clinician who can see your
record. Poison Control sits between them, because this is an app about
injecting things, and a wrong vial or a doubled dose is a poison question
before it is an emergency one.

HOW IT LOOKS. Visible, not alarming. The row is a tinted red outline with a
red mark and dark type -- the only red on the screen, so it is found at a
glance, but not a solid red slab that makes the tab feel like an alarm
panel. The one solid red thing is the Call 911 button inside the sheet,
because that is the one action that should look like nothing else.

WHY A SHEET AND NOT A DIRECT DIAL. A tap opens the sheet; the sheet's
button dials. A button at the top of a tab that phones 911 on a single
touch is a button that phones 911 from a pocket. The phone's own dialer then
asks once more before connecting, so this is two deliberate taps, which is
what Apple's own emergency flow amounts to.

WHAT IT MUST NOT SAY. Nothing here implies that anyone is watching. The
sheet says plainly that messages are not monitored for emergencies, which is
true: a clinician reads them when they read them.

WHEN THE PHONE CANNOT DIAL. Simulators, tablets and desktop browsers have no
dialer, and openURL then throws. The sheet shows the number instead, large,
so it can be dialled from another phone.
*/
import { useState } from "react";
import { Linking, Modal, Pressable, Text, View } from "react-native";
import { PhoneModalFrame } from "./PhoneModalFrame";
import { AidIcon, ChatIcon, ChevronRight, PhoneIcon } from "./icons";
import { HIT, colors, font, radii, space, type } from "../theme";

const EMERGENCY = "911";
const POISON = "1-800-222-1222";

export function GetHelpButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Get help. Call 911, Poison Control, or message your clinician."
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        minHeight: 56,
        paddingHorizontal: space.lg,
        borderRadius: radii.xl,
        borderWidth: 1,
        borderColor: colors.red,
        backgroundColor: pressed ? "#F3D9D6" : colors.redFaint,
      })}
    >
      <AidIcon size={22} color={colors.red} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: font.semibold, fontSize: 16, color: colors.ink }}>Get help</Text>
        <Text style={type.metaSm}>Emergency, poison control, your clinician</Text>
      </View>
      <ChevronRight size={14} color={colors.red} />
    </Pressable>
  );
}

export function GetHelpSheet({
  visible,
  onClose,
  onMessageClinician,
}: {
  visible: boolean;
  onClose: () => void;
  /** Absent when nobody is connected: there is no one to write to. */
  onMessageClinician?: () => void;
}) {
  const [cannotDial, setCannotDial] = useState<string | null>(null);

  const dial = async (number: string) => {
    setCannotDial(null);
    try {
      await Linking.openURL(`tel:${number.replace(/[^0-9]/g, "")}`);
    } catch {
      setCannotDial(number);
    }
  };

  const close = () => {
    setCannotDial(null);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={close}>
      <PhoneModalFrame>
        <View style={{ flex: 1, justifyContent: "flex-end" }}>
          <Pressable
            style={{ flex: 1, backgroundColor: colors.scrim }}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Close"
          />
          <View
            style={{
              backgroundColor: colors.panel,
              borderTopLeftRadius: radii.sheet,
              borderTopRightRadius: radii.sheet,
              padding: space.xl,
              paddingBottom: space.section,
              gap: space.md,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={type.title}>Get help</Text>
              <Pressable
                onPress={close}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  minHeight: HIT,
                  minWidth: HIT,
                  alignItems: "flex-end",
                  justifyContent: "center",
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Text style={{ fontFamily: font.semibold, fontSize: 16, color: colors.signalInk }}>Cancel</Text>
              </Pressable>
            </View>

            <Text style={type.body}>
              If you are having trouble breathing, chest pain, a seizure, or someone cannot be woken,
              call 911 now.
            </Text>

            <Pressable
              onPress={() => dial(EMERGENCY)}
              accessibilityRole="button"
              accessibilityLabel="Call 911"
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: space.sm,
                minHeight: 56,
                borderRadius: radii.xl,
                backgroundColor: colors.red,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <PhoneIcon size={20} color={colors.panel} />
              <Text style={{ fontFamily: font.semibold, fontSize: 17, color: colors.panel }}>Call 911</Text>
            </Pressable>

            <Option
              icon={<PhoneIcon size={20} color={colors.signalInk} />}
              title="Poison Control"
              detail={`${POISON}, free, any time`}
              onPress={() => dial(POISON)}
            />

            {onMessageClinician && (
              <Option
                icon={<ChatIcon size={20} color={colors.signalInk} />}
                title="Message your clinician"
                detail="For anything that can wait for a reply"
                onPress={() => {
                  close();
                  onMessageClinician();
                }}
              />
            )}

            {cannotDial && (
              <View
                accessibilityLiveRegion="polite"
                style={{ padding: space.lg, borderRadius: radii.xl, backgroundColor: colors.panelRaised, gap: 2 }}
              >
                <Text style={type.meta}>This device can't place calls. Dial from a phone:</Text>
                <Text selectable style={{ fontFamily: font.medium, fontSize: 28, color: colors.ink }}>
                  {cannotDial}
                </Text>
              </View>
            )}

            <Text style={[type.metaSm, { marginTop: space.xs }]}>
              Messages in this app are not monitored for emergencies.
            </Text>
          </View>
        </View>
      </PhoneModalFrame>
    </Modal>
  );
}

function Option({
  icon, title, detail, onPress,
}: {
  icon: React.ReactNode;
  title: string;
  detail: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        minHeight: 60,
        paddingHorizontal: space.lg,
        borderRadius: radii.xl,
        borderWidth: 1,
        borderColor: colors.hairline2,
        backgroundColor: pressed ? colors.panelRaised : colors.panel,
      })}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: radii.lg,
          backgroundColor: colors.signalFaint,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {icon}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontFamily: font.semibold, fontSize: 16, color: colors.ink }}>{title}</Text>
        <Text style={type.metaSm}>{detail}</Text>
      </View>
      <ChevronRight size={14} color={colors.ink3} />
    </Pressable>
  );
}
