/*
  The Fuel arithmetic, against the real module.

  The assertion this file exists for is that an unmeasured meal is never
  counted as a zero-calorie meal. That bug produces a confident, plausible,
  completely wrong number, and no screenshot would catch it.
*/
import {
  type DoseMark,
  type FoodEntry,
  average,
  dayTotals,
  doseGapLabel,
  entriesOn,
  recentTitles,
  sinceDose,
} from "../app/src/lib/food";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra ? "  <- " + extra : "")); }
};

let seq = 0;
const entry = (over: Partial<FoodEntry> = {}): FoodEntry => ({
  id: `e${++seq}`,
  meal: "Something",
  notes: null,
  loggedAt: new Date("2026-12-27T12:00:00").toISOString(),
  kcal: null,
  proteinG: null,
  carbsG: null,
  fatG: null,
  portion: null,
  symptom: null,
  ...over,
});

const NOW = new Date("2026-12-27T20:00:00");
const on = (iso: string) => new Date(iso).toISOString();

console.log("");
console.log("=== NULL IS NOT ZERO ===");
{
  const t = dayTotals([
    entry({ meal: "Yogurt", kcal: 180, proteinG: 17 }),
    entry({ meal: "Lunch out" }),
    entry({ meal: "Handful of nuts" }),
  ]);
  ok("the sum counts only what was measured", t.kcal === 180, String(t.kcal));
  ok("protein likewise", t.proteinG === 17, String(t.proteinG));
  ok("it reports three entries", t.total === 3, String(t.total));
  ok("one of which was counted", t.counted === 1, String(t.counted));
  ok("and two of which were NOT", t.missing === 2, String(t.missing));
}

{
  const t = dayTotals([entry({ meal: "A" }), entry({ meal: "B" })]);
  ok("a day of unmeasured meals totals zero but counts nothing",
     t.kcal === 0 && t.counted === 0 && t.missing === 2, JSON.stringify(t));
}

{
  // The partial case: protein entered, calories not. The entry IS counted,
  // because it carries a figure, and contributes nothing to kcal.
  const t = dayTotals([entry({ meal: "Shake", proteinG: 30 })]);
  ok("an entry with some figures counts once", t.counted === 1 && t.missing === 0, JSON.stringify(t));
  ok("and adds only the figures it has", t.proteinG === 30 && t.kcal === 0, JSON.stringify(t));
}

{
  const t = dayTotals([]);
  ok("an empty day is empty, not wrong", t.total === 0 && t.counted === 0 && t.missing === 0);
}

{
  // A genuine zero is not the same as an absence, and has to survive.
  const t = dayTotals([entry({ meal: "Black coffee", kcal: 0 })]);
  ok("an explicit zero is counted as a measurement", t.counted === 1 && t.missing === 0, JSON.stringify(t));
}

console.log("");
console.log("=== one local day ===");
{
  const all = [
    entry({ meal: "Late last night", loggedAt: on("2026-12-26T23:30:00") }),
    entry({ meal: "Breakfast", loggedAt: on("2026-12-27T08:00:00") }),
    entry({ meal: "Dinner", loggedAt: on("2026-12-27T19:00:00") }),
    entry({ meal: "Tomorrow", loggedAt: on("2026-12-28T08:00:00") }),
  ];
  const day = entriesOn(all, NOW).map((e) => e.meal);
  ok("only that day's entries", day.join("|") === "Breakfast|Dinner", day.join("|"));
  ok("in the order they were eaten", day[0] === "Breakfast", day.join("|"));

  /*
    dayWindow was asserted here, and it is gone, because nothing ever called
    it. I wrote it for the food log's [from, to) request, then filtered
    client-side with entriesOn instead and never removed it -- so these two
    assertions were the only thing in the codebase that used it.

    They were also wrong in a way worth keeping a note of: the second one
    asserted the window is exactly 86,400,000 ms long, in a file written the
    same night as a commit titled "A day is not 86,400,000 milliseconds". A
    day containing a clock change is 23 or 25 hours, so a correct half-open
    local-day window FAILS that assertion twice a year. The test agreed with
    the bug the rest of the night was spent removing, and nothing caught it
    because the code under it was never reachable.
  */
}

console.log("");
console.log("=== the average is over days that were recorded ===");
{
  const entries = [
    entry({ kcal: 2000, loggedAt: on("2026-12-27T09:00:00") }),
    entry({ kcal: 1000, loggedAt: on("2026-12-26T09:00:00") }),
    // 25th: nothing logged at all. The app was not opened.
    entry({ kcal: 1500, loggedAt: on("2026-12-24T09:00:00") }),
  ];
  const a = average(entries, "kcal", 7, NOW);
  ok("three recorded days", a?.days === 3, JSON.stringify(a));
  ok("averaged over three, not seven", a?.value === 1500, JSON.stringify(a));
  ok("a missed day does not drag it down", (a?.value ?? 0) > 1000, JSON.stringify(a));
}

{
  const entries = [
    entry({ kcal: 900, loggedAt: on("2026-12-27T09:00:00") }),
    entry({ kcal: 600, loggedAt: on("2026-12-27T19:00:00") }),
  ];
  const a = average(entries, "kcal", 7, NOW);
  ok("two entries on one day are one day", a?.days === 1, JSON.stringify(a));
  ok("and are summed, not averaged, within it", a?.value === 1500, JSON.stringify(a));
}

{
  const stale = [entry({ kcal: 2000, loggedAt: on("2026-11-01T09:00:00") })];
  ok("nothing inside the window gives no average", average(stale, "kcal", 7, NOW) === null);
  ok("and unmeasured entries give none either",
     average([entry({ loggedAt: on("2026-12-27T09:00:00") })], "kcal", 7, NOW) === null);
}

console.log("");
console.log("=== recents are the food database ===");
{
  const entries = [
    entry({ meal: "Greek yogurt", loggedAt: on("2026-12-20T09:00:00") }),
    entry({ meal: "greek yogurt", loggedAt: on("2026-12-27T09:00:00"), kcal: 180 }),
    entry({ meal: "Chicken and rice", loggedAt: on("2026-12-26T19:00:00") }),
    entry({ meal: "  ", loggedAt: on("2026-12-25T19:00:00") }),
  ];
  const r = recentTitles(entries);
  ok("the same food twice is one suggestion", r.length === 2, r.map((e) => e.meal).join("|"));
  ok("newest use first", r[0].meal === "greek yogurt", r.map((e) => e.meal).join("|"));
  ok("and it is the newest entry, so it carries its figures", r[0].kcal === 180, String(r[0].kcal));
  ok("a blank title is not offered back", !r.some((e) => e.meal.trim() === ""));
  ok("the limit is honoured", recentTitles(entries, 1).length === 1);
}

console.log("");
console.log("=== how long after a dose ===");
{
  const doses: DoseMark[] = [
    { takenAt: on("2026-12-27T08:00:00"), peptideName: "Retatrutide" },
    { takenAt: on("2026-12-20T08:00:00"), peptideName: "Retatrutide" },
  ];
  const lunch = entry({ loggedAt: on("2026-12-27T12:00:00") });
  const gap = sinceDose(lunch, doses);
  ok("the nearest earlier dose wins", gap?.hours === 4, JSON.stringify(gap));
  ok("and is named", gap?.name === "Retatrutide", JSON.stringify(gap));
  ok("it reads as hours inside a day", doseGapLabel(gap!) === "4h after Retatrutide", doseGapLabel(gap!));

  const before = entry({ loggedAt: on("2026-12-27T07:00:00") });
  const earlier = sinceDose(before, doses);
  ok("a meal before today's dose falls back to the previous one",
     earlier !== null && earlier.hours > 24, JSON.stringify(earlier));
  ok("which reads as a day number", doseGapLabel(earlier!).startsWith("Day "), doseGapLabel(earlier!));

  const ancient = entry({ loggedAt: on("2026-11-01T12:00:00") });
  ok("nothing within the window gives nothing", sinceDose(ancient, doses) === null);
  ok("and no doses at all gives nothing", sinceDose(lunch, []) === null);

  const immediate = sinceDose(entry({ loggedAt: on("2026-12-27T08:20:00") }), doses);
  ok("twenty minutes after reads as just after",
     doseGapLabel(immediate!) === "Just after Retatrutide", doseGapLabel(immediate!));
}

console.log("");
console.log(`${pass} passed, ${fail} failed`);
console.log("");
process.exit(fail === 0 ? 0 : 1);
