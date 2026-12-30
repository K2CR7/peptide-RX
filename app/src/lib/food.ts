/*
WHAT WAS EATEN, AS ARITHMETIC.

No React in here, for the same reason lib/thread.ts has none: the sums on
the Fuel screen are the part a screenshot cannot check, and the one that
goes quietly wrong. A day total that silently counted an unmeasured meal as
zero calories would look completely correct.

────────────────────────────────────────────────────────────────────────
THE RULE THIS WHOLE FILE EXISTS TO ENFORCE: NULL IS NOT ZERO.

There is no food database behind this app. A meal is whatever the person
typed, and its calories are whatever they chose to enter, which for most
entries is nothing at all. So every total here is built only from the
entries that carry a figure, and every total reports HOW MANY IT LEFT OUT.

A food log that adds 180 + null + null and prints "180 kcal" is not
rounding; it is asserting that two meals contained no energy. The screen is
required to say "3 entries, 2 without numbers" whenever that is true, which
is why `counted` and `missing` come back alongside every sum and are not
optional extras a caller may ignore.

────────────────────────────────────────────────────────────────────────
AND THE RULE ABOUT WHAT IS NOT IN HERE.

There is no target, no goal, no recommended intake and no threshold. Not
because they would be hard, but because this app records and does not
advise -- the version of this screen that this replaced computed a calorie
budget from Mifflin-St Jeor, subtracted 500 for a "cut", set protein at
2g/kg and printed the result as "Daily target", which is a dietary
prescription produced by an app that elsewhere refuses to say anything
about a dose.

Published clinical guidance on GLP-1 nutrition puts protein somewhere
between 1.2 and 1.6 g/kg and says explicitly that there is no consensus on
whether to compute it from actual, ideal or fat-free mass. An app that
picks 2.0 and prints it as a target is not summarising that; it is
inventing a figure and giving it the authority of a number on a screen.

So the only comparison here is a person against their own record:
`average` over their own history, `extremesOf` for their own range. Those
need no population threshold and make no claim. If a target is ever shown
it has to be one the user typed in.
*/

/** One entry, exactly as the server stores it. Every number may be absent. */
export interface FoodEntry {
  id: string;
  meal: string;
  notes: string | null;
  loggedAt: string;
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  portion: Portion | null;
  symptom: number | null;
  /* Set when the entry came from the food database. Older entries and
     quick adds have none of these, and an old server may not send them. */
  foodId?: number | null;
  grams?: number | null;
  nutrients?: Record<string, number> | null;
  mealGroup?: MealGroup | null;
}

/*
  MEALS, the way every food diary groups a day. An entry made before
  groups existed has none, so it is placed by the hour it was eaten.
*/
export type MealGroup = "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK";

export const MEAL_GROUPS: MealGroup[] = ["BREAKFAST", "LUNCH", "DINNER", "SNACK"];

export const MEAL_LABEL: Record<MealGroup, string> = {
  BREAKFAST: "Breakfast",
  LUNCH: "Lunch",
  DINNER: "Dinner",
  SNACK: "Snacks",
};

export function groupOf(e: { mealGroup?: MealGroup | null; loggedAt: string }): MealGroup {
  if (e.mealGroup) return e.mealGroup;
  return groupForTime(new Date(e.loggedAt));
}

/** Which meal a moment most likely belongs to, for a new entry's default. */
export function groupForTime(d: Date): MealGroup {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 4 && h < 10.5) return "BREAKFAST";
  if (h >= 10.5 && h < 15) return "LUNCH";
  if (h >= 17 && h < 21.5) return "DINNER";
  return "SNACK";
}

/*
  HOW MUCH OF IT WAS ACTUALLY EATEN.

  Three steps, not a percentage, because nobody knows what 60% of a plate
  is and a slider would invent a precision the answer does not have. On a
  drug whose main effect is appetite suppression this is often the most
  informative field on the entry: "chicken and rice, barely touched" and
  "chicken and rice, finished" are the same meal and opposite days.
*/
export type Portion = "FINISHED" | "PARTIAL" | "BARELY";

export const PORTIONS: Portion[] = ["FINISHED", "PARTIAL", "BARELY"];

export const PORTION_LABEL: Record<Portion, string> = {
  FINISHED: "Finished",
  PARTIAL: "Some of it",
  BARELY: "Barely any",
};

/*
  SELF-REPORTED STOMACH TROUBLE, 0 to 3.

  Recorded against the meal because that is where published guidance points
  -- patients on these drugs are told to note which foods make symptoms
  worse -- and because nothing else in the app can place a symptom next to
  what was eaten and when the last dose was.

  The labels name the feeling and stop. None of them says what it means,
  whether it is expected, or what to do, because this app is not entitled to
  any of those claims.
*/
export const SYMPTOM_LABEL: Record<number, string> = {
  0: "Fine",
  1: "A bit off",
  2: "Rough",
  3: "Very rough",
};

/*
  Days come from lib/day.ts. This file had its own startOfDay and sameDay,
  which is how the app ended up with seven of them; re-exported here so the
  Fuel screen's imports read as one thing.
*/
import { sameDay, startOfDay } from "./day";
export { sameDay, startOfDay };
export function entriesOn(entries: FoodEntry[], day: Date): FoodEntry[] {
  return entries
    .filter((e) => sameDay(new Date(e.loggedAt), day))
    .sort((a, b) => new Date(a.loggedAt).getTime() - new Date(b.loggedAt).getTime());
}

export interface DayTotals {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** Entries in the day. */
  total: number;
  /** Entries carrying at least one figure, so contributing to the sums. */
  counted: number;
  /** Entries carrying none, so absent from the sums. Never silently dropped. */
  missing: number;
}

/**
 * A day, added up honestly.
 *
 * `counted` and `missing` are returned with the sums rather than left to
 * the caller to work out, because a caller that forgot to work them out
 * would print a confident wrong number and look right doing it.
 */
export function dayTotals(entries: FoodEntry[]): DayTotals {
  let kcal = 0, proteinG = 0, carbsG = 0, fatG = 0, counted = 0;

  entries.forEach((e) => {
    const has =
      e.kcal !== null || e.proteinG !== null || e.carbsG !== null || e.fatG !== null;
    if (!has) return;
    counted += 1;
    kcal += e.kcal ?? 0;
    proteinG += e.proteinG ?? 0;
    carbsG += e.carbsG ?? 0;
    fatG += e.fatG ?? 0;
  });

  return {
    kcal, proteinG, carbsG, fatG,
    total: entries.length,
    counted,
    missing: entries.length - counted,
  };
}

/**
 * The user's own average, over the days they actually recorded.
 *
 * DAYS WITH NOTHING LOGGED ARE NOT ZERO-CALORIE DAYS -- they are days the
 * app was not opened, and dividing by them would produce a figure that
 * drops every time somebody forgets, which is exactly backwards. So the
 * divisor is the number of days that carry at least one measured entry, and
 * the count comes back so the screen can say what it was averaged over.
 */
export function average(
  entries: FoodEntry[],
  field: "kcal" | "proteinG" | "carbsG" | "fatG",
  days: number,
  now: Date = new Date(),
): { value: number; days: number } | null {
  const cutoff = startOfDay(now);
  cutoff.setDate(cutoff.getDate() - (days - 1));

  const byDay = new Map<number, number>();
  entries.forEach((e) => {
    const at = new Date(e.loggedAt);
    if (at < cutoff) return;
    const v = e[field];
    if (v === null) return;
    const key = startOfDay(at).getTime();
    byDay.set(key, (byDay.get(key) ?? 0) + v);
  });

  if (byDay.size === 0) return null;
  const sum = [...byDay.values()].reduce((a, b) => a + b, 0);
  return { value: Math.round(sum / byDay.size), days: byDay.size };
}

/**
 * Titles this person has logged before, newest use first.
 *
 * THE RECENTS LIST IS THE FOOD DATABASE. With no licensed one, the only
 * honest source of "things you eat" is the things you have said you ate,
 * and in practice it is a better one: published diary research finds people
 * eat the same foods repeatedly partly to avoid the work of logging
 * something new. One tap to repeat yesterday is the single biggest thing
 * that can be done about the effort that kills food logs.
 *
 * Compared case-insensitively so "Greek yogurt" and "greek yogurt" are one
 * entry in the list, but the most recent spelling is the one offered back.
 */
export function recentTitles(entries: FoodEntry[], limit = 8): FoodEntry[] {
  const seen = new Set<string>();
  const out: FoodEntry[] = [];
  [...entries]
    .sort((a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime())
    .forEach((e) => {
      const key = e.meal.trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(e);
    });
  return out.slice(0, limit);
}

/*
  HOW LONG AFTER A DOSE THIS WAS EATEN.

  The one thing this app can put on a food log that a calorie counter
  cannot: it already knows when the injections went in. Clinical guidance
  for people on these drugs says to track which foods worsen symptoms, and
  the missing axis in every generic tracker is how far into a dose cycle the
  meal happened -- the same meal on day one and day five of a weekly dose is
  not the same experience.

  It is stated and nothing more. No claim about whether the gap matters, no
  warning, no suggestion to eat at a different time. The pattern, if there
  is one, is for the person and their clinician to see.
*/
export interface DoseMark {
  takenAt: string;
  peptideName: string;
}

/*
  THE WINDOW IS EIGHT DAYS, and the first draft of this had it at three.

  Three days is the wrong answer for the peptides this app is mostly used
  with. Retatrutide, tirzepatide and semaglutide are weekly, so a 72 hour
  window means every meal in the back half of the week comes back with no
  dose context at all -- which is the half where the interesting thing
  happens, because appetite returns as the dose wears off. The check script
  caught it: a meal logged the morning before this week's injection fell
  outside the window and lost the previous one.

  Eight days covers a weekly protocol with a day of slack for a dose taken
  late. Past that there genuinely is no relationship worth drawing.
*/
export function sinceDose(
  entry: FoodEntry,
  doses: DoseMark[],
  withinHours = 8 * 24,
): { hours: number; name: string } | null {
  const at = new Date(entry.loggedAt).getTime();
  let best: { hours: number; name: string } | null = null;

  doses.forEach((d) => {
    const t = new Date(d.takenAt).getTime();
    if (t > at) return;
    const hours = (at - t) / 3_600_000;
    if (hours > withinHours) return;
    if (best === null || hours < best.hours) best = { hours, name: d.peptideName };
  });

  return best;
}

/** "4h after Retatrutide", or the day form once hours stop being useful. */
export function doseGapLabel(gap: { hours: number; name: string }): string {
  if (gap.hours < 1) return `Just after ${gap.name}`;
  if (gap.hours < 24) return `${Math.round(gap.hours)}h after ${gap.name}`;
  const days = Math.floor(gap.hours / 24);
  return `Day ${days + 1} of ${gap.name}`;
}

/*
  NUMBERS, FORMATTED ONCE.

  Integers everywhere: a food log with "12.0 g" beside "12 g" has two
  different ideas about how precise it is, and neither is true of a figure
  somebody typed from memory. Thousands get a separator because 1240 and
  12400 are otherwise two glances apart.
*/
export const num = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 0 });

/** The time an entry was logged, for the row it sits on. */
export const mealClock = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
