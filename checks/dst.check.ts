/*
  Does the day arithmetic survive a clock change?

  Everything here is run with TZ=America/New_York. Spring forward 2027 is
  Sunday 14 March; the clocks go 02:00 -> 03:00, so that Sunday is 23 hours
  long. Autumn is Sunday 7 November, 25 hours long.

  The app computes "which local day is this" in seven different places and
  two incompatible ways, and steps between days by adding 86,400,000
  milliseconds. A day is not always 86,400,000 milliseconds.
*/
import { computeAdherence } from "../app/src/lib/adherence";
import { daysSinceBySite } from "../app/src/lib/injectionSites";
import { computeStreak } from "../app/src/lib/streak";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra ? "  <- " + extra : "")); }
};

console.log("");
console.log("TZ = " + Intl.DateTimeFormat().resolvedOptions().timeZone);

console.log("");
console.log("=== days since a dose, across the short day ===");
{
  /* The dose went in on Sunday 14 March, the 23 hour day. It is now Monday
     the 15th. That is one day ago by any reading a human would give. */
  const now = new Date(2027, 2, 15, 9, 0, 0);
  const logs = [{ site: "abdomen-ul", takenAt: new Date(2027, 2, 14, 9, 0, 0).toISOString() }];
  const got = daysSinceBySite(logs, now).get("abdomen-ul");
  ok("a dose taken yesterday reads as 1 day ago, not 0", got === 1, "got " + got);
}

{
  const now = new Date(2027, 2, 15, 9, 0, 0);
  const logs = [{ site: "abdomen-ul", takenAt: new Date(2027, 2, 13, 9, 0, 0).toISOString() }];
  const got = daysSinceBySite(logs, now).get("abdomen-ul");
  ok("and one from two days before reads as 2", got === 2, "got " + got);
}

{
  /* Autumn, the 25 hour day, for symmetry. */
  const now = new Date(2027, 10, 8, 9, 0, 0);
  const logs = [{ site: "abdomen-ul", takenAt: new Date(2027, 10, 7, 9, 0, 0).toISOString() }];
  const got = daysSinceBySite(logs, now).get("abdomen-ul");
  ok("the long day does not break it either", got === 1, "got " + got);
}

{
  /* A week with no clock change, as a control. If this fails the problem is
     not DST and this whole file is pointing at the wrong thing. */
  const now = new Date(2027, 5, 15, 9, 0, 0);
  const logs = [{ site: "abdomen-ul", takenAt: new Date(2027, 5, 12, 9, 0, 0).toISOString() }];
  const got = daysSinceBySite(logs, now).get("abdomen-ul");
  ok("control: an ordinary week is right", got === 3, "got " + got);
}

console.log("");
console.log("=== adherence, across the short day ===");
{
  /*
    One peptide, every day of the week, one dose a day, started well before
    the window. A dose logged on every single day. Adherence must be 100%.

    The failure this catches: the loop builds its day keys by subtracting
    86,400,000 from today's midnight, while the logs are bucketed at real
    local midnight. After a clock change the two stop lining up, every
    historical day misses its bucket, and a perfect record reads as a
    missed one.
  */
  const now = new Date(2027, 2, 20, 12, 0, 0); // the Saturday after the change
  const items = [{
    id: "p1",
    peptideName: "Retatrutide",
    dose: 2,
    unit: "mg",
    frequency: "daily",
    dosesPerDay: 1,
    scheduleDays: [1, 2, 3, 4, 5, 6, 7],
    route: "SubQ",
    startedAt: new Date(2027, 1, 1).toISOString(),
    cycleOnDays: null,
    cycleOffDays: null,
    archivedAt: null,
  }];

  const logs: { stackItemId: string; takenAt: string; site: string | null }[] = [];
  for (let d = new Date(2027, 1, 1); d <= now; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    logs.push({ stackItemId: "p1", takenAt: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9).toISOString(), site: null });
  }

  const a = computeAdherence(items as never, logs as never, 14, now);
  ok("a dose every day for a fortnight is 100%", a.pct === 100, "got " + a.pct);
  ok("and no day in the window reads as missed",
     a.days.every((d) => d.done >= d.due),
     a.days.map((d) => `${d.date.getDate()}:${d.done}/${d.due}`).join(" "));
  ok("the streak is unbroken", a.streak >= 14, "got " + a.streak);
}

{
  /* Control: the same shape in a month with no transition. */
  const now = new Date(2027, 5, 20, 12, 0, 0);
  const items = [{
    id: "p1", peptideName: "Retatrutide", dose: 2, unit: "mg", frequency: "daily",
    dosesPerDay: 1, scheduleDays: [1, 2, 3, 4, 5, 6, 7], route: "SubQ",
    startedAt: new Date(2027, 4, 1).toISOString(),
    cycleOnDays: null, cycleOffDays: null, archivedAt: null,
  }];
  const logs: { stackItemId: string; takenAt: string; site: string | null }[] = [];
  for (let d = new Date(2027, 4, 1); d <= now; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    logs.push({ stackItemId: "p1", takenAt: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9).toISOString(), site: null });
  }
  const a = computeAdherence(items as never, logs as never, 14, now);
  ok("control: no transition in the window gives 100%", a.pct === 100, "got " + a.pct);
}


console.log("");
console.log("=== the streak, across the short day ===");
{
  const now = new Date(2027, 2, 20, 12, 0, 0);
  const items = [{
    id: "p1", peptideName: "Retatrutide", dose: 2, unit: "mg", frequency: "daily",
    dosesPerDay: 1, scheduleDays: [1, 2, 3, 4, 5, 6, 7], route: "SubQ",
    startedAt: new Date(2027, 1, 1).toISOString(),
    cycleOnDays: null, cycleOffDays: null, archivedAt: null,
  }];
  const logs: { stackItemId: string; takenAt: string; site: string | null }[] = [];
  const opened: string[] = [];
  for (let d = new Date(2027, 1, 1); d <= now; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    logs.push({ stackItemId: "p1", takenAt: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9).toISOString(), site: null });
    opened.push(new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString());
  }

  const st = computeStreak(items as never, logs as never, opened, now);
  ok("the streak survives the clock change", st.current >= 14, "got " + st.current);

  /*
    buildMatrix used to be asserted here too, and it had the same bug: 28 day
    columns stepped with todayKey - i * DAY_MS, so a spring transition inside
    the window produced a duplicated column and dropped 14 March entirely.

    THOSE ASSERTIONS ARE GONE BECAUSE THE FUNCTION IS. Nothing rendered it.
    The only thing any file imported from lib/lanes was the CellState type,
    and the only thing that used CellState was ItemLane, which nothing
    rendered either -- a fortnight-per-item grid superseded by the month
    calendar and left in the tree.

    Worth stating plainly, because I said otherwise: I listed that dropped
    column as one of five LIVE bugs. It was not. Four were -- adherence, the
    streak, daysSinceBySite and the cycle phase, all four reachable from the
    Today tab. This one was a real defect in unreachable code, which is a
    different and much smaller thing.
  */
}
console.log("");
console.log(`${pass} passed, ${fail} failed`);
console.log("");
process.exit(fail === 0 ? 0 : 1);
