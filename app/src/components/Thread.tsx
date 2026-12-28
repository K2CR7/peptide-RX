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

────────────────────────────────────────────────────────────────────────
WHAT A MESSAGE LIST HAS TO GET RIGHT, and what the first version did not.

The first version drew every message as an identically rounded box with a
border on all four sides and a clock time inside it, spaced evenly down the
page. That is the single clearest tell of a chat built by somebody who had
not looked at a chat: real threads carry three signals this one threw away.

  1. GROUPING. Consecutive messages from one person are one utterance, not
     n utterances. They sit 2px apart and their touching corners square
     off, so a run reads as a block; a change of speaker opens a 10px gap.
     Grouping is the whole reason a thread is scannable, and it costs
     nothing but arithmetic.

  2. TIME WHERE TIME MATTERS. A timestamp on every bubble is noise -- the
     thread is already in order, so the only interesting times are the
     jumps. A divider appears on a new day and on a gap over fifteen
     minutes, and an exact time is one tap away on any bubble. Day labels
     are words ("Today", "Yesterday", "Monday") until a week out, because
     "12/27/2026" over a message is a receipt, not a conversation.

  3. SENDING AS A STATE. The old version posted, waited, and showed
     nothing; a failure restored the draft and printed a line at the
     bottom of the screen. A message now appears the instant you send it,
     faded while in flight, and a failure marks THAT MESSAGE with a retry
     you press on the message itself. Nothing you typed is ever silently
     eaten and nothing is ever reported somewhere other than where it
     happened.

WHAT IS DELIBERATELY ABSENT, against the grain of every chat app:

  NO READ RECEIPTS. The server has tracked `readAt` since the first
  version and this screen will not show it. A receipt turns "I saw your
  message" into a thing the other person can watch for, which in a
  clinical-adjacent relationship manufactures an obligation to reply --
  the patient sees their doctor read it and says nothing, or the doctor
  sees the patient read advice and assumes it landed. The research on
  async clinician messaging turns up no product claiming providers want
  one. `readAt` stays what it is for: counting what is waiting FOR YOU, on
  your own list, which is information for the recipient rather than
  surveillance of them.

  NO TYPING INDICATOR, for the same reason and at the cost of a socket.

  NO DELIVERY TICKS. "Sent" is not a fact this app can establish beyond
  "the server took it", which is already what the message appearing means.

────────────────────────────────────────────────────────────────────────
A NOTE ON THE NUMBERS. The convention for a bubble corner is 18px and this
app's whole radius scale tops out at 10. A messaging bubble at 18 would be
the roundest object in a product whose identity is tight clinical corners,
so it is 14 -- the same exception `radii.sheet` already makes for an object
that has to read as itself by its corner -- with the grouped corners at 3.
The structural half of the convention is kept exactly; the decorative half
is translated into the design system rather than imported over it.
*/
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { useSendMessage, useThread } from "../lib/sharing";
import { type Outgoing, type Row, buildRows, clock, spoken } from "../lib/thread";
import { ChevronDown, SendArrow } from "./icons";
import { colors, font, radii, space, type } from "../theme";

/** Full corner, and the squared one where a bubble touches its own run. */
const R_FULL = 14;
const R_TIGHT = 3;

export function Thread({
  grantId,
  meId,
  bottomInset = space.lg,
  keyboardOffset = 0,
  focusSignal = 0,
}: {
  grantId: string | null;
  meId: string;
  /** Bump to put the cursor in the composer -- from the Get help sheet. */
  focusSignal?: number;
  /** Room for a tab bar when this is a screen rather than a sheet. */
  bottomInset?: number;
  /** Height of whatever sits above this, so the keyboard lift is honest. */
  keyboardOffset?: number;
}) {
  const thread = useThread(grantId);
  const send = useSendMessage(grantId);
  const [draft, setDraft] = useState("");
  const [outbox, setOutbox] = useState<Outgoing[]>([]);
  const [revealed, setRevealed] = useState<string | null>(null);
  const scroller = useRef<ScrollView>(null);
  const input = useRef<TextInput>(null);
  useEffect(() => {
    if (focusSignal > 0) input.current?.focus();
  }, [focusSignal]);

  /*
    WHERE THE READER IS, which decides whether a new message is allowed to
    move the page. Scrolling someone to the bottom while they are reading
    back through a conversation is the rudest thing a thread can do, and it
    is the default behaviour of every naive implementation.
  */
  const atBottom = useRef(true);
  const [away, setAway] = useState(false);
  const [missed, setMissed] = useState(0);

  const messages = thread.data?.messages ?? [];
  const canPost = thread.data?.canPost ?? false;

  const rows = useMemo(
    () => buildRows(messages, outbox, meId),
    [messages, outbox, meId],
  );

  /* A confirmed message means the outbox entry for it has done its job.
     Matched on nothing: the mutation that resolved removes its own row. */

  /*
    Land at the newest message on open, and follow new ones only while the
    reader is already there. `missed` is what the jump button counts, so
    somebody who scrolled up is told what arrived rather than dragged to it.
  */
  const count = messages.length;
  const seen = useRef(0);

  /*
    A DIFFERENT CONVERSATION IS A DIFFERENT CONVERSATION.

    This component is reused rather than remounted when the grant changes:
    the patient's Care tab swaps between providers and the provider's sheet
    swaps between patients, both by changing this prop. Three pieces of
    state are about the thread rather than about the screen, and all three
    were surviving the swap.

    The outbox is the one that mattered. A message still in flight to one
    provider would be drawn in the next provider's thread, as a bubble, in
    their conversation -- not sent to them, but shown as though it had
    been. The other two are cosmetic: a stale count suppressed the scroll
    to the bottom on arrival, and a stale reveal left a timestamp open
    under whichever message happened to share an id position.
  */
  useEffect(() => {
    seen.current = 0;
    atBottom.current = true;
    setOutbox([]);
    setRevealed(null);
    setAway(false);
    setMissed(0);
  }, [grantId]);
  useEffect(() => {
    if (count === seen.current) return;
    const grew = count > seen.current;
    const firstPaint = seen.current === 0;
    seen.current = count;
    if (!grew) return;
    if (firstPaint || atBottom.current) {
      const t = setTimeout(() => scroller.current?.scrollToEnd({ animated: !firstPaint }), 50);
      return () => clearTimeout(t);
    }
    setMissed((m) => m + 1);
  }, [count]);

  const toBottom = (animated = true) => {
    scroller.current?.scrollToEnd({ animated });
    atBottom.current = true;
    setAway(false);
    setMissed(0);
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const distance = contentSize.height - layoutMeasurement.height - contentOffset.y;
    atBottom.current = distance < 100;
    const far = distance > 300;
    setAway(far);
    if (!far) setMissed(0);
  };

  const post = async (id: string, body: string) => {
    try {
      await send.mutateAsync(body);
      setOutbox((o) => o.filter((x) => x.id !== id));
    } catch {
      setOutbox((o) => o.map((x) => (x.id === id ? { ...x, failed: true } : x)));
    }
  };

  const submit = () => {
    const body = draft.trim();
    if (body.length === 0) return;
    const id = `out-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setDraft("");
    setOutbox((o) => [...o, { id, body, createdAt: new Date().toISOString(), failed: false }]);
    // Your own message always takes you to the bottom: you just wrote it,
    // so where it landed is what you want to see.
    setTimeout(() => toBottom(), 40);
    void post(id, body);
  };

  const retry = (id: string) => {
    const entry = outbox.find((x) => x.id === id);
    if (!entry) return;
    setOutbox((o) => o.map((x) => (x.id === id ? { ...x, failed: false } : x)));
    void post(id, entry.body);
  };

  const ready = draft.trim().length > 0;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={keyboardOffset}
    >
      <ScrollView
        ref={scroller}
        onScroll={onScroll}
        scrollEventThrottle={64}
        contentContainerStyle={{
          paddingHorizontal: space.xl,
          paddingTop: space.lg,
          paddingBottom: space.md,
          flexGrow: 1,
        }}
      >
        {thread.isLoading && <ActivityIndicator color={colors.signal} />}

        {/*
          QUIET. A thread nobody has written in gets one line in the middle
          of the page, not an illustration and not instructions: the
          composer below is already the instruction, and a paragraph in an
          empty conversation is a paragraph you read once and resent twice.
        */}
        {!thread.isLoading && rows.length === 0 && (
          <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
            <Text style={type.metaSm}>No messages</Text>
          </View>
        )}

        {rows.map((row) =>
          row.kind === "divider" ? (
            <Text
              key={row.key}
              style={[
                type.metaSm,
                { alignSelf: "center", marginTop: space.lg, marginBottom: space.sm },
              ]}
            >
              {row.label}
            </Text>
          ) : (
            <Bubble
              key={row.key}
              row={row}
              revealed={revealed === row.id}
              onReveal={() => setRevealed((cur) => (cur === row.id ? null : row.id))}
              onRetry={() => retry(row.id)}
            />
          ),
        )}
      </ScrollView>

      {/*
        BACK TO THE BOTTOM, with what you missed on it. Only once the reader
        is a screen or so away -- a jump button visible while you are
        already at the end is a control that does nothing, sitting over the
        thing you are reading.
      */}
      {away && (
        <Pressable
          onPress={() => toBottom()}
          accessibilityRole="button"
          accessibilityLabel={missed > 0 ? `${missed} new. Jump to the newest message.` : "Jump to the newest message"}
          style={({ pressed }) => ({
            position: "absolute",
            right: space.xl,
            bottom: 72 + bottomInset,
            minWidth: 36,
            height: 36,
            paddingHorizontal: missed > 0 ? 10 : 0,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: colors.hairline2,
            backgroundColor: colors.panel,
            shadowColor: colors.ink,
            shadowOpacity: 0.16,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 4 },
            elevation: 4,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          {missed > 0 && (
            <Text style={{ fontFamily: font.bold, fontSize: 12, color: colors.signalInk }}>
              {missed}
            </Text>
          )}
          <ChevronDown size={16} color={colors.signalInk} />
        </Pressable>
      )}

      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: colors.hairline,
          backgroundColor: colors.bg,
          paddingBottom: bottomInset,
        }}
      >
        {canPost ? (
          <>
            {/*
              THE ONE THING THIS SCREEN IS OBLIGED TO SAY.

              Every real async clinician product carries it and most carry
              it worse -- buried in a help article, or in an onboarding
              page read once. It is here, above the field, because this is
              the moment somebody decides what to type, and because a
              person in trouble at 2am is looking at a text box and not at
              a settings screen. Two sentences, eleven words, no panel
              around them: it is a fact, not a warning dialog.
            */}
            <Text
              style={[
                type.metaSm,
                { textAlign: "center", paddingTop: space.sm, paddingHorizontal: space.xl },
              ]}
            >
              Not for emergencies. Call 911. Replies may take days.
            </Text>

            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-end",
                gap: space.sm,
                paddingHorizontal: space.xl,
                paddingTop: space.sm,
              }}
            >
              <TextInput
                ref={input}
                value={draft}
                onChangeText={setDraft}
                placeholder="Message"
                placeholderTextColor={colors.ink3}
                multiline
                accessibilityLabel="Message"
                style={{
                  flex: 1,
                  maxHeight: 120,
                  minHeight: 44,
                  borderWidth: 1,
                  borderColor: colors.hairline2,
                  backgroundColor: colors.panel,
                  borderRadius: radii.xl,
                  paddingHorizontal: 12,
                  paddingTop: 11,
                  paddingBottom: 11,
                  fontFamily: font.regular,
                  fontSize: 15,
                  lineHeight: 21,
                  color: colors.ink,
                }}
              />
              {/*
                A 34px disc inside a 44px target. It was a pill reading
                "Send", three times the width of its own job, beside a
                field whose placeholder already says what the field is
                for. Disabled rather than hidden: a control that vanishes
                when you have not typed is a control you have to rediscover.
              */}
              <Pressable
                onPress={submit}
                disabled={!ready}
                accessibilityRole="button"
                accessibilityLabel="Send"
                accessibilityState={{ disabled: !ready }}
                style={({ pressed }) => ({
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed && ready ? 0.7 : 1,
                })}
              >
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: ready ? colors.signal : colors.signalFaint,
                    borderWidth: ready ? 0 : 1,
                    borderColor: colors.hairline2,
                  }}
                >
                  <SendArrow size={18} color={ready ? colors.onSignal : colors.ink3} />
                </View>
              </Pressable>
            </View>
          </>
        ) : (
          /*
            A CLOSED THREAD KEEPS THE BAR AND LOSES THE FIELD.

            Leaving a dead input there would invite typing into it; removing
            the whole bar would make the page jump and read as though the
            conversation had been taken away. The honest sentence is that
            nothing was deleted and nothing more can be added.
          */
          <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, minHeight: 56 }}>
            <Text style={[type.metaSm, { textAlign: "center" }]}>
              Sharing ended. Messages are kept, read only.
            </Text>
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

/**
 * One message.
 *
 * The corners are the grouping: a bubble squares off where it touches
 * another from the same speaker, so a run of three reads as one block with
 * one outside edge. Own messages are filled and borderless; the other
 * side's are a panel with a hairline, which is the contrast that replaces
 * the avatar a 1:1 thread does not need.
 */
function Bubble({
  row, revealed, onReveal, onRetry,
}: {
  row: Extract<Row, { kind: "message" }>;
  revealed: boolean;
  onReveal: () => void;
  onRetry: () => void;
}) {
  const { mine, first, last, sending, failed } = row;
  const tailTop = first ? R_FULL : R_TIGHT;
  const tailBottom = last ? R_FULL : R_TIGHT;

  return (
    <View
      style={{
        alignSelf: mine ? "flex-end" : "flex-start",
        maxWidth: "78%",
        marginTop: first ? 10 : 2,
      }}
    >
      <Pressable
        onPress={onReveal}
        accessibilityRole="text"
        accessibilityLabel={`${mine ? "You" : "Them"}, ${spoken(row.createdAt)}. ${row.body}`}
        style={{
          paddingHorizontal: 12,
          paddingVertical: 8,
          backgroundColor: mine ? colors.signalFaint : colors.panel,
          borderWidth: 1,
          borderColor: failed ? colors.amber : mine ? colors.signalDim : colors.hairline,
          borderTopLeftRadius: mine ? R_FULL : tailTop,
          borderBottomLeftRadius: mine ? R_FULL : tailBottom,
          borderTopRightRadius: mine ? tailTop : R_FULL,
          borderBottomRightRadius: mine ? tailBottom : R_FULL,
          opacity: sending ? 0.55 : 1,
        }}
      >
        <Text style={{ fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.ink }}>
          {row.body}
        </Text>
      </Pressable>

      {/*
        THE TIME, ON REQUEST. Not on every bubble, because the thread is
        already in order and the dividers already carry the jumps -- but
        reachable, because "when exactly did they say that" is a real
        question and the answer should not require leaving the screen.
      */}
      {revealed && !failed && (
        <Text style={[type.metaSm, { alignSelf: mine ? "flex-end" : "flex-start", marginTop: 3 }]}>
          {clock(row.createdAt)}
        </Text>
      )}

      {/*
        A FAILURE BELONGS TO THE MESSAGE THAT FAILED. The old version put
        the draft back in the box and printed one line at the bottom of the
        screen, which tells you something broke without telling you which
        thing, and loses the ordering of what you wrote. The retry is on the
        message, and the text is still in it.
      */}
      {failed && (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Message not sent. Tap to try again."
          style={({ pressed }) => ({
            minHeight: 28,
            justifyContent: "center",
            alignSelf: mine ? "flex-end" : "flex-start",
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text style={{ fontFamily: font.medium, fontSize: 13, color: colors.amber }}>
            Not sent. Tap to try again.
          </Text>
        </Pressable>
      )}
    </View>
  );
}
