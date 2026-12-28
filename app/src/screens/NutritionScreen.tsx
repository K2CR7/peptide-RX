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
import { FoodEntrySheet } from "../components/FoodEntrySheet";
import { ChevronRight, PlusMark } from "../components/icons";
import { Blank } from "../components/careBits";
import { SectionLabel } from "../components/primitives";
import { TourTarget } from "../components/tour";
import { useFoodLog, useInjectionLogs, useStackItems } from "../lib/queries";
import {
  type DoseMark,
  type FoodEntry,
  PORTION_LABEL,
  SYMPTOM_LABEL,
  average,
  dayTotals,
  doseGapLabel,
  entriesOn,
  mealClock,
  num,
  recentTitles,
  sameDay,
  sinceDose,
  startOfDay,
} from "../lib/food";
import { HIT, colors, font, radii, space, type } from "../theme";

/** Today, yesterday, then the date. The same rule the thread uses. */
function dayTitle(day: Date): string {
  const today = new Date();
  if (sameDay(day, today)) return "Today";
  const back = Math.round((startOfDay(today).getTime() - startOfDay(day).getTime()) / 86_400_000);
  if (back === 1) return "Yesterday";
  if (back < 7) return day.toLocaleDateString(undefined, { weekday: "long" });
  return day.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function NutritionScreen() {
  const insets = useSafeAreaInsets();
  const log = useFoodLog();
  const items = useStackItems();
  const doseLogs = useInjectionLogs();

  const [day, setDay] = useState(() => new Date());
  const [editing, setEditing] = useState<FoodEntry | null>(null);
  const [repeating, setRepeating] = useState<FoodEntry | null>(null);
  const [open, setOpen] = useState(false);

  const all = useMemo(() => log.data ?? [], [log.data]);
  const today = useMemo(() => entriesOn(all, day), [all, day]);
  const totals = useMemo(() => dayTotals(today), [today]);
  const recents = useMemo(() => recentTitles(all), [all]);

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

  const add = (from: FoodEntry | null) => {
    setEditing(null);
    setRepeating(from);
    setOpen(true);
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
          THE DAY'S TOTALS, and only of what was measured.

          Hidden entirely when nothing in the day carries a figure, rather
          than drawn as a row of zeros. "0 kcal" under three logged meals is
          a false statement; no total at all is an honest one.
        */}
        {totals.counted > 0 && (
          <View
            style={{
              borderWidth: 1,
              borderColor: colors.hairline,
              backgroundColor: colors.panel,
              borderRadius: radii.md,
              padding: space.lg,
              gap: space.sm,
            }}
          >
            <Text style={type.label}>Logged</Text>

            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space.lg }}>
              <Text style={{ fontFamily: font.numeral, fontSize: 38, color: colors.ink, letterSpacing: -0.5 }}>
                {num(totals.kcal)}
                <Text style={{ fontSize: 15, color: colors.ink3 }}> kcal</Text>
              </Text>
              {totals.proteinG > 0 && (
                <Text
                  style={{
                    fontFamily: font.numeralMedium,
                    fontSize: 22,
                    color: colors.ink2,
                    paddingBottom: 4,
                  }}
                >
                  {num(totals.proteinG)}
                  <Text style={{ fontSize: 13, color: colors.ink3 }}>g protein</Text>
                </Text>
              )}
            </View>

            {/*
              THE HONESTY LINE. Only when it is true, and it is true often:
              most entries in a database-free log carry no numbers at all.
              Without it the total above is a confident claim about a day
              that was mostly not measured.
            */}
            {totals.missing > 0 && (
              <Text style={type.metaSm}>
                {totals.missing} of {totals.total}{" "}
                {totals.total === 1 ? "entry has" : "entries have"} no numbers
              </Text>
            )}
          </View>
        )}

        {/*
          THE ONLY COMPARISON ON THIS SCREEN: them against their own record,
          over the days they actually logged. Days with nothing in them are
          not zero-calorie days, so they are not in the divisor -- a figure
          that fell every time somebody forgot to log would be measuring
          their memory.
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

        {today.length === 0 ? (
          <Blank>{isToday ? "Nothing logged today." : "Nothing logged this day."}</Blank>
        ) : (
          <View
            style={{
              borderWidth: 1,
              borderColor: colors.hairline,
              backgroundColor: colors.panel,
              borderRadius: radii.md,
              overflow: "hidden",
            }}
          >
            {today.map((e, i) => (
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

        <TourTarget id="fuel-builder">
          <Pressable
            onPress={() => add(null)}
            accessibilityRole="button"
            accessibilityLabel="Add food"
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: space.sm,
              minHeight: 48,
              borderRadius: radii.md,
              backgroundColor: colors.signal,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <PlusMark size={16} color={colors.onSignal} />
            <Text style={{ fontFamily: font.bold, fontSize: 15, color: colors.onSignal, letterSpacing: 0.3 }}>
              Add food
            </Text>
          </Pressable>
        </TourTarget>

        {/*
          THE RECENTS STRIP IS THE FOOD DATABASE.

          With no licensed one, the only honest source of "things you eat"
          is the things you have said you ate -- and in practice it is a
          better one, because diary research finds people eat the same foods
          repeatedly partly to avoid the work of logging something new. One
          tap brings the title and its figures back into a new entry, which
          is the single biggest thing available against the effort that
          kills food logs.
        */}
        {recents.length > 0 && (
          <View style={{ gap: space.sm }}>
            <SectionLabel>Again</SectionLabel>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
              {recents.map((r) => (
                <Pressable
                  key={r.id}
                  onPress={() => add(r)}
                  accessibilityRole="button"
                  accessibilityLabel={`Log ${r.meal} again`}
                  style={({ pressed }) => ({
                    minHeight: 36,
                    paddingHorizontal: 12,
                    justifyContent: "center",
                    borderRadius: radii.md,
                    borderWidth: 1,
                    borderColor: colors.hairline,
                    backgroundColor: colors.panel,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Text
                    numberOfLines={1}
                    style={{ fontFamily: font.medium, fontSize: 13, color: colors.ink2 }}
                  >
                    {r.meal}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      <FoodEntrySheet
        visible={open}
        entry={editing}
        prefill={repeating}
        onClose={() => {
          setOpen(false);
          setEditing(null);
          setRepeating(null);
        }}
      />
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
