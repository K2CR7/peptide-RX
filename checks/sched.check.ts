/*
  describeSchedule: the stack row's answer to "how often".

  It replaced showing `frequency`, the free text, which was allowed to
  contradict `scheduleDays`, the day set every calculation in the app counts
  against.
*/
import { describeSchedule } from "../app/src/lib/schedule";

let pass = 0, fail = 0;
const ok = (name: string, got: string, want: string) => {
  if (got === want) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log(`  FAIL  ${name}  <- got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
};

console.log("");
console.log("=== the ordinary cases ===");
ok("one day", describeSchedule([4]), "Thu");
ok("three days, in order", describeSchedule([1, 3, 5]), "Mon, Wed, Fri");
ok("two days", describeSchedule([2, 6]), "Tue, Sat");
ok("four days", describeSchedule([1, 2, 3, 4]), "Mon, Tue, Wed, Thu");
ok("all seven", describeSchedule([1, 2, 3, 4, 5, 6, 7]), "Daily");
ok("none", describeSchedule([]), "No days set");

console.log("");
console.log("=== five and six read as what is missing ===");
ok("six days", describeSchedule([1, 2, 3, 4, 5, 6]), "Daily except Sun");
ok("six days, missing a midweek one", describeSchedule([1, 2, 4, 5, 6, 7]), "Daily except Wed");
ok("five days (the working week)", describeSchedule([1, 2, 3, 4, 5]), "Daily except Sat, Sun");
ok("five days, two gaps apart", describeSchedule([1, 3, 4, 5, 7]), "Daily except Tue, Sat");

console.log("");
console.log("=== Monday is 1 and Sunday is 7, like everywhere else ===");
ok("1 is Monday", describeSchedule([1]), "Mon");
ok("7 is Sunday", describeSchedule([7]), "Sun");
ok("and not Sunday-first", describeSchedule([1]) === "Sun" ? "Sun" : "Mon", "Mon");

console.log("");
console.log("=== it does not trust what it is given ===");
ok("unsorted input comes out in week order", describeSchedule([5, 1, 3]), "Mon, Wed, Fri");
ok("a duplicate is not listed twice", describeSchedule([3, 3, 1]), "Mon, Wed");
ok("a zero is dropped, not printed as undefined", describeSchedule([0, 1, 3]), "Mon, Wed");
ok("an eight is dropped too", describeSchedule([1, 3, 8]), "Mon, Wed");
ok("a negative is dropped", describeSchedule([-1, 2]), "Tue");
ok("all-rubbish reads as nothing set", describeSchedule([0, 8, 99]), "No days set");
ok("duplicates do not inflate a full week into 'Daily'",
   describeSchedule([1, 1, 2, 2, 3, 3, 4]), "Mon, Tue, Wed, Thu");
ok("seven distinct days still read Daily even when sent twice",
   describeSchedule([1, 2, 3, 4, 5, 6, 7, 1, 2]), "Daily");

console.log("");
console.log(`${pass} passed, ${fail} failed`);
console.log("");
process.exit(fail === 0 ? 0 : 1);
