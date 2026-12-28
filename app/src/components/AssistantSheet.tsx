import { useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { PhoneModalFrame } from "./PhoneModalFrame";
import { useAskAssistant } from "../lib/queries";
import { colors, font, radii, type } from "../theme";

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

  `turns` is what this component renders. It used to be what it SENT as
  well: the last eight turns went up with every question, each carrying its
  own role, and the server replayed them to the model. That made the client
  the author of the assistant's side of its own history, which is a strange
  thing to be when the assistant's refusal to discuss dosing is the entire
  legal position of the product.

  The server keeps the real conversation now and reads it back per user, so
  this list is for the eye only. It also used to send `context`, a summary
  of the screen, interpolated into the system prompt where anything shaped
  like an instruction read like one. Gone: the server has the same rows the
  screen was summarising.
*/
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
        onError: (e) =>
          setError(e instanceof Error ? e.message : "Couldn't get an answer. Try again."),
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

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={close}>
      <PhoneModalFrame>
        <View style={{ flex: 1, justifyContent: "flex-end" }}>
          <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={close} />

          {/* Fixed height: the sheet shouldn't jump as answers arrive. */}
          <View
            style={{
              height: "74%",
              backgroundColor: colors.panel,
              borderTopLeftRadius: 14,
              borderTopRightRadius: 14,
              borderTopWidth: 1,
              borderColor: colors.edge,
              paddingTop: 16,
              paddingBottom: 16,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                paddingHorizontal: 20,
                paddingBottom: 12,
                borderBottomWidth: 1,
                borderBottomColor: colors.hairline,
              }}
            >
              <Text style={type.heading}>Ask about your data</Text>
              <Pressable
                onPress={close}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  minHeight: 44,
                  minWidth: 44,
                  alignItems: "flex-end",
                  justifyContent: "center",
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text style={{ fontFamily: font.semibold, fontSize: 15, color: colors.ink2 }}>Close</Text>
              </Pressable>
            </View>

            <ScrollView
              ref={scroller}
              style={{ flex: 1 }}
              contentContainerStyle={{ padding: 20, gap: 12 }}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}
            >
              {empty && (
                <View style={{ gap: 8 }}>
                  <Text style={[type.bodySm, { marginBottom: 2 }]}>
                    Answers come from what you've logged. No dosing or medical advice.
                  </Text>
                  {suggestions.map((s) => (
                    <Pressable
                      key={s}
                      onPress={() => send(s)}
                      accessibilityRole="button"
                      style={({ pressed }) => ({
                        minHeight: 46,
                        justifyContent: "center",
                        paddingHorizontal: 16,
                        borderWidth: 1,
                        borderColor: colors.edge,
                        borderRadius: radii.md,
                        opacity: pressed ? 0.72 : 1,
                      })}
                    >
                      <Text style={{ fontFamily: font.medium, fontSize: 15, color: colors.ink }}>{s}</Text>
                    </Pressable>
                  ))}
                </View>
              )}

              {turns.map((turn, i) =>
                turn.role === "user" ? (
                  <View key={i} style={{ alignSelf: "flex-end", maxWidth: "85%" }}>
                    <View
                      style={{
                        backgroundColor: colors.signalFaint,
                        borderWidth: 1,
                        borderColor: colors.signalDim,
                        borderRadius: radii.lg,
                        borderBottomRightRadius: 4,
                        paddingVertical: 8,
                        paddingHorizontal: 12,
                      }}
                    >
                      <Text style={{ fontFamily: font.medium, fontSize: 15, color: colors.ink, lineHeight: 20 }}>
                        {turn.text}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View key={i} style={{ alignSelf: "flex-start", maxWidth: "92%" }}>
                    <Text
                      style={{
                        fontFamily: font.regular,
                        fontSize: 15,
                        lineHeight: 22,
                        color: colors.ink,
                      }}
                    >
                      {turn.text}
                    </Text>
                  </View>
                ),
              )}

              {ask.isPending && (
                <View style={{ alignSelf: "flex-start", flexDirection: "row", gap: 4, paddingVertical: 4 }}>
                  {[0, 1, 2].map((d) => (
                    <View
                      key={d}
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: colors.ink3,
                        opacity: 1 - d * 0.28,
                      }}
                    />
                  ))}
                </View>
              )}

              {error && <Text style={{ fontFamily: font.medium, color: colors.red, fontSize: 13 }}>{error}</Text>}
            </ScrollView>

            <View
              style={{
                flexDirection: "row",
                gap: 8,
                paddingHorizontal: 20,
                paddingTop: 12,
                borderTopWidth: 1,
                borderTopColor: colors.hairline,
              }}
            >
              <TextInput
                value={question}
                onChangeText={setQuestion}
                placeholder={empty ? "Ask a question" : "Ask a follow-up"}
                placeholderTextColor={colors.ink3}
                onSubmitEditing={() => send(question)}
                returnKeyType="send"
                blurOnSubmit={false}
                style={{
                  flex: 1,
                  backgroundColor: colors.panelRaised,
                  borderWidth: 1,
                  borderColor: colors.edge,
                  borderRadius: radii.md,
                  paddingHorizontal: 12,
                  minHeight: 46,
                  fontFamily: font.regular,
                  fontSize: 15,
                  color: colors.ink,
                }}
              />
              <Pressable
                onPress={() => send(question)}
                disabled={!question.trim() || ask.isPending}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  minHeight: 46,
                  paddingHorizontal: 16,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: radii.md,
                  backgroundColor: question.trim() && !ask.isPending ? colors.signal : colors.panelRaised,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text
                  style={{
                    fontFamily: font.bold,
                    fontSize: 15,
                    letterSpacing: 0.3,
                    color: question.trim() && !ask.isPending ? colors.onSignal : colors.ink3,
                  }}
                >
                  Ask
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </PhoneModalFrame>
    </Modal>
  );
}
