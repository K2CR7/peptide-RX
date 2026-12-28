/*
A conversation as a sheet, for the provider side.

A clinician has many patients and reaches a thread from a list, so theirs
opens over the list and closes back to it. The patient's Care tab IS the
conversation and renders <Thread> directly -- same component, no modal.
*/
import { Modal, Pressable, Text, View } from "react-native";
import { PhoneModalFrame } from "./PhoneModalFrame";
import { Thread } from "./Thread";
import { HIT, colors, font, space, type } from "../theme";

export function ThreadSheet({
  grantId, title, meId, onClose,
}: {
  grantId: string | null;
  title: string;
  meId: string;
  onClose: () => void;
}) {
  return (
    <Modal visible={grantId !== null} animationType="slide" onRequestClose={onClose}>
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
            <Text style={type.headingSm} numberOfLines={1}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={HIT} accessibilityRole="button" accessibilityLabel="Close">
              <Text style={{ fontFamily: font.medium, fontSize: 15, color: colors.ink2 }}>Done</Text>
            </Pressable>
          </View>

          <Thread grantId={grantId} meId={meId} />
        </View>
      </PhoneModalFrame>
    </Modal>
  );
}
