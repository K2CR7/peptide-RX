/*
ONE DAY, NUTRIENT BY NUTRIENT.

Every nutrient Fuel tracks, grouped the way a nutrition label groups them,
each with the day's total and, where the person has chosen a reference
group, the published Dietary Reference Intake beside it. Tap a row for the
foods it came from.

HOW THIS STAYS ON THE RIGHT SIDE OF ADVICE. The figures are the DRI tables
as published, named as what they are (RDA, AI, UL), for a group the person
picked. Nothing here is computed from their body, their goals or their
peptides. The words are neutral: a bar is filled or it is not, and an
amount above an upper level says so in the table's own terms. There is no
"low", no "deficient" and no "you should". Choosing "Amounts only" removes
every reference figure from the screen.

AND NULL IS STILL NOT ZERO. A row says how many foods had no figure for
that nutrient, and the top of the screen says how many entries were typed
in by hand and so count toward calories and macros only.
*/
import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PhoneModalFrame } from "./PhoneModalFrame";
import { Disclosure } from "./icons";
import type { FoodEntry } from "../lib/food";
import {
  NUTRIENTS,
  NUTRIENT_GROUPS,
  REFERENCE_GROUPS,
  type Nutrient,
  type NutrientTotal,
  type Reference,
  type ReferenceGroup,
  formatAmount,
  referenceFor,
  referenceLabel,
  sumNutrients,
} from "../lib/nutrients";
import { useUpdateProfile } from "../lib/queries";
import { useAuthStore } from "../store/authStore";
import { HIT, colors, font, radii, space, type } from "../theme";

export function NutrientReport({
  visible, dayLabel, entries, onClose,
}: {
  visible: boolean;
  dayLabel: string;
  entries: FoodEntry[];
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const reference = (user?.nutrientReference ?? null) as ReferenceGroup | null;
  const [choosing, setChoosing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const { totals, typed } = useMemo(() => sumNutrients(entries), [entries]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <PhoneModalFrame backgroundColor={colors.bg}>
        <View style={{ flex: 1 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: space.xl,
              paddingVertical: space.md,
              borderBottomWidth: 1,
              borderBottomColor: colors.hairline,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={type.headingSm}>Nutrients</Text>
              <Text style={type.metaSm}>{dayLabel}</Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={HIT}
              accessibilityRole="button"
              style={({ pressed }) => ({ minHeight: 40, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
            >
              <Text style={{ fontFamily: font.medium, fontSize: 16, color: colors.signalInk }}>Done</Text>
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={{
              padding: space.xl,
              paddingBottom: Math.max(insets.bottom, space.lg) + space.section,
              gap: space.xl,
            }}
          >
            <Pressable
              onPress={() => setChoosing((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: choosing }}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: space.md,
                padding: space.lg,
                borderRadius: radii.xl,
                borderWidth: 1,
                borderColor: colors.hairline,
                backgroundColor: pressed ? colors.panelRaised : colors.panel,
              })}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.label}>Compared with</Text>
                <Text style={{ fontFamily: font.medium, fontSize: 16, color: colors.ink }}>
                  {reference ? `${referenceLabel(reference)}, Dietary Reference Intakes` : "Amounts only"}
                </Text>
              </View>
              <Text style={{ fontFamily: font.medium, fontSize: 15, color: colors.signalInk }}>
                {choosing ? "Close" : "Change"}
              </Text>
            </Pressable>

            {choosing && <ReferencePicker current={reference} onPicked={() => setChoosing(false)} />}

            {entries.length === 0 ? (
              <Text style={type.meta}>Nothing logged this day.</Text>
            ) : typed > 0 ? (
              <Text style={type.meta}>
                {typed === 1 ? "1 entry was" : `${typed} entries were`} typed in by hand, so{" "}
                {typed === 1 ? "it counts" : "they count"} toward energy and macros only.
              </Text>
            ) : null}

            {NUTRIENT_GROUPS.map((g) => (
              <View key={g} style={{ gap: space.sm }}>
                <Text style={type.label}>{g}</Text>
                <View
                  style={{
                    borderRadius: radii.xl,
                    borderWidth: 1,
                    borderColor: colors.hairline,
                    backgroundColor: colors.panel,
                    overflow: "hidden",
                  }}
                >
                  {NUTRIENTS.filter((n) => n.group === g).map((n, i) => (
                    <NutrientRow
                      key={n.key}
                      first={i === 0}
                      nutrient={n}
                      total={totals[n.key]}
                      reference={referenceFor(n.key, reference)}
                      open={open === n.key}
                      onToggle={() => setOpen((cur) => (cur === n.key ? null : n.key))}
                    />
                  ))}
                </View>
              </View>
            ))}

            <Text style={type.metaSm}>
              Reference values are the Dietary Reference Intakes of the National Academies, as
              published by the NIH Office of Dietary Supplements. RDA: Recommended Dietary
              Allowance. AI: Adequate Intake. UL: Tolerable Upper Intake Level. For tracking, not
              dietary advice.
            </Text>
          </ScrollView>
        </View>
      </PhoneModalFrame>
    </Modal>
  );
}

function NutrientRow({
  nutrient, total, reference, first, open, onToggle,
}: {
  nutrient: Nutrient;
  total: NutrientTotal;
  reference: Reference | null;
  first: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const { amount, missing, sources } = total;
  const share = reference ? amount / reference.value : null;
  const over = reference?.upper && amount > reference.upper.value;
  const hasAny = amount > 0 || sources.length > 0;

  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: colors.hairline }}>
      <Pressable
        onPress={onToggle}
        disabled={sources.length === 0}
        accessibilityRole="button"
        accessibilityState={{ expanded: open, disabled: sources.length === 0 }}
        accessibilityLabel={
          `${nutrient.label}, ${formatAmount(amount, nutrient.unit)}` +
          (reference ? `, ${Math.round((share ?? 0) * 100)} percent of the ${reference.kind}` : "") +
          (over ? `, above the ${reference!.upper!.kind}` : "")
        }
        style={({ pressed }) => ({
          paddingVertical: 12,
          paddingHorizontal: space.lg,
          gap: 8,
          backgroundColor: pressed ? colors.panelRaised : colors.panel,
        })}
      >
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: space.sm }}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={{ fontFamily: font.medium, fontSize: 15, color: colors.ink }}>{nutrient.label}</Text>
            {sources.length > 0 && <Disclosure size={12} color={colors.ink3} open={open} />}
          </View>
          <Text style={{ fontFamily: font.numeralMedium, fontSize: 15, color: hasAny ? colors.ink : colors.ink3 }}>
            {formatAmount(amount, nutrient.unit)}
          </Text>
          {reference && (
            <Text style={{ fontFamily: font.numeralMedium, fontSize: 14, color: colors.ink3, minWidth: 44, textAlign: "right" }}>
              {Math.round((share ?? 0) * 100)}%
            </Text>
          )}
        </View>

        {reference && (
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.signalFaint, overflow: "hidden" }}>
            <View
              style={{
                width: `${Math.min(100, Math.round((share ?? 0) * 100))}%`,
                height: 6,
                borderRadius: 3,
                backgroundColor: over ? colors.amber : colors.signal,
              }}
            />
          </View>
        )}

        {(reference || missing > 0) && (
          <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
            {reference && (
              <Text style={type.metaSm}>
                {reference.kind} {formatAmount(reference.value, nutrient.unit)}
                {reference.upper ? ` · ${reference.upper.kind} ${formatAmount(reference.upper.value, nutrient.unit)}` : ""}
              </Text>
            )}
            {over && (
              <Text style={[type.metaSm, { color: colors.amber }]}>Above the {reference!.upper!.kind}</Text>
            )}
            {missing > 0 && (
              <Text style={type.metaSm}>
                {missing === 1 ? "1 food has" : `${missing} foods have`} no figure
              </Text>
            )}
          </View>
        )}
      </Pressable>

      {open && sources.length > 0 && (
        <View style={{ paddingHorizontal: space.lg, paddingBottom: 12, gap: 6 }}>
          {sources.slice(0, 5).map((s) => (
            <View key={s.id} style={{ flexDirection: "row", gap: space.sm }}>
              <Text numberOfLines={1} style={[type.metaSm, { flex: 1, color: colors.ink2 }]}>{s.meal}</Text>
              <Text style={[type.metaSm, { color: colors.ink2 }]}>{formatAmount(s.amount, nutrient.unit)}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/*
  Sex and adult age band, the way the DRI tables are published, or no
  reference at all. Saved on tap, like the rest of Settings.
*/
function ReferencePicker({ current, onPicked }: { current: ReferenceGroup | null; onPicked: () => void }) {
  const update = useUpdateProfile();
  const pick = (g: ReferenceGroup | null) => {
    update.mutate({ nutrientReference: g }, { onSuccess: onPicked });
  };
  const option = (g: ReferenceGroup | null, label: string) => {
    const selected = current === g;
    return (
      <Pressable
        key={g ?? "none"}
        onPress={() => pick(g)}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        style={({ pressed }) => ({
          minHeight: 44,
          paddingHorizontal: 14,
          justifyContent: "center",
          borderRadius: 22,
          borderWidth: selected ? 1.5 : 1,
          borderColor: selected ? colors.signalInk : colors.hairline2,
          backgroundColor: selected ? colors.signalFaint : pressed ? colors.panelRaised : colors.panel,
        })}
      >
        <Text style={{ fontFamily: selected ? font.semibold : font.regular, fontSize: 15, color: selected ? colors.signalInk : colors.ink2 }}>
          {label}
        </Text>
      </Pressable>
    );
  };
  return (
    <View style={{ gap: space.md }}>
      {(["F", "M"] as const).map((s) => (
        <View key={s} style={{ gap: space.xs }}>
          <Text style={type.label}>{s === "F" ? "Women" : "Men"}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
            {REFERENCE_GROUPS.filter((g) => g.startsWith(s)).map((g) =>
              option(g, g.slice(1).replace("-", "–")),
            )}
          </View>
        </View>
      ))}
      <View style={{ flexDirection: "row" }}>{option(null, "Amounts only")}</View>
      {update.isError && <Text style={type.error}>Could not save that.</Text>}
    </View>
  );
}
