/*
THE NUTRIENTS FUEL TRACKS, AND WHERE EACH ONE COMES FROM IN USDA DATA.

The key is what gets stored (Food.nutrients, NutritionLog.nutrients) and
what the app's lib/nutrients.ts labels and draws. The two lists must name
the same keys; checks/nutrients.check.mjs compares them.

`fdc` is a list of USDA FoodData Central nutrient ids tried in order, first
figure wins. Foundation foods often carry energy only as the Atwater
figures (2048, 2047) and sugars as 1063 rather than 2000, so those are
fallbacks. `sum` ids are added together instead (EPA + DHA).
*/

export interface NutrientSource {
  key: string;
  unit: "kcal" | "g" | "mg" | "µg";
  fdc?: number[];
  sum?: number[];
}

export const NUTRIENT_SOURCES: NutrientSource[] = [
  { key: "energy", unit: "kcal", fdc: [1008, 2048, 2047] },
  { key: "water", unit: "g", fdc: [1051] },
  { key: "caffeine", unit: "mg", fdc: [1057] },
  { key: "alcohol", unit: "g", fdc: [1018] },

  { key: "carbs", unit: "g", fdc: [1005] },
  { key: "fiber", unit: "g", fdc: [1079] },
  { key: "sugars", unit: "g", fdc: [2000, 1063] },

  { key: "fat", unit: "g", fdc: [1004] },
  { key: "satFat", unit: "g", fdc: [1258] },
  { key: "monoFat", unit: "g", fdc: [1292] },
  { key: "polyFat", unit: "g", fdc: [1293] },
  { key: "transFat", unit: "g", fdc: [1257] },
  { key: "cholesterol", unit: "mg", fdc: [1253] },
  { key: "ala", unit: "g", fdc: [1404, 1270] },
  { key: "epaDha", unit: "g", sum: [1278, 1272] },

  { key: "protein", unit: "g", fdc: [1003] },

  { key: "vitA", unit: "µg", fdc: [1106] },
  { key: "vitC", unit: "mg", fdc: [1162] },
  { key: "vitD", unit: "µg", fdc: [1114] },
  { key: "vitE", unit: "mg", fdc: [1109] },
  { key: "vitK", unit: "µg", fdc: [1185] },
  { key: "thiamin", unit: "mg", fdc: [1165] },
  { key: "riboflavin", unit: "mg", fdc: [1166] },
  { key: "niacin", unit: "mg", fdc: [1167] },
  { key: "pantothenic", unit: "mg", fdc: [1170] },
  { key: "vitB6", unit: "mg", fdc: [1175] },
  { key: "folate", unit: "µg", fdc: [1190] },
  { key: "vitB12", unit: "µg", fdc: [1178] },
  { key: "choline", unit: "mg", fdc: [1180] },

  { key: "calcium", unit: "mg", fdc: [1087] },
  { key: "iron", unit: "mg", fdc: [1089] },
  { key: "magnesium", unit: "mg", fdc: [1090] },
  { key: "phosphorus", unit: "mg", fdc: [1091] },
  { key: "potassium", unit: "mg", fdc: [1092] },
  { key: "sodium", unit: "mg", fdc: [1093] },
  { key: "zinc", unit: "mg", fdc: [1095] },
  { key: "copper", unit: "mg", fdc: [1098] },
  { key: "selenium", unit: "µg", fdc: [1103] },
  { key: "manganese", unit: "mg", fdc: [1101] },
];

export const NUTRIENT_KEYS = NUTRIENT_SOURCES.map((n) => n.key);

export type NutrientMap = Record<string, number>;

/** Round to something a person would read, without losing small vitamins. */
export function tidy(v: number): number {
  if (v >= 100) return Math.round(v);
  if (v >= 1) return Math.round(v * 10) / 10;
  return Math.round(v * 1000) / 1000;
}

/**
 * A food's per-100 g map, scaled to an amount eaten. Keys the food lacks
 * stay absent: scaling unknown gives unknown.
 */
export function scale(per100: NutrientMap, grams: number): NutrientMap {
  const out: NutrientMap = {};
  for (const [k, v] of Object.entries(per100)) {
    if (typeof v === "number" && Number.isFinite(v)) out[k] = tidy((v * grams) / 100);
  }
  return out;
}
