/*
  Dose formatting, against ISMP's error-prone dose designations list.

  Every assertion in the first block corresponds to a row of that list with a
  documented tenfold-or-worse misread behind it. Several of these already
  passed before this file existed; they are here so they keep passing, because
  the failure mode is somebody "simplifying" formatDoseValue back to
  String(value) and nothing noticing.

  Run with TZ-independent, locale-dependent care: the grouping test asserts a
  separator is present, not which character it is, because ISMP's own note
  says a comma is a decimal point in some countries.
*/
import {
  DOSE_GAP,
  doseParts,
  formatDose,
  formatDoseValue,
  normalizeUnit,
  speakDose,
} from "../app/src/lib/dose";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra ? "  <- " + extra : "")); }
};

console.log("");
console.log("=== ISMP: leading and trailing zeros ===");
ok("a dose under 1 keeps its leading zero", formatDoseValue(0.5) === "0.5", formatDoseValue(0.5));
ok("never bare .5, which reads as 5", !formatDoseValue(0.5).startsWith("."), formatDoseValue(0.5));
ok("a whole dose has no trailing zero", formatDoseValue(1) === "1", formatDoseValue(1));
ok("and 1.0 is never rendered, which reads as 10", formatDoseValue(1.0) === "1", formatDoseValue(1.0));
ok("1.50 collapses to 1.5", formatDoseValue(1.5) === "1.5", formatDoseValue(1.5));
ok("0.25 survives intact", formatDoseValue(0.25) === "0.25", formatDoseValue(0.25));

console.log("");
console.log("=== ISMP: large doses without properly placed commas ===");
{
  /*
    The listed misreads: 100000 units taken as 10,000 or 1,000,000, and
    1000000 taken as 100,000. The dose picker offers 1000 through 10000 as
    presets, so this is the app's ordinary path, not an edge case.
  */
  const grouped = (s: string) => /[^0-9.\-]/.test(s);
  ok("1,000 is grouped", grouped(formatDoseValue(1000)), formatDoseValue(1000));
  ok("10,000 is grouped", grouped(formatDoseValue(10000)), formatDoseValue(10000));
  ok("100,000 is grouped", grouped(formatDoseValue(100000)), formatDoseValue(100000));
  ok("1,000,000 is grouped", grouped(formatDoseValue(1000000)), formatDoseValue(1000000));
  ok("and the bare string ISMP names is never produced",
     formatDoseValue(10000) !== "10000", formatDoseValue(10000));

  ok("999 is NOT grouped, there is nothing to group",
     !grouped(formatDoseValue(999)), formatDoseValue(999));
  ok("and grouping does not reintroduce a trailing zero",
     formatDoseValue(1000) === (1000).toLocaleString(undefined, { maximumFractionDigits: 4 }),
     formatDoseValue(1000));
  ok("a grouped value keeps its fraction", /5/.test(formatDoseValue(1500.5)), formatDoseValue(1500.5));
}

console.log("");
console.log("=== ISMP: error-prone unit abbreviations ===");
ok("U becomes units, never left as U", normalizeUnit("U") === "units", normalizeUnit("U"));
ok("lowercase u too", normalizeUnit("u") === "units", normalizeUnit("u"));
ok("IU becomes units", normalizeUnit("IU") === "units", normalizeUnit("IU"));
ok("micro sign becomes mcg", normalizeUnit("\u00b5g") === "mcg", normalizeUnit("\u00b5g"));
ok("ug becomes mcg", normalizeUnit("ug") === "mcg", normalizeUnit("ug"));
ok("cc becomes mL", normalizeUnit("cc") === "mL", normalizeUnit("cc"));
ok("lowercase ml becomes mL, because l reads as 1",
   normalizeUnit("ml") === "mL", normalizeUnit("ml"));

console.log("");
console.log("=== ISMP: adequate space between dose and unit ===");
{
  /*
    "The m in mg, or U in Units, has been mistaken as one or two zeros when
    flush against the dose, risking a 10- to 100-fold overdose." The space has
    to be there AND has to be non-breaking, so the row cannot wrap between the
    number and the unit and recreate the ambiguity at the line end.
  */
  const joined = formatDose(10, "units");
  ok("number and unit are separated", /10.units/.test(joined), JSON.stringify(joined));
  ok("by a NON-BREAKING space", joined.charCodeAt(2) === 160, String(joined.charCodeAt(2)));
  ok("never flush, which reads as extra zeros", joined !== "10units", joined);

  ok("DOSE_GAP is that same non-breaking space",
     DOSE_GAP.length === 1 && DOSE_GAP.charCodeAt(0) === 160, String(DOSE_GAP.charCodeAt(0)));

  const parts = doseParts(10, "U");
  ok("the split form normalises the unit too", parts.unit === "units", parts.unit);
  ok("and its halves rejoin with DOSE_GAP to exactly formatDose",
     parts.value + DOSE_GAP + parts.unit === formatDose(10, "U"),
     parts.value + "|" + parts.unit);
}

console.log("");
console.log("=== spoken, for the screen reader ===");
ok("units are spoken as a word", speakDose(10, "U").includes("units"), speakDose(10, "U"));
ok("mcg is spoken in full", speakDose(250, "mcg").includes("micrograms"), speakDose(250, "mcg"));
ok("mg is spoken in full", speakDose(2, "mg").includes("milligrams"), speakDose(2, "mg"));

console.log("");
console.log("=== nothing is NaN on screen ===");
ok("an infinite dose is a dash, not Infinity", formatDoseValue(Infinity) === "\u2014", formatDoseValue(Infinity));
ok("NaN too", formatDoseValue(NaN) === "\u2014", formatDoseValue(NaN));
ok("zero is a real measurement", formatDoseValue(0) === "0", formatDoseValue(0));

console.log("");
console.log(`${pass} passed, ${fail} failed`);
console.log("");
process.exit(fail === 0 ? 0 : 1);
