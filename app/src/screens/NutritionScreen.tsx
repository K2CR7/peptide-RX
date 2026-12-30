/*
THE FUEL TAB — what you ate, and when.

────────────────────────────────────────────────────────────────────────
WHAT THIS REPLACED, because the deletion is the point.

The old Fuel tab had no food log in it. It had:

  - a profile form asking for weight, height, age, sex and activity level;
  - a computed "Daily target" built from Mifflin-St Jeor, minus 500 kcal
    for a "cut", with protein fixed at 2.0 g/kg and fat at 25% of calories;
  - a reading of that target against TDEE, going amber if you were over;
  - a button labelled "Build a meal" that sent four macro constraints with
    min/max toggles to a language model and got back something to eat;
  - an encyclopedia of nutrients, each with an amount, a list of benefits
    and foods to get it from, with the ones "worth prioritizing" chosen
    from the peptides in your stack.

Every item on that list is a dietary prescription, in an app whose entire
legal position is that it does not advise. It will not tell you how much
peptide to take and it was confidently telling you to eat 1,840 calories
with 164g of protein and a bowl of pumpkin seeds for the zinc.

The numbers were not even defensible on their own terms. Published clinical
guidance for people on GLP-1 drugs puts protein between 1.2 and 1.6 g/kg
and says in terms that there is no consensus on whether to compute it from
actual, ideal or fat-free mass. Picking 2.0 and printing it as "your
target" is not a summary of that literature, it is a number invented and
then given the authority of a figure on a screen.

And the log it did not have was the one thing it owed. The server has had a
NutritionLog table and a POST route the whole time. Nothing ever called it.
The table was empty, and a provider looking at a patient's shared Nutrition
category was told "Nothing logged yet" about a feature with no way to log.

────────────────────────────────────────────────────────────────────────
WHAT IS HERE INSTEAD.

A log. The day, what went in it, and the totals of whatever was actually
measured. Three facts and no verdicts.

NO TARGET, ANYWHERE. The only comparison on this screen is a person against
their own record: what they averaged over the days they recorded. That
needs no population threshold, asserts nothing about what anybody should
eat, and is the one comparison that is actually about them.

NULL IS NOT ZERO. Most entries carry no numbers, because there is no food
database behind this app and typing "lunch out" has to be a complete
answer. So the total is built from the entries that have figures and the
screen says how many it left out -- see dayTotals in lib/food.ts. A log
that quietly added 180 + nothing + nothing and printed 180 kcal would be
asserting that two of those meals contained no energy.

WHAT ONLY THIS APP CAN SAY. It knows when the injections went in. Clinical
guidance tells people on these drugs to track which foods worsen symptoms,
and the axis every generic tracker is missing is how far into a dose cycle
the meal happened: the same dinner on day one and day six of a weekly dose
is not the same dinner. So an entry says how long after which dose it was
eaten, and stops there. No claim that the gap matters, no suggestion to
eat at a different time.
*/
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AddFoodSheet } from "../components/AddFoodSheet";
import { FoodEntrySheet } from "../components/FoodEntrySheet";
import { NutrientReport } from "../components/NutrientReport";
import { daysBetween } from "../lib/day";
import { ChevronRight, PlusMark } from "../components/icons";
import { Button, ErrorText } from "../components/primitives";
import { TourTarget } from "../components/tour";
import { useFoodLog, useInjectionLogs, useLogFood, useStackItems } from "../lib/queries";
import { type ReferenceGroup, referenceFor } from "../lib/nutrients";
import { useAuthStore } from "../store/authStore";
import {
  type DoseMark,
  type FoodEntry,
  MEAL_GROUPS,
  MEAL_LABEL,
  type MealGroup,
  PORTION_LABEL,
  SYMPTOM_LABEL,
  average,
  dayTotals,
  doseGapLabel,
  entriesOn,
  groupForTime,
  groupOf,
  mealClock,
  num,
  sameDay,
  sinceDose,
} from "../lib/food";
import { HIT, colors, font, radii, space, type } from "../theme";

/** Today, yesterday, then the date. The same rule the thread uses. */
function dayTitle(day: Date): string {
  const today = new Date();
  if (sameDay(day, today)) return "Today";
  const back = daysBetween(day, today);
  if (back === 1) return "Yesterday";
  if (back < 7) return day.toLocaleDateString(undefined, { weekday: "long" });
  return day.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function NutritionScreen() {
  const insets = useSafeAreaInsets();
  const log = useFoodLog();
  const items = useStackItems();
  const doseLogs = useInjectionLogs();
  const create = useLogFood();
  const reference = useAuthStore((s) => (s.user?.nutrientReference ?? null) as ReferenceGroup | null);

  const [day, setDay] = useState(() => new Date());
  const [editing, setEditing] = useState<FoodEntry | null>(null);
  const [repeating, setRepeating] = useState<FoodEntry | null>(null);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState<MealGroup | null>(null);
  const [quickGroup, setQuickGroup] = useState<MealGroup | undefined>(undefined);
  const [report, setReport] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  const all = useMemo(() => log.data ?? [], [log.data]);
  const today = useMemo(() => entriesOn(all, day), [all, day]);
  const totals = useMemo(() => dayTotals(today), [today]);
  const yesterday = useMemo(() => {
    const d = new Date(day);
    d.setDate(d.getDate() - 1);
    return entriesOn(all, d);
  }, [all, day]);

  const avgKcal = useMemo(() => average(all, "kcal", 7), [all]);
  const avgProtein = useMemo(() => average(all, "proteinG", 7), [all]);

  /*
    Doses carry the peptide's name, which lives on the stack item rather
    than on the log, so the two are joined here once instead of per entry.
  */
  const doses: DoseMark[] = useMemo(() => {
    const names = new Map((items.data ?? []).map((i) => [i.id, i.peptideName]));
    return (doseLogs.data ?? []).map((l) => ({
      takenAt: l.takenAt,
      peptideName: names.get(l.stackItemId) ?? "a dose",
    }));
  }, [doseLogs.data, items.data]);

  const isToday = sameDay(day, new Date());
  const shift = (by: number) => {
    const next = new Date(day);
    next.setDate(next.getDate() + by);
    if (next > new Date()) return;
    setDay(next);
  };

  /*
    WHEN A NEW ENTRY HAPPENED. Today: now. A past day: that day, at the
    usual hour for the meal, so adding yesterday's dinner does not land in
    today's log.
  */
  const whenFor = (g: MealGroup, from: Date = day): string | undefined => {
    if (sameDay(from, new Date())) return undefined;
    const d = new Date(from);
    const [h, m] = { BREAKFAST: [8, 0], LUNCH: [12, 30], DINNER: [19, 0], SNACK: [15, 30] }[g];
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };

  const openTyped = (from: FoodEntry | null, g?: MealGroup) => {
    setEditing(null);
    setRepeating(from);
    setQuickGroup(g);
    setOpen(true);
  };

  /*
    COPY YESTERDAY: the same foods, the same amounts, the same meals, at
    the same times of day. Food entries go back as food and grams, so the
    server recomputes them; how a meal sat is not copied, for the reason
    given in FoodEntrySheet.
  */
  const copyYesterday = async () => {
    setCopying(true);
    setCopyError(null);
    try {
      for (const e of [...yesterday].reverse()) {
        const at = new Date(e.loggedAt);
        const when = new Date(day);
        when.setHours(at.getHours(), at.getMinutes(), 0, 0);
        if (when > new Date()) when.setTime(Date.now());
        await create.mutateAsync({
          meal: e.meal,
          loggedAt: when.toISOString(),
          mealGroup: groupOf(e),
          portion: e.portion,
          ...(e.foodId != null && e.grams != null
            ? { foodId: e.foodId, grams: e.grams }
            : { kcal: e.kcal, proteinG: e.proteinG, carbsG: e.carbsG, fatG: e.fatG }),
        });
      }
    } catch {
      setCopyError("Some of it could not be copied.");
    } finally {
      setCopying(false);
    }
  };

  const groups = useMemo(() => {
    const by = new Map<MealGroup, FoodEntry[]>(MEAL_GROUPS.map((g) => [g, []]));
    for (const e of [...today].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))) by.get(groupOf(e))!.push(e);
    return by;
  }, [today]);

  const macro = (key: "protein" | "carbs" | "fat", grams: number) => {
    const ref = referenceFor(key, reference);
    const kcalShare = totals.kcal > 0 ? Math.round(((grams * (key === "fat" ? 9 : 4)) / totals.kcal) * 100) : null;
    return { ref, kcalShare };
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space.xl,
          paddingTop: insets.top + space.xl,
          paddingBottom: space.section,
          gap: space.lg,
        }}
      >
        <Text style={type.title}>Fuel</Text>

        {/*
          THE DAY, AND THE WAY BACK THROUGH THEM.

          Forward is blocked past today rather than hidden, so the control
          does not move around under the thumb: a chevron that disappears on
          the last day is a chevron you aim at and miss.
        */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Pressable
            onPress={() => shift(-1)}
            hitSlop={HIT}
            accessibilityRole="button"
            accessibilityLabel="The day before"
            style={({ pressed }) => ({
              width: 36,
              height: 36,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.6 : 1,
              transform: [{ rotate: "180deg" }],
            })}
          >
            <ChevronRight size={16} color={colors.ink2} />
          </Pressable>

          <Text style={[type.headingSm, { flex: 1, textAlign: "center" }]}>{dayTitle(day)}</Text>

          <Pressable
            onPress={() => shift(1)}
            hitSlop={HIT}
            disabled={isToday}
            accessibilityRole="button"
            accessibilityLabel="The day after"
            accessibilityState={{ disabled: isToday }}
            style={({ pressed }) => ({
              width: 36,
              height: 36,
              alignItems: "center",
              justifyContent: "center",
              opacity: isToday ? 0.25 : pressed ? 0.6 : 1,
            })}
          >
            <ChevronRight size={16} color={colors.ink2} />
          </Pressable>
        </View>

        {/*
          THE DAY'S TOTALS, and only of what was measured. Energy has no
          DRI, so it is a number and nothing to fill. Protein and carbs
          show their RDA bar when a reference group is chosen; fat has no
          RDA and shows its share of the day's energy instead.
        */}
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.hairline,
            backgroundColor: colors.panel,
            borderRadius: radii.xl,
            padding: space.lg,
            gap: space.lg,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
            <Text style={{ fontFamily: font.numeral, fontSize: 38, color: colors.ink, letterSpacing: -0.5 }}>
              {totals.counted > 0 ? num(totals.kcal) : "–"}
            </Text>
            <Text style={{ fontFamily: font.regular, fontSize: 16, color: colors.ink3 }}>kcal</Text>
          </View>

          <View style={{ flexDirection: "row", gap: space.lg }}>
            {([
              ["protein", "Protein", totals.proteinG],
              ["carbs", "Carbs", totals.carbsG],
              ["fat", "Fat", totals.fatG],
            ] as const).map(([key, label, grams]) => {
              const { ref, kcalShare } = macro(key, grams);
              return (
                <View key={key} style={{ flex: 1, gap: 6 }}>
                  <Text style={type.metaSm}>{label}</Text>
                  <Text style={{ fontFamily: font.numeralMedium, fontSize: 20, color: colors.ink }}>
                    {totals.counted > 0 ? num(grams) : "–"}
                    <Text style={{ fontSize: 14, color: colors.ink3 }}> g</Text>
                  </Text>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.signalFaint, overflow: "hidden" }}>
                    <View
                      style={{
                        height: 4,
                        borderRadius: 2,
                        backgroundColor: colors.signal,
                        width: `${Math.min(100, ref ? (grams / ref.value) * 100 : (kcalShare ?? 0))}%`,
                      }}
                    />
                  </View>
                  <Text style={type.metaSm} numberOfLines={1}>
                    {ref ? `of ${ref.value} g ${ref.kind}` : kcalShare != null ? `${kcalShare}% of energy` : " "}
                  </Text>
                </View>
              );
            })}
          </View>

          {/*
            THE HONESTY LINE. Only when it is true: a typed entry with no
            numbers is not a zero-calorie meal, and the total above says so.
          */}
          {totals.missing > 0 && (
            <Text style={type.metaSm}>
              {totals.missing} of {totals.total}{" "}
              {totals.total === 1 ? "entry has" : "entries have"} no numbers
            </Text>
          )}

          <Pressable
            onPress={() => setReport(true)}
            accessibilityRole="button"
            accessibilityLabel="All nutrients for this day"
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: space.sm,
              minHeight: 48,
              marginHorizontal: -space.lg,
              marginBottom: -space.lg,
              paddingHorizontal: space.lg,
              borderTopWidth: 1,
              borderTopColor: colors.hairline,
              borderBottomLeftRadius: radii.xl,
              borderBottomRightRadius: radii.xl,
              backgroundColor: pressed ? colors.panelRaised : "transparent",
            })}
          >
            <Text style={{ flex: 1, fontFamily: font.medium, fontSize: 16, color: colors.ink }}>All nutrients</Text>
            <Text style={type.meta}>Vitamins, minerals, fats</Text>
            <ChevronRight size={14} color={colors.ink3} />
          </Pressable>
        </View>

        {/*
          THE ONLY OTHER COMPARISON: them against their own record, over
          the days they actually logged. Days with nothing in them are not
          zero-calorie days, so they are not in the divisor.
        */}
        {(avgKcal || avgProtein) && (
          <Text style={type.metaSm}>
            {avgKcal ? `${num(avgKcal.value)} kcal` : ""}
            {avgKcal && avgProtein ? " · " : ""}
            {avgProtein ? `${num(avgProtein.value)}g protein` : ""}
            {" a day, over "}
            {(avgKcal ?? avgProtein)!.days}
            {(avgKcal ?? avgProtein)!.days === 1 ? " logged day" : " logged days"}
          </Text>
        )}

        <TourTarget id="fuel-log">
          <Button
            label="Add food"
            icon={<PlusMark size={16} color={colors.onSignal} />}
            onPress={() => setAdding(isToday ? groupForTime(new Date()) : "LUNCH")}
          />
        </TourTarget>

        {today.length === 0 && yesterday.length > 0 && (
          <View style={{ gap: space.xs }}>
            <Button
              variant="secondary"
              label={`Copy ${isToday ? "yesterday" : "the day before"} (${yesterday.length} ${yesterday.length === 1 ? "item" : "items"})`}
              onPress={copyYesterday}
              loading={copying}
            />
            <ErrorText>{copyError}</ErrorText>
          </View>
        )}

        {MEAL_GROUPS.map((g) => {
          const list = groups.get(g)!;
          const kcal = list.reduce((t, e) => t + (e.kcal ?? 0), 0);
          return (
            <View key={g} style={{ gap: space.sm }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <Text style={[type.headingSm, { flex: 1 }]}>{MEAL_LABEL[g]}</Text>
                {kcal > 0 && <Text style={type.meta}>{num(kcal)} kcal</Text>}
                <Pressable
                  onPress={() => setAdding(g)}
                  hitSlop={HIT}
                  accessibilityRole="button"
                  accessibilityLabel={`Add to ${MEAL_LABEL[g]}`}
                  style={({ pressed }) => ({
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: "center",
                    justifyContent: "center",
                    borderWidth: 1,
                    borderColor: colors.hairline2,
                    backgroundColor: pressed ? colors.signalFaint : colors.panel,
                  })}
                >
                  <PlusMark size={14} color={colors.signalInk} />
                </Pressable>
              </View>
              {list.length > 0 && (
                <View
                  style={{
                    borderWidth: 1,
                    borderColor: colors.hairline,
                    backgroundColor: colors.panel,
                    borderRadius: radii.xl,
                    overflow: "hidden",
                  }}
                >
                  {list.map((e, i) => (
                    <EntryRow
                      key={e.id}
                      entry={e}
                      first={i === 0}
                      doses={doses}
                      onPress={() => {
                        setRepeating(null);
                        setEditing(e);
                        setOpen(true);
                      }}
                    />
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>

      <AddFoodSheet
        visible={adding !== null}
        group={adding ?? "SNACK"}
        loggedAt={adding ? whenFor(adding) : undefined}
        entries={all}
        onRepeat={(e) => {
          const g = adding ?? undefined;
          setAdding(null);
          openTyped(e, g);
        }}
        onQuickAdd={() => {
          const g = adding ?? undefined;
          setAdding(null);
          openTyped(null, g);
        }}
        onClose={() => setAdding(null)}
      />

      <FoodEntrySheet
        visible={open}
        entry={editing}
        prefill={repeating}
        group={quickGroup}
        loggedAt={!editing && quickGroup ? whenFor(quickGroup) : undefined}
        onClose={() => {
          setOpen(false);
          setEditing(null);
          setRepeating(null);
        }}
      />

      <NutrientReport visible={report} dayLabel={dayTitle(day)} entries={today} onClose={() => setReport(false)} />
    </View>
  );
}

/**
 * One entry.
 *
 * The second line is assembled from whatever the entry actually carries and
 * is omitted entirely when it carries none of it, so a bare "lunch out" is
 * one line rather than a row with three empty fields in it.
 */
function EntryRow({
  entry, first, doses, onPress,
}: {
  entry: FoodEntry;
  first: boolean;
  doses: DoseMark[];
  onPress: () => void;
}) {
  const gap = sinceDose(entry, doses);

  const parts: string[] = [];
  if (entry.portion) parts.push(PORTION_LABEL[entry.portion]);
  if (entry.proteinG !== null) parts.push(`${num(entry.proteinG)}g protein`);
  if (entry.symptom !== null) parts.push(SYMPTOM_LABEL[entry.symptom]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        `${entry.meal}, ${mealClock(entry.loggedAt)}.` +
        (entry.kcal !== null ? ` ${entry.kcal} calories.` : "") +
        (parts.length ? ` ${parts.join(". ")}.` : "") +
        (gap ? ` ${doseGapLabel(gap)}.` : "") +
        " Edit."
      }
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        padding: space.md,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.hairline,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text style={[type.metaSm, { width: 58 }]}>{mealClock(entry.loggedAt)}</Text>

      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 15, color: colors.ink }}>
          {entry.meal}
        </Text>
        {parts.length > 0 && (
          <Text style={type.metaSm} numberOfLines={1}>
            {parts.join(" · ")}
          </Text>
        )}
        {/*
          HOW FAR INTO THE DOSE CYCLE. Stated, and nothing more -- the
          pattern, if there is one, is for the person and whoever they share
          with to notice. This app does not get to say that a hard day three
          means anything.
        */}
        {gap && <Text style={type.metaSm}>{doseGapLabel(gap)}</Text>}
      </View>

      {entry.kcal !== null && (
        <Text style={{ fontFamily: font.numeralMedium, fontSize: 16, color: colors.ink2 }}>
          {num(entry.kcal)}
        </Text>
      )}
    </Pressable>
  );
}
