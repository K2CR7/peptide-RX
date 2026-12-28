/*
Pieces both sides of sharing draw.

These used to live inside CareSheet, which was one modal holding the patient
view and the clinician view stacked on top of each other. That worked while
sharing was a row in Settings. It stopped working the moment the two sides
became different apps: a patient has a Care tab, a clinician has Patients
and Messages, and the three screens want the same row, the same name rule
and the same way of saying how long ago something happened.

NAMING IS A REAL PROBLEM HERE and `partyName` is the whole answer to it. A
grant can be minted before the other person exists, so for most of its life
the clinician side of it is null. The fallbacks run from most to least
personal and the last one is deliberately not "Unknown": a card headed
Unknown reads as something having gone wrong, when in fact nothing has and
the invite is simply still in the post.

WHAT WENT FROM THIS FILE. `Card` and `CardAction` -- a bordered box with
one to three text links in it -- were how every row on both list screens
was drawn, and they are the reason those screens read as a settings page
rather than as an app. A conversation is not a card with a link called
"Open conversation" on it; it is a row you touch. `ConversationRow` below
is what replaced them on both sides.
*/
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { SCOPES, type ShareGrant } from "../lib/sharing";
import { colors, font, radii, space, type } from "../theme";

export function partyName(g: ShareGrant, side: "clinician" | "patient"): string {
  return g[side]?.name || g[side]?.email || g.label || "Invited";
}

/** The categories a grant actually carries, as a sentence. */
export function grantedScopes(g: ShareGrant): string {
  if (g.revokedAt) return "Access ended";
  const on = SCOPES.filter((s) => g[s.key]).map((s) => s.label);
  return on.length ? on.join(" · ") : "Nothing shared";
}

/*
  HOW LONG AGO, in the shape a list wants rather than the shape a message
  wants.

  A thread writes "Today" and a clock time because it has the room and the
  reader is inside the conversation. A row in a list has about four
  characters at the end of a line, so it says 4m, 2h, Tue, 12 Mar -- the
  convention every mail and messaging list uses, and the reason is the
  same: the time is there to rank the rows, not to be read precisely.
*/
export function ago(iso: string): string {
  const then = new Date(iso);
  const mins = Math.floor((Date.now() - then.getTime()) / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return then.toLocaleDateString(undefined, { weekday: "short" });
  if (then.getFullYear() === new Date().getFullYear()) {
    return then.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  return then.toLocaleDateString(undefined, { month: "short", year: "2-digit" });
}

/**
 * Somebody's initials, as the thing a row leads with.
 *
 * NOT AN AVATAR, and it should not grow into one. There are no photographs
 * in this product and adding an upload so a list can have circles on it
 * would be a feature built for a decoration. Initials off the name the
 * person actually gave are honest, never missing, and tell two patients
 * called J apart at a glance.
 */
export function Initials({ name, tone = "quiet" }: { name: string; tone?: "quiet" | "signal" }) {
  const letters = name
    .replace(/[^\p{L}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <View
      style={{
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: tone === "signal" ? colors.signalFaint : colors.panel,
        borderWidth: 1,
        borderColor: tone === "signal" ? colors.signalDim : colors.hairline,
      }}
    >
      <Text
        style={{
          fontFamily: font.semibold,
          fontSize: 13,
          letterSpacing: 0.4,
          color: tone === "signal" ? colors.signalInk : colors.ink2,
        }}
      >
        {letters || "?"}
      </Text>
    </View>
  );
}

/**
 * One conversation in a list of them.
 *
 * The whole row is the control. The version this replaced was a bordered
 * card with the name in it and a text link underneath reading "Open
 * conversation", which is a button explaining what touching the thing
 * above it would have done anyway, and it made eight conversations into
 * eight boxes with sixteen things to read.
 *
 * What a row has to carry is fixed by every mail and message list ever
 * shipped: who, the last thing said, when, and whether anything is
 * waiting. Unread is weight plus a count, never colour alone -- per the
 * measurement in theme.ts, this app may not encode state in hue.
 */
export function ConversationRow({
  name, preview, at, unread = 0, muted = false, onPress,
}: {
  name: string;
  /** The last line of the conversation, already prefixed if it was yours. */
  preview: string | null;
  /** When that line was written. Omitted for a thread with nothing in it. */
  at: string | null;
  unread?: number;
  /** A finished relationship: still readable, no longer live. */
  muted?: boolean;
  onPress: () => void;
}) {
  const has = unread > 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        `${name}.` +
        (has ? ` ${unread} unread.` : "") +
        (preview ? ` Last message: ${preview}` : " No messages yet.") +
        (muted ? " Sharing has ended." : "")
      }
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        paddingVertical: space.md,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Initials name={name} tone={has ? "signal" : "quiet"} />

      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: space.sm }}>
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              fontFamily: has ? font.bold : font.semibold,
              fontSize: 15,
              color: colors.ink,
            }}
          >
            {name}
          </Text>
          {at && <Text style={type.metaSm}>{ago(at)}</Text>}
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              fontFamily: has ? font.medium : font.regular,
              fontSize: 13,
              lineHeight: 18,
              color: has ? colors.ink2 : colors.ink3,
            }}
          >
            {preview ?? (muted ? "No messages. Sharing ended." : "No messages yet")}
          </Text>

          {has && (
            <View
              style={{
                minWidth: 20,
                height: 20,
                paddingHorizontal: 6,
                borderRadius: 10,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.signal,
              }}
            >
              <Text style={{ fontFamily: font.bold, fontSize: 11, color: colors.onSignal }}>
                {unread > 99 ? "99+" : unread}
              </Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

/** A hairline between rows, inset past the initials so the list reads as a
    list rather than as a stack of separate things. */
export function RowRule() {
  return (
    <View style={{ height: 1, backgroundColor: colors.hairline, marginLeft: 38 + space.md }} />
  );
}

/** An empty state that says what would be here, not that something failed. */
export function Blank({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: colors.hairline2,
        borderRadius: radii.md,
        padding: space.lg,
      }}
    >
      <Text style={[type.meta, { textAlign: "center" }]}>{children}</Text>
    </View>
  );
}

/*
  HOW LONG A CODE HAS LEFT.

  An invite code is live for 72 hours and nothing on either screen said so.
  That is the difference between "read this to your doctor on Friday" and
  "read this to your doctor and watch them be told it is not valid", and
  the server deliberately cannot tell them which it was -- one message for
  every failure, so the box cannot be used to discover live codes. The only
  place that honesty can be paid for is here, before it is handed over.
*/
export function expiresIn(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "Expired";
  const hours = Math.floor(ms / 3_600_000);
  if (hours < 1) return "Expires within the hour";
  if (hours < 24) return `Expires in ${hours}h`;
  const days = Math.round(hours / 24);
  return `Expires in ${days} ${days === 1 ? "day" : "days"}`;
}
