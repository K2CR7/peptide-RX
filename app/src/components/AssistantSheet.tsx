import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { ViewStyle } from "react-native";
import { PhoneModalFrame } from "./PhoneModalFrame";
import { SendArrow, SparkIcon } from "./icons";
import { DUR, EASE, useReduceMotion } from "./motion";
import { useAskAssistant } from "../lib/queries";
import { HIT, colors, font, radii, space, type } from "../theme";

interface Turn {
  role: "user" | "assistant";
  text: string;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Drawn from the user's real data, so the openers are answerable. */
  suggestions: string[];
}

/*
  WHAT THIS DRAWS IS A TRANSCRIPT, NOT THE CONVERSATION.

  `turns` is what this component renders. The server keeps the real
  conversation and reads it back per user, so the client is never the
  author of the assistant's side of its own history -- which matters when
  the assistant's refusal to discuss dosing is the legal position of the
  product. This list is for the eye only.
*/

/*
  THE LOOK.

  A conversation, drawn the way people already read one: their own words on
  the right in a solid deep-teal bubble, the assistant's on the left in a
  white one with its mark beside it, both rounded except the corner that
  points at whoever spoke. Deep teal rather than the brand #56B0AD because
  white type on #56B0AD is 2.6:1 and on #257471 it is 5.5:1.

  The sheet sits on the page ground rather than on white, so the white
  bubbles separate without a shadow. New bubbles rise 8px and fade in; the
  typing dots pulse in a staggered loop. Both are static when the system
  asks for reduced motion.

  The radii here are larger than the rest of the app's (16 against 10). A
  chat bubble is read by its shape, and at 10px a bubble is a card.
*/
const BUBBLE = 16;
const TAIL = 4;
const AVATAR = 28;
const PILL = 24;

function Avatar({ size = AVATAR }: { size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.signalInk,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <SparkIcon size={Math.round(size * 0.55)} color={colors.panel} />
    </View>
  );
}

/** Rises into place once, on mount. */
function Arrive({ children, from, style }: { children: ReactNode; from: "left" | "right"; style?: ViewStyle }) {
  const reduced = useReduceMotion();
  const p = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) {
      p.setValue(1);
      return;
    }
    const a = Animated.timing(p, { toValue: 1, duration: DUR.enter, easing: EASE, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [p, reduced]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: p,
          transform: [
            { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
            { translateX: p.interpolate({ inputRange: [0, 1], outputRange: [from === "left" ? -6 : 6, 0] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <Arrive from="right" style={{ alignSelf: "flex-end", maxWidth: "80%" }}>
      <View
        style={{
          backgroundColor: colors.signalInk,
          borderRadius: BUBBLE,
          borderBottomRightRadius: TAIL,
          paddingVertical: 10,
          paddingHorizontal: 14,
        }}
      >
        <Text style={{ fontFamily: font.regular, fontSize: 16, lineHeight: 22, color: colors.panel }}>{text}</Text>
      </View>
    </Arrive>
  );
}

function AssistantBubble({ children }: { children: ReactNode }) {
  return (
    <Arrive
      from="left"
      style={{ alignSelf: "flex-start", maxWidth: "88%", flexDirection: "row", alignItems: "flex-end", gap: space.sm }}
    >
      <Avatar />
      <View
        style={{
          flexShrink: 1,
          backgroundColor: colors.panel,
          borderWidth: 1,
          borderColor: colors.hairline,
          borderRadius: BUBBLE,
          borderBottomLeftRadius: TAIL,
          paddingVertical: 10,
          paddingHorizontal: 14,
        }}
      >
        {children}
      </View>
    </Arrive>
  );
}

/** Three dots, pulsing in turn. */
function Typing() {
  const reduced = useReduceMotion();
  const dots = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (reduced) return;
    const loops = dots.map((d, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(d, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(d, { toValue: 0, duration: 300, easing: Easing.in(Easing.quad), useNativeDriver: true }),
          Animated.delay(600 - i * 150),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [dots, reduced]);

  return (
    <AssistantBubble>
      <View
        accessible
        accessibilityLabel="Assistant is writing"
        style={{ flexDirection: "row", gap: 5, paddingVertical: 7, paddingHorizontal: 2 }}
      >
        {dots.map((d, i) => (
          <Animated.View
            key={i}
            style={{
              width: 7,
              height: 7,
              borderRadius: 4,
              backgroundColor: colors.ink3,
              opacity: reduced ? 0.6 : d.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
              transform: [{ translateY: reduced ? 0 : d.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }],
            }}
          />
        ))}
      </View>
    </AssistantBubble>
  );
}

/* The transcript is one live region, announced politely as it grows. The
   role is a web ARIA role; native screen readers read the bubbles in order. */
const LOG_PROPS = (Platform.OS === "web" ? { role: "log", "aria-live": "polite", "aria-label": "Conversation" } : {}) as object;

export function AssistantSheet({ visible, onClose, suggestions }: Props) {
  const ask = useAskAssistant();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const scroller = useRef<ScrollView>(null);

  function send(raw: string) {
    const text = raw.trim();
    if (!text || ask.isPending) return;

    setTurns((t) => [...t, { role: "user", text }]);
    setQuestion("");
    setError(null);

    ask.mutate(
      { question: text },
      {
        onSuccess: (r) => setTurns((t) => [...t, { role: "assistant", text: r.answer }]),
        onError: (e) => setError(e instanceof Error ? e.message : "Couldn't get an answer. Try again."),
      },
    );
  }

  function close() {
    setTurns([]);
    setQuestion("");
    setError(null);
    onClose();
  }

  const empty = turns.length === 0;
  const canSend = question.trim().length > 0 && !ask.isPending;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={close}>
      <PhoneModalFrame>
        <View style={{ flex: 1, justifyContent: "flex-end" }}>
          <Pressable
            style={{ flex: 1, backgroundColor: colors.scrim }}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Close the assistant"
          />

          {/* Fixed height: the sheet shouldn't jump as answers arrive. */}
          <View
            style={{
              height: "86%",
              backgroundColor: colors.bg,
              borderTopLeftRadius: radii.sheet,
              borderTopRightRadius: radii.sheet,
              overflow: "hidden",
            }}
          >
            {/* ---------------------------------------------------- header */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: space.md,
                paddingHorizontal: space.lg,
                paddingVertical: space.md,
                backgroundColor: colors.panel,
                borderBottomWidth: 1,
                borderBottomColor: colors.hairline,
              }}
            >
              <Avatar size={36} />
              <View style={{ flex: 1 }}>
                <Text style={type.heading}>Assistant</Text>
                <Text style={type.metaSm}>Answers from your logs</Text>
              </View>
              <Pressable
                onPress={close}
                accessibilityRole="button"
                accessibilityLabel="Close the assistant"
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

            {/* -------------------------------------------------- transcript */}
            <ScrollView
              ref={scroller}
              style={{ flex: 1 }}
              contentContainerStyle={{ padding: space.lg, gap: space.md, flexGrow: 1 }}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}
              {...LOG_PROPS}
            >
              {empty && (
                <View style={{ flex: 1, justifyContent: "flex-end", gap: space.lg, paddingBottom: space.sm }}>
                  <View style={{ alignItems: "center", gap: space.sm, paddingHorizontal: space.lg }}>
                    <Avatar size={48} />
                    <Text style={[type.heading, { textAlign: "center" }]}>Ask about your data</Text>
                    <Text style={[type.meta, { textAlign: "center" }]}>
                      Answers come from what you've logged. No dosing or medical advice.
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, justifyContent: "center" }}>
                    {suggestions.map((s) => (
                      <Pressable
                        key={s}
                        onPress={() => send(s)}
                        accessibilityRole="button"
                        style={({ pressed }) => ({
                          minHeight: 40,
                          justifyContent: "center",
                          paddingHorizontal: space.lg,
                          borderRadius: 20,
                          borderWidth: 1,
                          borderColor: colors.hairline2,
                          backgroundColor: pressed ? colors.signalFaint : colors.panel,
                        })}
                      >
                        <Text style={{ fontFamily: font.medium, fontSize: 15, color: colors.ink }}>{s}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}

              {turns.map((turn, i) =>
                turn.role === "user" ? (
                  <UserBubble key={i} text={turn.text} />
                ) : (
                  <AssistantBubble key={i}>
                    <Text style={{ fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: colors.ink }}>
                      {turn.text}
                    </Text>
                  </AssistantBubble>
                ),
              )}

              {ask.isPending && <Typing />}

              {error && (
                <Pressable
                  onPress={() => {
                    const last = [...turns].reverse().find((t) => t.role === "user");
                    if (!last) return;
                    setTurns((t) => t.slice(0, t.lastIndexOf(last)));
                    send(last.text);
                  }}
                  accessibilityRole="button"
                  style={{ alignSelf: "flex-start", marginLeft: AVATAR + space.sm, minHeight: HIT, justifyContent: "center" }}
                >
                  <Text style={type.error}>{error} Tap to try again.</Text>
                </Pressable>
              )}
            </ScrollView>

            {/* ---------------------------------------------------- composer */}
            <View style={{ paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: space.lg }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "flex-end",
                  gap: space.sm,
                  minHeight: 48,
                  paddingLeft: space.lg,
                  paddingRight: 6,
                  paddingVertical: 6,
                  borderRadius: PILL,
                  borderWidth: 1,
                  borderColor: colors.edge,
                  backgroundColor: colors.panel,
                }}
              >
                <TextInput
                  value={question}
                  onChangeText={setQuestion}
                  placeholder={empty ? "Ask a question" : "Ask a follow-up"}
                  placeholderTextColor={colors.ink3}
                  accessibilityLabel="Your question"
                  onSubmitEditing={() => send(question)}
                  returnKeyType="send"
                  blurOnSubmit={false}
                  style={{
                    flex: 1,
                    minHeight: 36,
                    paddingVertical: 8,
                    fontFamily: font.regular,
                    fontSize: 16,
                    color: colors.ink,
                    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null),
                  }}
                />
                <Pressable
                  onPress={() => send(question)}
                  disabled={!canSend}
                  accessibilityRole="button"
                  accessibilityLabel="Send"
                  accessibilityState={{ disabled: !canSend }}
                  hitSlop={4}
                  style={({ pressed }) => ({
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: canSend ? colors.signalInk : colors.panelRaised,
                    transform: [{ scale: pressed ? 0.94 : 1 }],
                  })}
                >
                  <SendArrow size={17} color={canSend ? colors.panel : colors.ink3} />
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </PhoneModalFrame>
    </Modal>
  );
}
