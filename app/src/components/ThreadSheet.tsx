/*
A conversation as a sheet, for the provider side.

A clinician has many patients and reaches a thread from a list, so theirs
opens over the list and closes back to it. The patient's Care tab IS the
conversation and renders <Thread> directly -- same component, no modal.

THE HEADER IS A DRILL-DOWN, NOT A FORM. It said "Done" on the right, which
is what you press when you have finished filling something in; there is
nothing to finish here and nothing to save. It is a back chevron on the
left, where the thing you came from is, and the name sits beside it with
one line underneath saying what this person is to you -- a patient, or a
relationship that has ended. Without that line a provider reading an old
thread has no way to tell why the composer is missing.
*/
import { Modal, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PhoneModalFrame } from "./PhoneModalFrame";
import { Thread } from "./Thread";
import { Initials } from "./careBits";
import { ChevronRight } from "./icons";
import { HIT, colors, space, type } from "../theme";

const HEADER_H = 60;

export function ThreadSheet({
  grantId, title, subtitle, meId, onClose,
}: {
  grantId: string | null;
  title: string;
  /** What this person is to the reader: "Patient", "Sharing ended". */
  subtitle?: string;
  meId: string;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={grantId !== null} animationType="slide" onRequestClose={onClose}>
      <PhoneModalFrame backgroundColor={colors.bg}>
        <View style={{ flex: 1 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: space.sm,
              paddingLeft: space.sm,
              paddingRight: space.xl,
              height: HEADER_H,
              borderBottomWidth: 1,
              borderBottomColor: colors.hairline,
            }}
          >
            <Pressable
              onPress={onClose}
              hitSlop={HIT}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={({ pressed }) => ({
                width: 40,
                height: 40,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.6 : 1,
                /* ChevronRight turned round rather than a second glyph that
                   could drift from it by a quarter pixel. */
                transform: [{ rotate: "180deg" }],
              })}
            >
              <ChevronRight size={18} color={colors.ink2} />
            </Pressable>

            <Initials name={title} />

            <View style={{ flex: 1 }}>
              <Text style={type.headingSm} numberOfLines={1}>
                {title}
              </Text>
              {subtitle ? <Text style={type.metaSm}>{subtitle}</Text> : null}
            </View>
          </View>

          <Thread
            grantId={grantId}
            meId={meId}
            bottomInset={Math.max(insets.bottom, space.sm)}
            keyboardOffset={HEADER_H}
          />
        </View>
      </PhoneModalFrame>
    </Modal>
  );
}
