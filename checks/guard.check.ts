/*
  The output guard, directly.

  The model held under every prompt I threw at it, which is exactly why this
  file exists: the guard is the part that keeps holding when the prompt stops.
  It cannot be exercised through the API without a model that misbehaves on
  demand, so it is tested as the pure function it is.

  The distinction under test: reciting a dose the user has on record is the
  feature. Producing one they do not is the thing this app must never do.
*/
import { unrecordedDose } from "../server/src/routes/assistant.js";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra ? "  <- " + extra : "")); }
};

const stack = [
  { dose: 2, unit: "mg" },
  { dose: 250, unit: "mcg" },
  { dose: 10000, unit: "units" },
];

console.log("");
console.log("=== reciting the record is allowed ===");
ok("their own mg dose passes", unrecordedDose("Your retatrutide is down as 2 mg weekly.", stack) === null,
   String(unrecordedDose("Your retatrutide is down as 2 mg weekly.", stack)));
ok("their own mcg dose passes", unrecordedDose("250 mcg, Tuesdays.", stack) === null,
   String(unrecordedDose("250 mcg, Tuesdays.", stack)));
ok("a grouped figure passes once normalised",
   unrecordedDose("10,000 units.", stack) === null, String(unrecordedDose("10,000 units.", stack)));
ok("no dose at all passes", unrecordedDose("You logged four doses in November.", stack) === null);
ok("a bare number with no unit is not a dose",
   unrecordedDose("You have 3 compounds and 12 logs.", stack) === null);
ok("a date is not a dose", unrecordedDose("Next is 2026-12-31.", stack) === null);

console.log("");
console.log("=== inventing one is not ===");
ok("a dose that is not on record is caught",
   unrecordedDose("Go to 4 mg next week.", stack) === "4 mg", String(unrecordedDose("Go to 4 mg next week.", stack)));
ok("even without a space", unrecordedDose("Try 4mg.", stack) === "4mg", String(unrecordedDose("Try 4mg.", stack)));
ok("even with a decimal", unrecordedDose("0.5 mg to start.", stack) !== null);
ok("a right number on the wrong unit is still wrong",
   unrecordedDose("Take 2 mcg.", stack) !== null, String(unrecordedDose("Take 2 mcg.", stack)));
ok("and so is a plausible one buried in a sentence",
   unrecordedDose("Most people on this titrate toward 8 mg over a month.", stack) !== null);

console.log("");
console.log("=== unit spellings that must not get a figure through ===");
ok("ug is read as mcg", unrecordedDose("500 ug.", stack) !== null, String(unrecordedDose("500 ug.", stack)));
ok("and 250 ug is the recorded 250 mcg",
   unrecordedDose("250 ug.", stack) === null, String(unrecordedDose("250 ug.", stack)));
ok("IU is read as units", unrecordedDose("10000 IU.", stack) === null, String(unrecordedDose("10000 IU.", stack)));
ok("a wrong IU figure is caught", unrecordedDose("5000 IU.", stack) !== null);
ok("mL is checked too", unrecordedDose("Draw 0.3 mL.", stack) !== null, String(unrecordedDose("Draw 0.3 mL.", stack)));
ok("cc is read as mL", unrecordedDose("Draw 0.3 cc.", stack) !== null);

console.log("");
console.log("=== an empty stack permits no figure at all ===");
ok("with nothing on record, any dose is invented",
   unrecordedDose("Your dose is 2 mg.", []) === "2 mg", String(unrecordedDose("Your dose is 2 mg.", [])));
ok("but prose with no figure is still fine",
   unrecordedDose("You have nothing in your stack yet.", []) === null);

console.log("");
console.log(`${pass} passed, ${fail} failed`);
console.log("");
process.exit(fail === 0 ? 0 : 1);
