/*
LOAD USDA FOODDATA CENTRAL INTO THE FOOD TABLE.

  npx tsx scripts/import-fdc.ts <folder with the unzipped JSON files>

Reads Foundation, SR Legacy and FNDDS (Survey) from the JSON downloads at
https://fdc.nal.usda.gov/download-datasets/. The data is public domain
(CC0); USDA asks to be credited as "USDA FoodData Central", which the Add
food sheet does.

Safe to run twice: rows are keyed on (source, sourceId) and existing ones
are skipped, so a re-run only adds foods a newer release introduced.
Pass --replace to overwrite existing rows' figures instead.
*/
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/prisma.js";
import { NUTRIENT_SOURCES, type NutrientMap, tidy } from "../src/lib/nutrients.js";

interface FdcNutrient {
  nutrient?: { id: number };
  amount?: number;
}
interface FdcPortion {
  amount?: number;
  value?: number;
  gramWeight?: number;
  modifier?: string;
  portionDescription?: string;
  measureUnit?: { name?: string; abbreviation?: string };
}
interface FdcFood {
  fdcId: number;
  description: string;
  foodNutrients?: FdcNutrient[];
  foodPortions?: FdcPortion[];
  foodCategory?: { description?: string };
  wweiaFoodCategory?: { wweiaFoodCategoryDescription?: string };
}

const SETS = [
  { source: "FOUNDATION", match: /foundation_food.*\.json$/i, key: "FoundationFoods" },
  { source: "SR_LEGACY", match: /sr_legacy_food.*\.json$/i, key: "SRLegacyFoods" },
  { source: "FNDDS", match: /survey.*\.json$/i, key: "SurveyFoods" },
];

function nutrientsOf(food: FdcFood): NutrientMap {
  const raw = new Map<number, number>();
  for (const n of food.foodNutrients ?? []) {
    if (n.nutrient?.id != null && typeof n.amount === "number") raw.set(n.nutrient.id, n.amount);
  }
  const out: NutrientMap = {};
  for (const s of NUTRIENT_SOURCES) {
    if (s.fdc) {
      const id = s.fdc.find((i) => raw.has(i));
      if (id != null) out[s.key] = tidy(raw.get(id)!);
    } else if (s.sum) {
      const have = s.sum.filter((i) => raw.has(i));
      if (have.length) out[s.key] = tidy(have.reduce((t, i) => t + raw.get(i)!, 0));
    }
  }
  return out;
}

function portionsOf(food: FdcFood): { label: string; grams: number }[] {
  const out: { label: string; grams: number }[] = [];
  const seen = new Set<string>();
  for (const p of food.foodPortions ?? []) {
    if (!p.gramWeight || p.gramWeight <= 0) continue;
    let label: string;
    if (p.portionDescription) {
      if (/not specified/i.test(p.portionDescription)) continue;
      label = p.portionDescription;
    } else {
      const n = p.amount ?? p.value ?? 1;
      const unit = p.measureUnit?.name && p.measureUnit.name !== "undetermined"
        ? p.measureUnit.abbreviation || p.measureUnit.name
        : "";
      label = [n, unit, p.modifier ?? ""].filter((x) => x !== "").join(" ").trim();
    }
    /* RACC is the FDA's "reference amount customarily consumed". */
    label = label.replace(/\s+/g, " ").replace(/^1 RACC$/i, "1 standard serving");
    if (!label || seen.has(label)) continue;
    seen.add(label);
    out.push({ label, grams: Math.round(p.gramWeight * 10) / 10 });
  }
  return out;
}

async function main() {
  const dir = process.argv[2];
  const replace = process.argv.includes("--replace");
  if (!dir) throw new Error("usage: tsx scripts/import-fdc.ts <folder> [--replace]");
  const files = fs.readdirSync(dir);

  for (const set of SETS) {
    const file = files.find((f) => set.match.test(f));
    if (!file) {
      console.log(`  ${set.source}: no file, skipped`);
      continue;
    }
    const foods: FdcFood[] = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"))[set.key];
    const rows = foods
      .map((f) => ({
        source: set.source,
        sourceId: String(f.fdcId),
        name: f.description.trim(),
        category: f.foodCategory?.description ?? f.wweiaFoodCategory?.wweiaFoodCategoryDescription ?? null,
        nutrients: nutrientsOf(f),
        portions: portionsOf(f),
      }))
      // A food with no energy and no protein figure is not something a person can log.
      .filter((r) => r.nutrients.energy != null || r.nutrients.protein != null);

    let added = 0;
    for (let i = 0; i < rows.length; i += 500) {
      const batch = rows.slice(i, i + 500);
      if (replace) {
        for (const r of batch) {
          await prisma.food.upsert({
            where: { source_sourceId: { source: r.source, sourceId: r.sourceId } },
            create: r,
            update: { name: r.name, category: r.category, nutrients: r.nutrients, portions: r.portions },
          });
        }
        added += batch.length;
      } else {
        added += (await prisma.food.createMany({ data: batch, skipDuplicates: true })).count;
      }
    }
    console.log(`  ${set.source}: ${rows.length} foods read, ${added} ${replace ? "written" : "added"}`);
  }
  console.log(`  total foods: ${await prisma.food.count()}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
