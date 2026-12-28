import { cycleState } from "./cycle";
import { addDays, dayKey, isoWeekday } from "./day";
import { loggedCountsByDay, tallyDay } from "./doses";

const LOOKBACK_DAYS = 240;

export interface DayRecord {
  date: Date;
  /** Doses the schedule called for that day, cycle-aware. */
  due: number;
  done: number;
}

export interface AdherenceSummary {
  /** Oldest to newest, `windowDays` long, ending yesterday. */
  days: DayRecord[];
  due: number;
  done: number;
  /** Over exactly `days` — null when nothing was due then, so we don't show 0%. */
  pct: number | null;
  streak: number;
}

interface ScheduledItem {
  id: string;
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

/**
 * Adherence over a trailing window, and the current streak.
 *
 * The window ends YESTERDAY, not today, and the percentage is computed over
 * exactly the days returned — so whatever a caller charts is the same set the
 * percentage describes. Today is deliberately not in either: the day isn't
 * over, a half-finished day is not a miss, and today's own progress is already
 * shown elsewhere on the screen.
 *
 * Two further rules keep the figure honest rather than flattering:
 *  - A day before an item existed can't be a missed dose for it.
 *  - A day in an item's off phase was never due, so it neither counts
 *    against adherence nor breaks a streak.
 */
export function computeAdherence(
  items: ScheduledItem[],
  logs: LoggedDose[],
  windowDays = 30,
  now: Date = new Date(),
): AdherenceSummary {
  /*
    Counts, not a Set of item ids.

    A Set answered "did this item happen" with a boolean, so an item running
    three times a day scored the same for one dose as for three. Adherence was
    reporting the fraction of ITEMS touched, which happens to equal the
    fraction of doses taken only when everything is once-daily.
  */
  const loggedByDay = loggedCountsByDay(logs);

  const span = Math.max(windowDays, LOOKBACK_DAYS);
  const all: DayRecord[] = [];

  for (let i = span - 1; i >= 0; i--) {
    /*
      STEPPED BY THE CALENDAR, NOT BY 86,400,000 MILLISECONDS.

      This loop used to walk back with `todayKey - i * DAY_MS` while the
      logs were bucketed at real local midnight by loggedCountsByDay. The
      moment the window reached across a clock change the two stopped
      lining up: every day before the transition missed its bucket and came
      back 0 done against 1 due. A fortnight in which every dose was taken
      scored 36%, the streak read 6 of 14, and one calendar day got counted
      twice while another disappeared from the window entirely. See
      lib/day.ts, and dst.check.ts, which fails on the old arithmetic.
    */
    const date = addDays(now, -i);
    const key = dayKey(date);
    const dow = isoWeekday(date);
    const logged = loggedByDay.get(key);

    let due = 0;
    let done = 0;
    items.forEach((item) => {
      if (!item.scheduleDays.includes(dow)) return;
      if (dayKey(item.startedAt) > key) return;
      const cycle = cycleState(item.startedAt, item.cycleOnDays, item.cycleOffDays, date);
      if (cycle?.phase === "off") return;
      // Clamped by tallyDay, so four doses on a three-dose day cannot push a
      // week's percentage over 100 and stop the figure being believable.
      const day = tallyDay(item, logged?.get(item.id) ?? 0);
      due += day.due;
      done += day.done;
    });

    all.push({ date, due, done });
  }

  // Drop today, then take the window — so `days` and the percentage below
  // describe exactly the same stretch.
  const settled = all.slice(0, -1);
  const days = settled.slice(-windowDays);

  const due = days.reduce((n, d) => n + d.due, 0);
  const done = days.reduce((n, d) => n + d.done, 0);

  let streak = 0;
  for (let i = all.length - 1; i >= 0; i--) {
    const d = all[i];
    const isToday = i === all.length - 1;
    if (d.due === 0) continue; // rest or off-cycle day: neutral
    if (d.done >= d.due) {
      streak += 1;
      continue;
    }
    if (isToday) continue; // today isn't over yet
    break;
  }

  return {
    days,
    due,
    done,
    pct: due > 0 ? Math.round((done / due) * 100) : null,
    streak,
  };
}
