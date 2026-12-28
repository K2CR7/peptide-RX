/*
  What an item's schedule reads as.

  This file used to hold nine more exports: buildWeekSchedule and its two
  interfaces, todayDow, mondayOfThisWeek, weekDates, cycleWeek,
  formatShortDate and formatFullDate. Every one of them was called from
  nowhere. They were ported from legacy/peptide_rx.jsx against a calculated
  recommendation the app no longer produces, and kept through the rewrite
  that replaced what used them.

  Two of them were actively misleading rather than merely idle. weekDates
  returned a Monday-first week while the check-in strip computed its own
  Sunday-first one privately, so the file exported a correct answer to a
  question the app was answering wrongly somewhere else. cycleWeek had been
  carefully fixed earlier tonight -- calendar days over seven rather than
  milliseconds over a week, so a clock change could not make a week read
  short -- in a function with no callers.

  startOfWeek and weekOf live in lib/day.ts now, with every other answer to
  'which local day is this'.
*/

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