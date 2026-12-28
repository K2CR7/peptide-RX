/*
The protocol as a matrix: one lane per peptide, one column per day.

The app already computed all of this and threw it away. `computeAdherence`
walks 240 days, cycle-aware, and returns a single percentage; the per-day,
per-item detail it built on the way is discarded. A percentage answers "how
am I doing" and nothing else. The same data drawn as lanes answers the
question a protocol actually raises — *where* do I slip. Always Thursdays?
Always the second peptide? Always the week the cycle turns?

That is also why this is a matrix and not a calendar. A 7-wide calendar grid
spends a phone's whole width on one week and can only show one state per day
for the whole stack. Twenty-eight narrow columns against a handful of lanes
fits the same screen and holds far more.

A day that was never scheduled draws NOTHING. Not a grey cell, not a faint
one — nothing. "No dose was due" and "a dose was due and missed" are
different facts, and giving the first one a mark is the zero-versus-null
error that makes a chart lie.

The same rule, applied once more, is why this takes a record start.

The first build drew every scheduled day before the user's first log as a
miss, because the schedule said a dose was due and no log existed. On a real
account that meant four weeks of amber on the day the app was installed: the
protocol had been running for months, the tracking had not. "Not recorded"
and "not taken" are as different as zero and null, and an app that cannot
tell them apart will accuse its user of 57 missed doses it has no evidence
for. Nothing before the first log is drawn at all.
*/
import { cycleState } from "./cycle";
import { loggedCountsByDay, tallyDay } from "./doses";

import { addDays, dayKey, daysBetween } from "./day";

function dayOfWeek(d: Date): number {
  const x = d.getDay();
  return x === 0 ? 7 : x;
}

export type CellState =
  /** Due more than once, and some but not all of them logged. */
  | "partial"
  /** Due, and logged. */
  | "logged"
  /** Due, not logged, and the day is over. */
  | "missed"
  /** Due today, still outstanding — not a miss yet. */
  | "pending"
  /** The item's cycle was off-phase. Never due; not a failure. */
  | "off"
  /** Not scheduled, or before the item existed. Draws nothing. */
  | "none";

export interface Lane {
  id: string;
  name: string;
  /** Oldest to newest, ending today. */
  cells: CellState[];
}

export interface Matrix {
  lanes: Lane[];
  /** Oldest to newest, ending today — one per column. */
  dates: Date[];
  /** Totals across the window, for the caption. Counts only days on record. */
  logged: number;
  due: number;
  offDays: number;
  /** Days of the window that fall inside the record. Null if nothing logged. */
  recordDays: number | null;
}

interface ScheduledItem {
  id: string;
  peptideName: string;
  scheduleDays: number[];
  startedAt: string;
  cycleOnDays: number | null;
  cycleOffDays: number | null;
  /** Optional so a caller with an older cached row still type-checks. */
  dosesPerDay?: number;
}

interface LoggedDose {
  stackItemId: string;
  takenAt: string;
}

export function buildMatrix(
  items: ScheduledItem[],
  logs: LoggedDose[],
  windowDays = 28,
  now: Date = new Date(),
): Matrix {
  const loggedByDay = loggedCountsByDay(logs);

  const todayKey = dayKey(now);

  /*
    The day the record begins: the first dose ever logged, on any item.

    Per-item would be gentler still, but it has a hole — an item added and
    never once logged would never show a miss, which is precisely the case
    worth surfacing. Once the user has logged anything, the tracker is in use
    and a scheduled dose with no log is a real gap.
  */
  const recordFrom = logs.reduce<number | null>((earliest, log) => {
    const key = dayKey(log.takenAt);
    return earliest === null || key < earliest ? key : earliest;
  }, null);

  const dates: Date[] = [];
  // Stepped by the calendar: subtracting 86,400,000 lands an hour off local
  // midnight across a clock change, which shifts a whole column by a day.
  for (let i = windowDays - 1; i >= 0; i--) dates.push(addDays(now, -i));

  let logged = 0;
  let due = 0;
  let offDays = 0;

  const lanes: Lane[] = items.map((item) => {
    const startKey = dayKey(item.startedAt);

    const cells = dates.map((date): CellState => {
      const key = dayKey(date);
      // Before the item existed, nothing was ever owed for it.
      if (startKey > key) return "none";

      const cycle = cycleState(item.startedAt, item.cycleOnDays, item.cycleOffDays, date);
      if (cycle?.phase === "off") {
        offDays += 1;
        return "off";
      }

      if (!item.scheduleDays.includes(dayOfWeek(date))) return "none";

      /*
        Counted in doses now, so a twice-daily item contributes two to the
        denominator and a day with one of them logged is PARTIAL rather than
        logged. Under the old boolean it scored the same as a finished day,
        which made the grid's caption overstate the record.
      */
      const day = tallyDay(item, loggedByDay.get(key)?.get(item.id) ?? 0);

      if (day.done > 0) {
        due += day.due;
        logged += day.done;
        return day.done >= day.due ? "logged" : "partial";
      }

      // Today's doses have not failed; the day isn't over.
      if (key === todayKey) {
        due += day.due;
        return "pending";
      }

      // Before the first log there is no record, so there is nothing to say.
      // Not a miss, and not counted in the denominator either — a ratio built
      // on days the app wasn't watching is not a ratio of anything. The
      // increment stays below this guard for that reason.
      if (recordFrom === null || key < recordFrom) return "none";

      due += day.due;
      return "missed";
    });

    return { id: item.id, name: item.peptideName, cells };
  });

  const firstColumn = dayKey(dates[0]);
  const recordDays =
    recordFrom === null
      ? null
      : daysBetween(Math.max(recordFrom, firstColumn), todayKey) + 1;

  return { lanes, dates, logged, due, offDays, recordDays };
}
