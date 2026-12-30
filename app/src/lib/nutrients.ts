/*
WHAT FUEL TRACKS, AND WHAT IT COMPARES AGAINST.

THE KEYS match server/src/lib/nutrients.ts, which says where each one comes
from in USDA data. checks/nutrients.check.mjs fails if the lists drift.

THE REFERENCE VALUES ARE THE DIETARY REFERENCE INTAKES, published by the
National Academies and republished by the NIH Office of Dietary
Supplements (ods.od.nih.gov/HealthInformation/nutrientrecommendations.aspx).
They are population figures, set to cover nearly all healthy people in a
sex and age group. This app reproduces them; it does not compute, adjust
or recommend anything, and it never connects them to a peptide. Each row
says which kind of figure it is:

  RDA   Recommended Dietary Allowance
  AI    Adequate Intake, where there is not enough evidence for an RDA
  UL    Tolerable Upper Intake Level
  CDRR  Chronic Disease Risk Reduction intake (sodium, 2019)

ULs are included only where the published UL applies to intake from food.
Magnesium, vitamin A (as RAE), vitamin E, niacin and folate have ULs that
cover supplements or one form only, so a food total compared against them
would be comparing the wrong thing; they get no upper line here.

Energy, fat, sugars, saturated and trans fat and cholesterol have no DRI
of this kind, so they show amounts only. That is the published position,
not an omission.

Adults only: the app is 18 and over, and pregnancy and lactation have
their own tables, which are not here.
*/

export type NutrientGroup = "General" | "Carbohydrates" | "Fats" | "Protein" | "Vitamins" | "Minerals";

export interface Nutrient {
  key: string;
  label: string;
  unit: "kcal" | "g" | "mg" | "µg";
  group: NutrientGroup;
}

export const NUTRIENTS: Nutrient[] = [
  { key: "energy", label: "Energy", unit: "kcal", group: "General" },
  { key: "water", label: "Water from food", unit: "g", group: "General" },
  { key: "caffeine", label: "Caffeine", unit: "mg", group: "General" },
  { key: "alcohol", label: "Alcohol", unit: "g", group: "General" },

  { key: "carbs", label: "Carbohydrate", unit: "g", group: "Carbohydrates" },
  { key: "fiber", label: "Fiber", unit: "g", group: "Carbohydrates" },
  { key: "sugars", label: "Sugars", unit: "g", group: "Carbohydrates" },

  { key: "fat", label: "Fat", unit: "g", group: "Fats" },
  { key: "satFat", label: "Saturated", unit: "g", group: "Fats" },
  { key: "monoFat", label: "Monounsaturated", unit: "g", group: "Fats" },
  { key: "polyFat", label: "Polyunsaturated", unit: "g", group: "Fats" },
  { key: "transFat", label: "Trans", unit: "g", group: "Fats" },
  { key: "cholesterol", label: "Cholesterol", unit: "mg", group: "Fats" },
  { key: "ala", label: "Omega-3, ALA", unit: "g", group: "Fats" },
  { key: "epaDha", label: "Omega-3, EPA and DHA", unit: "g", group: "Fats" },

  { key: "protein", label: "Protein", unit: "g", group: "Protein" },

  { key: "vitA", label: "Vitamin A", unit: "µg", group: "Vitamins" },
  { key: "vitC", label: "Vitamin C", unit: "mg", group: "Vitamins" },
  { key: "vitD", label: "Vitamin D", unit: "µg", group: "Vitamins" },
  { key: "vitE", label: "Vitamin E", unit: "mg", group: "Vitamins" },
  { key: "vitK", label: "Vitamin K", unit: "µg", group: "Vitamins" },
  { key: "thiamin", label: "Thiamin (B1)", unit: "mg", group: "Vitamins" },
  { key: "riboflavin", label: "Riboflavin (B2)", unit: "mg", group: "Vitamins" },
  { key: "niacin", label: "Niacin (B3)", unit: "mg", group: "Vitamins" },
  { key: "pantothenic", label: "Pantothenic acid (B5)", unit: "mg", group: "Vitamins" },
  { key: "vitB6", label: "Vitamin B6", unit: "mg", group: "Vitamins" },
  { key: "folate", label: "Folate", unit: "µg", group: "Vitamins" },
  { key: "vitB12", label: "Vitamin B12", unit: "µg", group: "Vitamins" },
  { key: "choline", label: "Choline", unit: "mg", group: "Vitamins" },

  { key: "calcium", label: "Calcium", unit: "mg", group: "Minerals" },
  { key: "iron", label: "Iron", unit: "mg", group: "Minerals" },
  { key: "magnesium", label: "Magnesium", unit: "mg", group: "Minerals" },
  { key: "phosphorus", label: "Phosphorus", unit: "mg", group: "Minerals" },
  { key: "potassium", label: "Potassium", unit: "mg", group: "Minerals" },
  { key: "sodium", label: "Sodium", unit: "mg", group: "Minerals" },
  { key: "zinc", label: "Zinc", unit: "mg", group: "Minerals" },
  { key: "copper", label: "Copper", unit: "mg", group: "Minerals" },
  { key: "selenium", label: "Selenium", unit: "µg", group: "Minerals" },
  { key: "manganese", label: "Manganese", unit: "mg", group: "Minerals" },
];

export const NUTRIENT_GROUPS: NutrientGroup[] = [
  "General", "Carbohydrates", "Fats", "Protein", "Vitamins", "Minerals",
];

export const NUTRIENT_BY_KEY: Record<string, Nutrient> = Object.fromEntries(
  NUTRIENTS.map((n) => [n.key, n]),
);

/* ─── Reference groups ─────────────────────────────────────────────── */

export type ReferenceGroup =
  | "F19-30" | "F31-50" | "F51-70" | "F71+"
  | "M19-30" | "M31-50" | "M51-70" | "M71+";

export const REFERENCE_GROUPS: ReferenceGroup[] = [
  "F19-30", "F31-50", "F51-70", "F71+", "M19-30", "M31-50", "M51-70", "M71+",
];

export function referenceLabel(g: ReferenceGroup): string {
  const who = g.startsWith("F") ? "Women" : "Men";
  const band = g.slice(1).replace("-", "–").replace("71+", "71 and over");
  return `${who} ${band}`;
}

/* Four values are the four adult bands in order: 19–30, 31–50, 51–70, 71+. */
type Bands = number | [number, number, number, number];
interface DriRow {
  kind: "RDA" | "AI";
  F: Bands;
  M: Bands;
  upper?: { kind: "UL" | "CDRR"; value: Bands };
}

const DRI: Record<string, DriRow> = {
  protein: { kind: "RDA", F: 46, M: 56 },
  carbs: { kind: "RDA", F: 130, M: 130 },
  fiber: { kind: "AI", F: [25, 25, 21, 21], M: [38, 38, 30, 30] },
  ala: { kind: "AI", F: 1.1, M: 1.6 },

  vitA: { kind: "RDA", F: 700, M: 900 },
  vitC: { kind: "RDA", F: 75, M: 90, upper: { kind: "UL", value: 2000 } },
  vitD: { kind: "RDA", F: [15, 15, 15, 20], M: [15, 15, 15, 20], upper: { kind: "UL", value: 100 } },
  vitE: { kind: "RDA", F: 15, M: 15 },
  vitK: { kind: "AI", F: 90, M: 120 },
  thiamin: { kind: "RDA", F: 1.1, M: 1.2 },
  riboflavin: { kind: "RDA", F: 1.1, M: 1.3 },
  niacin: { kind: "RDA", F: 14, M: 16 },
  pantothenic: { kind: "AI", F: 5, M: 5 },
  vitB6: { kind: "RDA", F: [1.3, 1.3, 1.5, 1.5], M: [1.3, 1.3, 1.7, 1.7], upper: { kind: "UL", value: 100 } },
  folate: { kind: "RDA", F: 400, M: 400 },
  vitB12: { kind: "RDA", F: 2.4, M: 2.4 },
  choline: { kind: "AI", F: 425, M: 550, upper: { kind: "UL", value: 3500 } },

  calcium: {
    kind: "RDA",
    F: [1000, 1000, 1200, 1200],
    M: [1000, 1000, 1000, 1200],
    upper: { kind: "UL", value: [2500, 2500, 2000, 2000] },
  },
  iron: { kind: "RDA", F: [18, 18, 8, 8], M: 8, upper: { kind: "UL", value: 45 } },
  magnesium: { kind: "RDA", F: [310, 320, 320, 320], M: [400, 420, 420, 420] },
  phosphorus: { kind: "RDA", F: 700, M: 700, upper: { kind: "UL", value: [4000, 4000, 4000, 3000] } },
  potassium: { kind: "AI", F: 2600, M: 3400 },
  sodium: { kind: "AI", F: 1500, M: 1500, upper: { kind: "CDRR", value: 2300 } },
  zinc: { kind: "RDA", F: 8, M: 11, upper: { kind: "UL", value: 40 } },
  copper: { kind: "RDA", F: 0.9, M: 0.9, upper: { kind: "UL", value: 10 } },
  selenium: { kind: "RDA", F: 55, M: 55, upper: { kind: "UL", value: 400 } },
  manganese: { kind: "AI", F: 1.8, M: 2.3, upper: { kind: "UL", value: 11 } },
};

export interface Reference {
  kind: "RDA" | "AI";
  value: number;
  upper?: { kind: "UL" | "CDRR"; value: number };
}

/** The published figure for one nutrient and group, or null where there is none. */
export function referenceFor(key: string, group: ReferenceGroup | null | undefined): Reference | null {
  if (!group) return null;
  const row = DRI[key];
  if (!row) return null;
  const band = ["19-30", "31-50", "51-70", "71+"].indexOf(group.slice(1));
  const pick = (b: Bands) => (Array.isArray(b) ? b[band] : b);
  return {
    kind: row.kind,
    value: pick(group.startsWith("F") ? row.F : row.M),
    ...(row.upper ? { upper: { kind: row.upper.kind, value: pick(row.upper.value) } } : {}),
  };
}

/* ─── Adding up a day ──────────────────────────────────────────────── */

export type NutrientMap = Record<string, number>;

export interface Contribution {
  id: string;
  meal: string;
  amount: number;
}

export interface NutrientTotal {
  amount: number;
  /** Food entries with no figure for this nutrient. Their share is unknown, not zero. */
  missing: number;
  sources: Contribution[];
}

interface Summable {
  id: string;
  meal: string;
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  nutrients?: NutrientMap | null;
}

const TYPED: Record<string, "kcal" | "proteinG" | "carbsG" | "fatG"> = {
  energy: "kcal",
  protein: "proteinG",
  carbs: "carbsG",
  fat: "fatG",
};

/*
  NULL IS NOT ZERO, again. An entry typed in by hand has at most its
  calories and three macros; it says nothing about vitamin C, so it is
  counted in `typed` and left out of every micronutrient total, and the
  report says how many such entries there were. A food entry missing one
  nutrient adds to that nutrient's `missing`.
*/
export function sumNutrients(entries: Summable[]): { totals: Record<string, NutrientTotal>; typed: number } {
  const totals: Record<string, NutrientTotal> = {};
  for (const n of NUTRIENTS) totals[n.key] = { amount: 0, missing: 0, sources: [] };
  let typed = 0;

  for (const e of entries) {
    const map = e.nutrients ?? null;
    if (!map) typed++;
    for (const n of NUTRIENTS) {
      let v: number | null | undefined = map ? map[n.key] : undefined;
      if (v == null && TYPED[n.key]) v = e[TYPED[n.key]];
      const t = totals[n.key];
      if (v == null) {
        if (map) t.missing++;
        continue;
      }
      t.amount += v;
      if (v > 0) t.sources.push({ id: e.id, meal: e.meal, amount: v });
    }
  }
  for (const t of Object.values(totals)) t.sources.sort((a, b) => b.amount - a.amount);
  return { totals, typed };
}

/** An amount as a person reads it: no "0.00034 mg". */
export function formatAmount(v: number, unit: string): string {
  let s: string;
  if (v === 0) s = "0";
  else if (v >= 100) s = Math.round(v).toLocaleString();
  else if (v >= 10) s = String(Math.round(v * 10) / 10);
  else if (v >= 1) s = String(Math.round(v * 10) / 10);
  else s = String(Math.round(v * 100) / 100 || "<0.01");
  return unit === "kcal" ? `${s} kcal` : `${s} ${unit}`;
}
