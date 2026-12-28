/*
Pieces both sides of sharing draw.

These used to live inside CareSheet, which was one modal holding the patient
view and the clinician view stacked on top of each other. That worked while
sharing was a row in Settings. It stopped working the moment the two sides
became different apps: a patient has a Care tab, a clinician has Patients
and Messages, and the three screens want the same card, the same switch and
the same rule for what to call somebody.

NAMING IS A REAL PROBLEM HERE and `partyName` is the whole answer to it. A
grant can be minted before the other person exists, so for most of its life
the clinician side of it is null. The fallbacks run from most to least
personal and the last one is deliberately not "Unknown": a card headed
Unknown reads as something having gone wrong, when in fact nothing has and
the invite is simply still in the post.
*/
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { SCOPES, type ShareGrant } from "../lib/sharing";
import { HIT, colors, font, radii, space, type } from "../theme";

export function partyName(g: ShareGrant, side: "clinician" | "patient"): string {
  return g[side]?.name || g[side]?.email || g.label || "Invited";
}


/** The categories a grant actually carries, as a sentence. */
export function grantedScopes(g: ShareGrant): string {
  if (g.revokedAt) return "Access ended";
  const on = SCOPES.filter((s) => g[s.key]).map((s) => s.label);
  return on.length ? on.join(" · ") : "Nothing shared";
}

export function Card({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors.hairline,
        backgroundColor: colors.panel,
        borderRadius: radii.md,
        padding: space.md,
        gap: space.sm,
      }}
    >
      {children}
    </View>
  );
}

/**
 * A text action inside a card. Plain text rather than a Button because a
 * card with three filled buttons in it reads as three decisions of equal
 * weight, when one of them is "have a look" and one of them is "end this".
 */
export function CardAction({
  label, onPress, tone = "signal",
}: {
  label: string;
  onPress: () => void;
  tone?: "signal" | "quiet" | "warn";
}) {
  const color =
    tone === "warn" ? colors.amber : tone === "quiet" ? colors.ink3 : colors.signalInk;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={HIT}
      accessibilityRole="button"
      style={({ pressed }) => ({ minHeight: 36, justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
    >
      <Text style={{ fontFamily: tone === "warn" ? font.bold : font.medium, fontSize: 14, color }}>
        {label}
      </Text>
    </Pressable>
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
