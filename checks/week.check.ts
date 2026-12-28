/*
  The week starts on Monday, everywhere.

  `scheduleDays` is stored 1..7 from Monday. The month calendar is Monday-first
  and its header argues why: a calendar disagreeing with the schedule it draws
  is a source of off-by-one mistakes, which on a dosing record is not cosmetic.
  The stack's day picker starts at M.

  The check-in strip on the Today tab did not. It had a private weekDates()
  built on addDays(now, -now.getDay()) and letters reading S M T W T F S,
  because getDay() returns 0 for Sunday. So the app had two week shapes and the
  one on the first screen disagreed with the stored data.

  Run under several zones: a week containing a clock change is 167 or 169
  hours, which is what broke seven other things in this codebase.
*/
import { startOfWeek, weekOf, isoWeekday } from "../app/src/lib/day";
import { describeSchedule } from "../app/src/lib/schedule";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra ? "  <- " + extra : "")); }
};
const dmy = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}`;

console.log("");
console.log("=== Monday first ===");
{
  // Wednesday 17 March 2027.
  const week = weekOf(new Date(2027, 2, 17, 15, 0, 0));
  ok("the week has seven days", week.length === 7, String(week.length));
  ok("it starts on a Monday", week[0].getDay() === 1, "day " + week[0].getDay());
  ok("and ends on a Sunday", week[6].getDay() === 0, "day " + week[6].getDay());
  ok("the Monday is the 15th", dmy(week[0]) === "15/3", week.map(dmy).join(" "));
  ok("the Sunday is the 21st", dmy(week[6]) === "21/3", week.map(dmy).join(" "));
  ok("every day is distinct", new Set(week.map(dmy)).size === 7, week.map(dmy).join(" "));
  ok("each is local midnight",
     week.every((d) => d.getHours() === 0 && d.getMinutes() === 0), week.map((d) => d.getHours()).join(","));
}

console.log("");
console.log("=== a Sunday belongs to the week that just ended ===");
{
  /*
    The case the old Sunday-first strip got structurally different: on a
    Sunday, -getDay() is -0, so its week STARTED that day. Monday-first puts
    the Sunday last, where the stored schedule puts it.
  */
  const week = weekOf(new Date(2027, 2, 21, 9, 0, 0)); // Sunday 21 March
  ok("Sunday sits in the seventh slot", dmy(week[6]) === "21/3", week.map(dmy).join(" "));
  ok("and that week began on the 15th", dmy(week[0]) === "15/3", week.map(dmy).join(" "));
  ok("a Monday's own week begins that day",
     dmy(weekOf(new Date(2027, 2, 15, 9, 0, 0))[0]) === "15/3");
}

console.log("");
console.log("=== the letters line up with the dates ===");
{
  const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
  const week = weekOf(new Date(2027, 2, 17));
  const fromDate = week.map((d) => "MTWTFSS"[isoWeekday(d) - 1]);
  ok("position i is the ISO weekday i+1",
     LETTERS.join("") === fromDate.join(""), LETTERS.join("") + " vs " + fromDate.join(""));
}

console.log("");
console.log("=== it agrees with how a schedule is described ===");
{
  // scheduleDays [1,3,5] must mean the 1st, 3rd and 5th slots of the strip.
  const week = weekOf(new Date(2027, 2, 17));
  const picked = [1, 3, 5];
  const viaWeek = week.filter((d) => picked.includes(isoWeekday(d))).map(dmy);
  ok("Mon, Wed, Fri are the 15th, 17th and 19th",
     viaWeek.join(" ") === "15/3 17/3 19/3", viaWeek.join(" "));
  ok("and describeSchedule names those same three days",
     describeSchedule(picked) === "Mon, Wed, Fri", describeSchedule(picked));
}

console.log("");
console.log("=== a week containing a clock change is still seven days ===");
{
  // 14 March 2027 is the US spring transition; 28 March the EU one.
  for (const [label, d] of [
    ["US spring", new Date(2027, 2, 10)],
    ["US spring, the day itself", new Date(2027, 2, 14)],
    ["EU spring", new Date(2027, 2, 28)],
    ["autumn", new Date(2027, 9, 31)],
  ] as [string, Date][]) {
    const week = weekOf(d);
    ok(`${label}: seven distinct days, Monday first`,
       week.length === 7 && new Set(week.map(dmy)).size === 7 && week[0].getDay() === 1,
       week.map(dmy).join(" "));
    ok(`${label}: every day is still local midnight`,
       week.every((x) => x.getHours() === 0), week.map((x) => x.getHours()).join(","));
  }
}

console.log("");
console.log("=== startOfWeek on its own ===");
{
  ok("a mid-week instant rolls back to Monday midnight",
     dmy(startOfWeek(new Date(2027, 2, 17, 23, 59, 59))) === "15/3");
  ok("Monday 00:00 is already the start",
     dmy(startOfWeek(new Date(2027, 2, 15, 0, 0, 0))) === "15/3");
  ok("it takes an ISO string too",
     dmy(startOfWeek(new Date(2027, 2, 17).toISOString())) === "15/3");
}

console.log("");
console.log(`${pass} passed, ${fail} failed`);
console.log("");
process.exit(fail === 0 ? 0 : 1);
