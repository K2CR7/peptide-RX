/*
WHICH LOCAL DAY IS THIS, answered once, by a library that was already here.

────────────────────────────────────────────────────────────────────────
WHY THIS FILE EXISTS.

It was answered seven times, in two incompatible ways, in seven files:
adherence.ts, cycle.ts and doses.ts each had a private `startOfDay`
returning a NUMBER; MonthCalendar had a `midnight` returning a DATE;
checkinCadence.ts and CheckinHero.tsx inlined it; and 86,400,000 was typed
out by hand in six places in two spellings. There were three copies of the
Sunday-is-0 weekday conversion as well.

AND date-fns WAS ALREADY A DEPENDENCY. It is in package.json, it was
imported in schedule.ts, and it has had a correct, tested answer to every
one of those questions the whole time. Six files reinvented it badly next
door to the one file that used it. That is what vibe-coded code looks like
from the inside: each file solved its own problem the fastest way, nobody
looked next door, and the copies then drifted apart.

So this file is thin on purpose. It is the project's vocabulary for days,
implemented on date-fns rather than on arithmetic of mine.

────────────────────────────────────────────────────────────────────────
A DAY IS NOT 86,400,000 MILLISECONDS.

Twice a year it is 82,800,000 or 90,000,000, and three of those seven
copies were live bugs because of it. All three are covered by assertions
now (scratchpad/dst.check.ts, which fails on the old code and passes in
seven timezones including half-hour offsets and the southern hemisphere).

  ADHERENCE READ 36% FOR A USER WHO TOOK EVERY DOSE. The loop in
  adherence.ts walked backwards with `todayKey - i * DAY_MS` while the logs
  were bucketed at real local midnight. The moment the window reached
  across a clock change the two stopped lining up: every day before the
  transition missed its bucket and came back 0 done against 1 due. A
  perfect fortnight scored 36%, the streak read 6 of 14, one calendar day
  was counted twice and another vanished from the window. In the US and the
  EU that is the state of the screen for the whole half-year after a spring
  transition, and it is the first number on the Today tab.

  A DOSE TAKEN YESTERDAY READ AS TAKEN TODAY. daysSinceBySite divided the
  millisecond gap by 86,400,000 and took the FLOOR, so across the 23 hour
  day 0.958 became 0. On the Monday after the clocks go forward every site
  on the body diagram read a day fresher than it was, which is what the
  rotation guidance is made of.

  THE CYCLE PHASE SLID BY A DAY. cycle.ts counted elapsed days the same
  floored way, so "8 weeks on, 4 weeks off" moved a day sideways at the
  transition and stayed moved for the rest of the cycle.

The other callers used Math.round, which hides the same unsoundness rather
than fixing it, and not one of them said why it was rounding.

────────────────────────────────────────────────────────────────────────
WHAT THIS DELIBERATELY DOES NOT DO.

No timezone handling, no UTC day, no "day in another zone". Every day in
this app is the user's own local day, because every question it answers is
a question about their life: did I take it today, how long since I used
that site, is this week intact. A dose logged at 11pm belongs to the day
the user thinks they took it on.
*/
import {
  addDays as addCalendarDays,
  differenceInCalendarDays,
  isSameDay,
  startOfDay as startOfLocalDay,
  startOfWeek as startOfLocalWeek,
} from "date-fns";

/** Local midnight at the start of whatever day this instant falls in. */
export function startOfDay(d: Date | number | string): Date {
  return startOfLocalDay(d instanceof Date ? d : new Date(d));
}

/**
 * The same thing as a number, for use as a Map key.
 *
 * Every day bucket in the app goes through here. Two modules keying the
 * same day differently is precisely how a logged dose stops matching the
 * day it was logged on, which was the adherence bug.
 */
export function dayKey(d: Date | number | string): number {
  return startOfDay(d).getTime();
}

export function sameDay(a: Date | number | string, b: Date | number | string): boolean {
  return isSameDay(a instanceof Date ? a : new Date(a), b instanceof Date ? b : new Date(b));
}

/**
 * `n` calendar days later, at local midnight on both sides of a clock
 * change, which adding a fixed number of milliseconds is not.
 */
export function addDays(d: Date | number | string, n: number): Date {
  return addCalendarDays(startOfDay(d), n);
}

/**
 * Calendar days from one to the other, negative when `to` is earlier.
 *
 * Calendar days, not elapsed time: 11pm Monday to 1am Tuesday is one day,
 * because that is the answer to every question this app asks with it. It
 * counts the midnights crossed rather than dividing a duration, so there is
 * no interval for a clock change to be wrong about.
 */
export function daysBetween(
  from: Date | number | string,
  to: Date | number | string,
): number {
  return differenceInCalendarDays(
    to instanceof Date ? to : new Date(to),
    from instanceof Date ? from : new Date(from),
  );
}

/**
 * How many calendar days ago, 0 for today, never negative.
 *
 * The clamp is not decoration. The app never writes a future dose, but a
 * device with a wrong clock can produce one, and a negative here would
 * surface as a site "used tomorrow".
 */
export function daysAgo(d: Date | number | string, now: Date = new Date()): number {
  return Math.max(0, daysBetween(d, now));
}

/**
 * ISO weekday, Monday 1 to Sunday 7.
 *
 * `scheduleDays` is stored in this convention, so the conversion off
 * JavaScript's Sunday-is-0 has to live somewhere. It used to live in three
 * places: adherence.ts, schedule.ts, and inline.
 */
export function isoWeekday(d: Date): number {
  const x = d.getDay();
  return x === 0 ? 7 : x;
}

/*
  THE WEEK STARTS ON MONDAY.

  This is not a preference, it is the convention the data is already stored
  in: `scheduleDays` is 1..7 from Monday. The month calendar says so in its
  own header, and says why -- a calendar that disagreed with the schedule it
  is drawing would be a source of off-by-one mistakes, which on a dosing
  record is not cosmetic. The stack's day picker starts at M for the same
  reason.

  The check-in strip on the Today tab did not. It had a private weekDates()
  built on `addDays(now, -now.getDay())` and its letters read S M T W T F S,
  under a comment explaining it was Sunday-first "because JS getDay() is
  too". That is the implementation choosing the design: getDay() returns 0
  for Sunday, so the strip did.

  The result was two week shapes in one app, and the one that disagreed was
  on the screen a user sees first. Tick Mon, Wed and Fri in the stack and the
  Today strip put the filled dots one position off from the picker you set
  them in.
*/
export function startOfWeek(d: Date | number | string): Date {
  return startOfLocalWeek(d instanceof Date ? d : new Date(d), { weekStartsOn: 1 });
}

/** The seven dates of the week `d` falls in, Monday first. */
export function weekOf(d: Date | number | string = new Date()): Date[] {
  const monday = startOfWeek(d);
  return Array.from({ length: 7 }, (_, i) => addCalendarDays(monday, i));
}