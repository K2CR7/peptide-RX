// Ported from legacy/peptide_rx.jsx (bSched, cycleWk, monStart, fD, fDF,
// todayDow), re-keyed to a user-entered StackItem instead of a calculated
// recommendation. date-fns replaces the old hand-rolled date formatting.
import { addDays, format, startOfWeek } from "date-fns";

export interface ScheduleableItem {
  id: string;
  peptideName: string;
  scheduleDays: number[]; // 1 = Monday ... 7 = Sunday
  dose: number;
  unit: string;
}

export interface ScheduleSlot {
  stackItemId: string;
  peptideName: string;
  dose: number;
  unit: string;
}

/** Builds a Mon-Sun grid of which stack items are due each day. */
export function buildWeekSchedule(items: ScheduleableItem[]): ScheduleSlot[][] {
  const week: ScheduleSlot[][] = Array.from({ length: 7 }, () => []);
  for (const item of items) {
    for (const day of item.scheduleDays) {
      week[day - 1]?.push({
        stackItemId: item.id,
        peptideName: item.peptideName,
        dose: item.dose,
        unit: item.unit,
      });
    }
  }
  return week;
}

/*
  ISO weekday: Monday is 1, Sunday is 7.

  Every schedule in this app is stored that way, and JavaScript's getDay()
  returns Sunday as 0, so the conversion has to happen somewhere. It was
  happening in three somewheres — here, in lanes.ts and in doses.ts — which is
  two too many for a line that is wrong in a way nobody notices until a Sunday.
*/
/** ISO weekday, Monday 1 to Sunday 7. One implementation, in lib/day.ts. */
import { daysBetween, isoWeekday as dowOf } from "./day";
export { dowOf };

export function todayDow(): number {
  return dowOf(new Date());
}

export function mondayOfThisWeek(): Date {
  return startOfWeek(new Date(), { weekStartsOn: 1 });
}

/** Which week number of a cycle `startedAt` currently falls in (1-indexed). */
export function cycleWeek(startedAt: string | Date): number {
  // Calendar days divided by seven, not milliseconds divided by a week: a
  // week containing a clock change is 167 or 169 hours, and the floor of
  // that over 168 is short by one for a whole week afterwards.
  return Math.max(1, Math.floor(daysBetween(startedAt, new Date()) / 7) + 1);
}

export function formatShortDate(iso: string | Date): string {
  return format(new Date(iso), "MMM d");
}

export function formatFullDate(iso: string | Date): string {
  return format(new Date(iso), "EEEE, MMM d");
}

export function weekDates(from: Date = mondayOfThisWeek()): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(from, i));
}

/*
  THE SCHEDULE, SAID BACK.

  An item carries two descriptions of how often it is taken, and they are
  allowed to disagree.

  `frequency` is free text the user picks or types -- "Once weekly",
  "2-3x daily". `scheduleDays` is the set of weekdays, and it is what every
  calculation in the app actually counts: adherence, the streak, the lane
  grid, the month calendar, and whether a dose is due today. Nothing
  reconciles them, because that string has ranges in it and cannot be parsed
  reliably -- which is true, and is the reason the day picker exists.

  The consequence was on screen. Pick "Once weekly" and tick Mon, Wed and
  Fri, and the stack row reads "Once weekly" while Today lists three doses a
  week, adherence counts against three, and the calendar marks three. The
  app was showing the label and obeying the days, and a user comparing the
  two had no way to tell which one the percentage came from.

  So the row says the days. This function is the one place that turns them
  into words, and the user's own frequency text stays in the detail sheet as
  what they called it, where it can sit next to the schedule rather than
  stand in for it.

  Monday-first, matching every other weekday surface in the app.
*/
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function describeSchedule(scheduleDays: number[]): string {
  // Defend against a stored 0 or 8: the rest of this file trusts 1..7, and a
  // stray index would otherwise print "undefined" into the row.
  const days = [...new Set(scheduleDays)].filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b);

  if (days.length === 0) return "No days set";
  if (days.length === 7) return "Daily";

  /*
    Five or six days reads better as what is missing than as a list: "Daily
    except Sun" instead of "Mon, Tue, Wed, Thu, Fri, Sat", which overflows the
    row and has to be read item by item to work out what it leaves out.
  */
  if (days.length >= 5) {
    const off = [1, 2, 3, 4, 5, 6, 7].filter((d) => !days.includes(d));
    return `Daily except ${off.map((d) => DAY_NAMES[d - 1]).join(", ")}`;
  }

  return days.map((d) => DAY_NAMES[d - 1]).join(", ");
}