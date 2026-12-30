/*
THE FOOD DATABASE, READ-ONLY.

Every row came from USDA FoodData Central (scripts/import-fdc.ts) or from a
barcode looked up on Open Food Facts and kept here so the next scan of the
same product does not leave the building.

Search is a plain ILIKE over 13-odd thousand names, every word required,
then ranked here. That is fast enough at this size and needs no Postgres
extension, which keeps the local setup to "install Postgres".
*/
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import type { NutrientMap } from "../lib/nutrients.js";

export const foodsRouter = Router();

const listed = { id: true, source: true, name: true, category: true, nutrients: true, portions: true } as const;

/*
  Rank by how a person means a search, not by how USDA spells a food.
  "banana" should put "Bananas, raw" above "Bread, banana": the first
  comma-separated part of a USDA name is the food itself, and everything
  after it describes the form.
*/
function score(name: string, nutrients: unknown, words: string[]): number {
  const lower = name.toLowerCase();
  const head = lower.split(",")[0];
  const headWords = head.split(/[^a-z0-9]+/);
  /* A whole word, allowing a plural: "egg" is "eggs" but not "eggplant". */
  const same = (h: string, w: string) => h === w || h === `${w}s` || h === `${w}es`;
  let s = 0;
  if (same(headWords[0], words[0])) s += 60;
  else if (headWords.some((h) => same(h, words[0]))) s += 35;
  else if (head.startsWith(words[0])) s += 20;
  /* "Rice, white" is the rice; "Rice milk" is something made of it. */
  if (headWords.length === words.length && words.every((w, i) => same(headWords[i], w))) s += 25;
  if (words.every((w) => head.includes(w))) s += 30;
  if (/\braw\b/.test(lower) && words.length === 1) s += 6;
  /* Prefer the foods that can actually fill the nutrient report. */
  s += Object.keys((nutrients as object) ?? {}).length / 5;
  s -= lower.length / 5;
  return s;
}

foodsRouter.get("/search", async (req, res) => {
  const q = z.string().trim().min(1).max(80).safeParse(req.query.q);
  if (!q.success) return res.status(400).json({ error: "q is required" });

  const words = q.data
    .toLowerCase()
    .split(/[^a-z0-9%]+/)
    .filter((w) => w.length > 0)
    .slice(0, 6);
  if (!words.length) return res.json([]);

  const rows = await prisma.food.findMany({
    where: { AND: words.map((w) => ({ name: { contains: w, mode: "insensitive" as const } })) },
    select: listed,
    take: 400,
  });
  rows.sort((a, b) => score(b.name, b.nutrients, words) - score(a.name, a.nutrients, words));
  res.json(rows.slice(0, 40));
});

/*
  BARCODES, via Open Food Facts (ODbL; credited in the app). Their API asks
  for an identifying User-Agent and allows about 15 reads a minute, so the
  answer is stored and every later scan is a local read. Label data only:
  OFF rarely carries more than a dozen nutrients, and the food says so.
*/
const OFF_FIELDS: [string, string, number][] = [
  // [our key, OFF nutriment, multiply the per-100 g figure by]
  ["energy", "energy-kcal_100g", 1],
  ["protein", "proteins_100g", 1],
  ["carbs", "carbohydrates_100g", 1],
  ["fat", "fat_100g", 1],
  ["fiber", "fiber_100g", 1],
  ["sugars", "sugars_100g", 1],
  ["satFat", "saturated-fat_100g", 1],
  ["transFat", "trans-fat_100g", 1],
  ["cholesterol", "cholesterol_100g", 1000],
  ["sodium", "sodium_100g", 1000],
  ["potassium", "potassium_100g", 1000],
  ["calcium", "calcium_100g", 1000],
  ["iron", "iron_100g", 1000],
  ["magnesium", "magnesium_100g", 1000],
  ["zinc", "zinc_100g", 1000],
  ["vitC", "vitamin-c_100g", 1000],
  ["vitD", "vitamin-d_100g", 1_000_000],
  ["vitA", "vitamin-a_100g", 1_000_000],
  ["caffeine", "caffeine_100g", 1000],
];

foodsRouter.get("/barcode/:code", async (req, res) => {
  const code = req.params.code;
  if (!/^\d{8,14}$/.test(code)) return res.status(400).json({ error: "Not a barcode" });

  const known = await prisma.food.findFirst({ where: { barcode: code }, select: listed });
  if (known) return res.json(known);

  let body: { status?: number; product?: Record<string, unknown> };
  try {
    const r = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,nutriments,serving_size,serving_quantity`,
      { headers: { "User-Agent": "peptide-rx/0.1 (food log)" }, signal: AbortSignal.timeout(8000) },
    );
    if (r.status === 404) return res.status(404).json({ error: "Not found" });
    if (!r.ok) return res.status(502).json({ error: "Lookup failed" });
    body = (await r.json()) as typeof body;
  } catch {
    return res.status(502).json({ error: "Lookup failed" });
  }
  const p = body.product;
  if (body.status !== 1 || !p) return res.status(404).json({ error: "Not found" });

  const n = (p.nutriments ?? {}) as Record<string, unknown>;
  const nutrients: NutrientMap = {};
  for (const [key, field, k] of OFF_FIELDS) {
    const v = Number(n[field]);
    if (n[field] !== undefined && n[field] !== "" && Number.isFinite(v)) {
      nutrients[key] = Math.round(v * k * 1000) / 1000;
    }
  }
  if (nutrients.energy == null && nutrients.protein == null) {
    return res.status(404).json({ error: "No nutrition facts" });
  }
  const name = [p.brands, p.product_name].filter((x) => typeof x === "string" && x.trim()).join(" ").trim();
  const serving = Number(p.serving_quantity);
  const portions = Number.isFinite(serving) && serving > 0
    ? [{ label: typeof p.serving_size === "string" && p.serving_size ? `1 serving (${p.serving_size})` : "1 serving", grams: serving }]
    : [];

  const food = await prisma.food.upsert({
    where: { source_sourceId: { source: "OFF", sourceId: code } },
    create: { source: "OFF", sourceId: code, barcode: code, name: name || `Barcode ${code}`, nutrients, portions },
    update: {},
    select: listed,
  });
  res.json(food);
});

foodsRouter.get("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Bad id" });
  const food = await prisma.food.findUnique({ where: { id }, select: listed });
  if (!food) return res.status(404).json({ error: "Not found" });
  res.json(food);
});
