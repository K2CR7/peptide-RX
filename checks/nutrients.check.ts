/*
  The nutrient catalogue and the reference table, against the real modules.

  The keys are written in two places (server/src/lib/nutrients.ts says
  where each comes from in USDA data, app/src/lib/nutrients.ts labels and
  draws it). A key in one list and not the other is a nutrient that is
  imported and never shown, or shown and always empty, and neither fails
  loudly on its own.
*/
import { NUTRIENT_KEYS, scale } from "../server/src/lib/nutrients";
import { NUTRIENTS, formatAmount, referenceFor, sumNutrients } from "../app/src/lib/nutrients";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra ? "  <- " + extra : "")); }
};

console.log("");
console.log("=== the two nutrient lists name the same keys ===");
const app = NUTRIENTS.map((n) => n.key);
const onlyServer = NUTRIENT_KEYS.filter((k) => !app.includes(k));
const onlyApp = app.filter((k) => !NUTRIENT_KEYS.includes(k));
ok("every imported nutrient is shown", onlyServer.length === 0, onlyServer.join(","));
ok("every shown nutrient is imported", onlyApp.length === 0, onlyApp.join(","));
ok("no key twice", new Set(app).size === app.length);

console.log("");
console.log("=== scaling keeps unknown unknown ===");
const s = scale({ energy: 89, vitC: 8.7 }, 200);
ok("200 g of 89 kcal/100 g is 178 kcal", s.energy === 178, String(s.energy));
ok("vitamin C scales too", s.vitC === 17.4, String(s.vitC));
ok("a nutrient the food lacks stays absent, not 0", !("iron" in s));

console.log("");
console.log("=== the published figures ===");
ok("iron, women 31-50: RDA 18 mg", referenceFor("iron", "F31-50")?.value === 18);
ok("iron, women 51-70: RDA 8 mg", referenceFor("iron", "F51-70")?.value === 8);
ok("calcium, men 51-70: 1000 mg", referenceFor("calcium", "M51-70")?.value === 1000);
ok("calcium, women 51-70: 1200 mg", referenceFor("calcium", "F51-70")?.value === 1200);
ok("calcium UL over 50 is 2000 mg", referenceFor("calcium", "F51-70")?.upper?.value === 2000);
ok("vitamin D over 70 is 20 µg", referenceFor("vitD", "M71+")?.value === 20);
ok("sodium carries the CDRR, not a UL", referenceFor("sodium", "F19-30")?.upper?.kind === "CDRR");
ok("fiber is an AI", referenceFor("fiber", "M19-30")?.kind === "AI");
ok("energy has no reference figure", referenceFor("energy", "F19-30") === null);
ok("magnesium has no food UL", referenceFor("magnesium", "M31-50")?.upper === undefined);
ok("no group, no figure", referenceFor("iron", null) === null);

console.log("");
console.log("=== a day's totals: null is not zero ===");
const day = sumNutrients([
  { id: "a", meal: "Banana", kcal: 105, proteinG: 1, carbsG: 27, fatG: 0, nutrients: { energy: 105, protein: 1.3, vitC: 10 } },
  { id: "b", meal: "Egg", kcal: 72, proteinG: 6, carbsG: 0, fatG: 5, nutrients: { energy: 72, protein: 6.3 } },
  { id: "c", meal: "Lunch out", kcal: 600, proteinG: null, carbsG: null, fatG: null, nutrients: null },
]);
ok("energy adds typed and food entries", day.totals.energy.amount === 777, String(day.totals.energy.amount));
ok("vitamin C counts only what has a figure", day.totals.vitC.amount === 10);
ok("the egg is counted as missing vitamin C", day.totals.vitC.missing === 1);
ok("the typed lunch is not counted as missing vitamin C, it is counted as typed", day.typed === 1);
ok("sources are ranked by amount", day.totals.protein.sources[0].meal === "Egg");
ok("a 0 is not listed as a source", day.totals.fat.sources.every((x) => x.amount > 0));

console.log("");
console.log("=== amounts read like amounts ===");
ok("1234 mg", formatAmount(1234.4, "mg") === "1,234 mg" || formatAmount(1234.4, "mg") === "1234 mg", formatAmount(1234.4, "mg"));
ok("0.0004 mg is not printed as 0", formatAmount(0.0004, "mg") !== "0 mg", formatAmount(0.0004, "mg"));

console.log("");
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
