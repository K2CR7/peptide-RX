/*
The conversation itself, with no frame around it.

It was born inside a modal, which was right for a provider opening one of
many patients and wrong for a patient, who has one doctor and whose Care
tab IS the conversation. Pulling it out of the Modal is what lets the same
code be a whole screen on one side and a sheet on the other; nothing about
a message list wants to know which.

It hangs off the grant, so it has exactly the lifetime of the access that
justified it: end the sharing and the thread goes read-only rather than
vanishing. Neither side loses what was said, and neither keeps a live
channel to someone who has withdrawn. `canPost` comes from the server --
this does not infer it from the grant it was handed.
*/
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSendMessage, useThread } from "../lib/sharing";
import { ErrorText } from "./primitives";
import { colors, font, radii, space, type } from "../theme";

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** Day heading, so a thread read weeks later is not a wall of clock times. */
const dayOf = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const same =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  return same ? "Today" : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

export function Thread({
  grantId,
  meId,
  bottomInset = space.lg,
}: {
  grantId: string | null;
  meId: string;
  /** Room for a tab bar when this is a screen rather than a sheet. */
  bottomInset?: number;
}) {
  const thread = useThread(grantId);
  const send = useSendMessage(grantId);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const scroller = useRef<ScrollView>(null);

  const messages = thread.data?.messages ?? [];
  const canPost = thread.data?.canPost ?? false;

  // Land at the newest message, not the oldest.
  useEffect(() => {
    if (messages.length > 0) {
      const t = setTimeout(() => scroller.current?.scrollToEnd({ animated: false }), 50);
      return () => clearTimeout(t);
    }
  }, [messages.length]);

  const submit = async () => {
    const body = draft.trim();
    if (body.length === 0) return;
    setError(null);
    // Cleared first so the field is ready for the next line; restored on
    // failure, because silently eating what someone typed is worse than
    // making them press send again.
    setDraft("");
    try {
      await send.mutateAsync(body);
    } catch {
      setDraft(body);
      setError("Message not sent.");
    }
  };

  let lastDay = "";

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ padding: space.xl, gap: space.sm, flexGrow: 1 }}
      >
        {thread.isLoading && <ActivityIndicator color={colors.signal} />}
        {!thread.isLoading && messages.length === 0 && (
          <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
            <Text style={type.meta}>No messages yet.</Text>
          </View>
        )}

        {messages.map((m) => {
          const mine = m.senderId === meId;
          const day = dayOf(m.createdAt);
          const heading = day !== lastDay ? day : null;
          lastDay = day;
          return (
            <View key={m.id} style={{ gap: space.sm }}>
              {heading && (
                <Text style={[type.metaSm, { alignSelf: "center", marginTop: space.xs }]}>
                  {heading}
                </Text>
              )}
              <View
                style={{
                  alignSelf: mine ? "flex-end" : "flex-start",
                  maxWidth: "82%",
                  backgroundColor: mine ? colors.signalFaint : colors.panel,
                  borderWidth: 1,
                  borderColor: mine ? colors.signalDim : colors.hairline,
                  borderRadius: radii.md,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  gap: 3,
                }}
              >
                <Text style={{ fontFamily: font.regular, fontSize: 15, color: colors.ink }}>
                  {m.body}
                </Text>
                <Text style={[type.metaSm, { alignSelf: "flex-end" }]}>{clock(m.createdAt)}</Text>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-end",
          gap: space.sm,
          paddingHorizontal: space.xl,
          paddingTop: space.sm,
          paddingBottom: bottomInset,
          borderTopWidth: 1,
          borderTopColor: colors.hairline,
        }}
      >
        {canPost ? (
          <>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Message"
              placeholderTextColor={colors.ink3}
              multiline
              style={{
                flex: 1,
                maxHeight: 110,
                minHeight: 44,
                borderWidth: 1,
                borderColor: colors.hairline,
                backgroundColor: colors.panel,
                borderRadius: radii.md,
                paddingHorizontal: 12,
                paddingTop: 11,
                fontFamily: font.regular,
                fontSize: 15,
                color: colors.ink,
              }}
            />
            <Pressable
              onPress={submit}
              disabled={draft.trim().length === 0 || send.isPending}
              accessibilityRole="button"
              accessibilityLabel="Send"
              style={({ pressed }) => ({
                minHeight: 44,
                paddingHorizontal: 16,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: radii.md,
                backgroundColor: colors.signal,
                opacity: draft.trim().length === 0 ? 0.4 : pressed ? 0.7 : 1,
              })}
            >
              <Text style={{ fontFamily: font.bold, fontSize: 14, color: colors.onSignal }}>
                Send
              </Text>
            </Pressable>
          </>
        ) : (
          <Text style={[type.metaSm, { paddingVertical: 12 }]}>
            Access ended. This conversation is read only.
          </Text>
        )}
      </View>

      <ErrorText>{error}</ErrorText>
    </View>
  );
}
