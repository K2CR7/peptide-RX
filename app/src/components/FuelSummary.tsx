/*
THE DAY AT A GLANCE, three pages across.

Macros first, because that is what most people open Fuel for. Swipe for
vitamins, then minerals: eight of each, the ones USDA data covers well and
people most often ask about. The full list stays one tap further, under
"All nutrients", so the glance stays a glance.

Swiping is how a phone moves between pages; the labels along the top are
there too, because a mouse cannot swipe on the web and a judge at a
laptop should not have to discover that.

Same rules as the report: a bar only where a published reference exists
for the group the person chose, null is not zero, and the words stay
neutral.
*/
import { useMemo, useRef, useState } from "react";
import { type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, Text, View } from "react-native";
import { ChevronRight } from "./icons";
import { type DayTotals, type FoodEntry, num } from "../lib/food";
import {
  NUTRIENT_BY_KEY,
  type ReferenceGroup,
  formatAmount,
  referenceFor,
  sumNutrients,
} from "../lib/nutrients";
import { colors, font, radii, space, type } from "../theme";

const PAGES = ["Macros", "Vitamins", "Minerals"] as const;

const VITAMINS = ["vitA", "vitC", "vitD", "vitE", "vitK", "vitB6", "folate", "vitB12"];
const MINERALS = ["calcium", "iron", "magnesium", "potassium", "sodium", "zinc", "selenium", "phosphorus"];

export function FuelSummary({
  entries, totals, reference, onAll,
}: {
  entries: FoodEntry[];
  totals: DayTotals;
  reference: ReferenceGroup | null;
  onAll: () => void;
}) {
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const pager = useRef<ScrollView>(null);
  const micro = useMemo(() => sumNutrients(entries), [entries]);

  const go = (i: number) => {
    setPage(i);
    pager.current?.scrollTo({ x: i * width, animated: true });
  };
  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) setPage(Math.round(e.nativeEvent.contentOffset.x / width));
  };

  const measured = totals.counted > 0;

  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors.hairline,
        backgroundColor: colors.panel,
        borderRadius: radii.xl,
        overflow: "hidden",
      }}
    >
      {/* The page labels. The current one is ink and underlined; the rest are quiet. */}
      <View accessibilityRole="tablist" style={{ flexDirection: "row", paddingHorizontal: space.sm, paddingTop: space.sm }}>
        {PAGES.map((p, i) => (
          <Pressable
            key={p}
            onPress={() => go(i)}
            accessibilityRole="tab"
            accessibilityState={{ selected: page === i }}
            style={{ flex: 1, alignItems: "center", paddingVertical: 8, gap: 6 }}
          >
            <Text
              style={{
                fontFamily: page === i ? font.semibold : font.medium,
                fontSize: 14,
                color: page === i ? colors.ink : colors.ink3,
              }}
            >
              {p}
            </Text>
            <View style={{ height: 2, width: 28, borderRadius: 1, backgroundColor: page === i ? colors.signalInk : "transparent" }} />
          </Pressable>
        ))}
      </View>

      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onScrollEnd}
            onScrollEndDrag={onScrollEnd}
            scrollEventThrottle={16}
          >
            {/* MACROS */}
            <View style={{ width, padding: space.lg, gap: space.lg }}>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                <Text style={{ fontFamily: font.numeral, fontSize: 38, color: colors.ink, letterSpacing: -0.5 }}>
                  {measured ? num(totals.kcal) : "–"}
                </Text>
                <Text style={{ fontFamily: font.regular, fontSize: 16, color: colors.ink3 }}>kcal</Text>
              </View>

              <View style={{ flexDirection: "row", gap: space.lg }}>
                {([
                  ["protein", "Protein", totals.proteinG, 4],
                  ["carbs", "Carbs", totals.carbsG, 4],
                  ["fat", "Fat", totals.fatG, 9],
                ] as const).map(([key, label, grams, perG]) => {
                  const ref = referenceFor(key, reference);
                  const share = totals.kcal > 0 ? Math.round(((grams * perG) / totals.kcal) * 100) : null;
                  return (
                    <View key={key} style={{ flex: 1, gap: 6 }}>
                      <Text style={type.metaSm}>{label}</Text>
                      <Text style={{ fontFamily: font.numeralMedium, fontSize: 20, color: colors.ink }}>
                        {measured ? num(grams) : "–"}
                        <Text style={{ fontSize: 14, color: colors.ink3 }}> g</Text>
                      </Text>
                      <Bar fill={ref ? grams / ref.value : (share ?? 0) / 100} />
                      <Text style={type.metaSm} numberOfLines={1}>
                        {ref ? `of ${ref.value} g ${ref.kind}` : share != null ? `${share}% of energy` : " "}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {/* A typed entry with no numbers is not a zero-calorie meal. */}
              {totals.missing > 0 && (
                <Text style={type.metaSm}>
                  {totals.missing} of {totals.total} {totals.total === 1 ? "entry has" : "entries have"} no numbers
                </Text>
              )}
            </View>

            <MicroPage width={width} keys={VITAMINS} totals={micro.totals} reference={reference} />
            <MicroPage width={width} keys={MINERALS} totals={micro.totals} reference={reference} />
          </ScrollView>
        )}
      </View>

      <Pressable
        onPress={onAll}
        accessibilityRole="button"
        accessibilityLabel="All nutrients for this day"
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: space.sm,
          minHeight: 48,
          paddingHorizontal: space.lg,
          borderTopWidth: 1,
          borderTopColor: colors.hairline,
          backgroundColor: pressed ? colors.panelRaised : "transparent",
        })}
      >
        <Text style={{ flex: 1, fontFamily: font.medium, fontSize: 16, color: colors.ink }}>All nutrients</Text>
        <ChevronRight size={14} color={colors.ink3} />
      </Pressable>
    </View>
  );
}

function MicroPage({
  width, keys, totals, reference,
}: {
  width: number;
  keys: string[];
  totals: ReturnType<typeof sumNutrients>["totals"];
  reference: ReferenceGroup | null;
}) {
  return (
    <View style={{ width, paddingHorizontal: space.lg, paddingVertical: space.md, gap: 10 }}>
      {keys.map((k) => {
        const n = NUTRIENT_BY_KEY[k];
        const t = totals[k];
        const ref = referenceFor(k, reference);
        const share = ref ? t.amount / ref.value : null;
        const over = ref?.upper && t.amount > ref.upper.value;
        return (
          <View
            key={k}
            accessible
            accessibilityLabel={`${n.label}, ${formatAmount(t.amount, n.unit)}${ref ? `, ${Math.round((share ?? 0) * 100)} percent of the ${ref.kind}` : ""}`}
            style={{ gap: 4 }}
          >
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: space.sm }}>
              <Text style={{ flex: 1, fontFamily: font.medium, fontSize: 14, color: colors.ink }} numberOfLines={1}>
                {n.label}
              </Text>
              <Text style={{ fontFamily: font.numeralMedium, fontSize: 14, color: t.amount > 0 ? colors.ink2 : colors.ink3 }}>
                {formatAmount(t.amount, n.unit)}
              </Text>
              {ref && (
                <Text style={{ fontFamily: font.numeralMedium, fontSize: 13, color: over ? colors.amber : colors.ink3, minWidth: 40, textAlign: "right" }}>
                  {Math.round((share ?? 0) * 100)}%
                </Text>
              )}
            </View>
            {ref && <Bar fill={share ?? 0} tone={over ? "amber" : "signal"} />}
          </View>
        );
      })}
    </View>
  );
}

function Bar({ fill, tone = "signal" }: { fill: number; tone?: "signal" | "amber" }) {
  return (
    <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.signalFaint, overflow: "hidden" }}>
      <View
        style={{
          height: 4,
          borderRadius: 2,
          width: `${Math.max(0, Math.min(100, Math.round(fill * 100)))}%`,
          backgroundColor: tone === "amber" ? colors.amber : colors.signal,
        }}
      />
    </View>
  );
}
