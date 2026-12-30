/*
THE FOOD LOG.

What this used to be: two features, one of which was never built and the
other of which was never called. `/plans` stored an AI-generated meal plan
as a JSON blob -- the client hook for reading them existed and nothing in
the app ever rendered one -- and `/logs` accepted a meal name and a note
from nobody, because the Fuel tab had no logging in it at all. The table
was empty, the plan table was empty, and the provider's record view
faithfully reported "Nothing logged yet" about a feature that could not log.

So the plans are gone and the log is a log.

NULL IS NOT ZERO. Every number here is optional because there is no food
database behind this app: a meal is whatever the person typed, and its
calories are whatever they chose to enter, which is usually nothing. A day
total has to be built from the entries that carry numbers while saying how
many did not -- see dayTotals in the client. Defaulting a missing figure to
zero would turn "I did not measure this" into "this had no energy in it".

WHAT THIS RECORDS AND WHAT IT REFUSES TO CONCLUDE. Portion and symptom
exist because of who uses this app: on a GLP-1 the failure mode is
appetite suppression, so what was served and what was finished are
different facts, and published guidance tells patients to track which foods
worsen symptoms. Both are the user's own scales. Nothing on this server
interprets them, scores them, warns about them or sets a target for them.
*/
import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { subjectFor } from "../lib/access.js";
import { type NutrientMap, scale } from "../lib/nutrients.js";

export const nutritionRouter = Router();

/** Everything a log row shows anybody, patient or provider. */
const publicLog = {
  id: true,
  meal: true,
  notes: true,
  loggedAt: true,
  kcal: true,
  proteinG: true,
  carbsG: true,
  fatG: true,
  portion: true,
  symptom: true,
  foodId: true,
  grams: true,
  nutrients: true,
  mealGroup: true,
} as const;

/*
  A whole-number field that is allowed to be absent, and allowed to be sent
  as null to clear it.

  The distinction matters on PATCH: leaving `kcal` out means "do not touch
  the calories", and sending null means "I no longer claim to know them".
  A schema that could not express both would make an entered figure
  impossible to take back.
*/
const optionalInt = (max: number) => z.number().int().min(0).max(max).nullable().optional();

const PORTIONS = ["FINISHED", "PARTIAL", "BARELY"] as const;

const logFields = {
  meal: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(500).nullable().optional(),
  loggedAt: z.string().datetime().optional(),
  kcal: optionalInt(20000),
  proteinG: optionalInt(2000),
  carbsG: optionalInt(2000),
  fatG: optionalInt(2000),
  portion: z.enum(PORTIONS).nullable().optional(),
  /* The user's own 0-3 scale. Validated for range only: what a 2 means is
     the user's business and this server has no opinion about it. */
  symptom: z.number().int().min(0).max(3).nullable().optional(),
  /* From the food database. The client sends which food and how much; the
     server works out what that amount contains, so a client cannot write
     nutrient figures that the food does not have. */
  foodId: z.number().int().positive().nullable().optional(),
  grams: z.number().positive().max(5000).nullable().optional(),
  mealGroup: z.enum(["BREAKFAST", "LUNCH", "DINNER", "SNACK"]).nullable().optional(),
};

/*
  What a food entry contains, from the food row itself. The four headline
  figures are written to the same columns a typed entry uses, so every
  total, chart and provider view that already reads kcal and protein keeps
  working without knowing where the numbers came from.
*/
async function fromFood(foodId: number, grams: number) {
  const food = await prisma.food.findUnique({ where: { id: foodId }, select: { nutrients: true } });
  if (!food) return null;
  const n = scale(food.nutrients as NutrientMap, grams);
  const whole = (v: number | undefined) => (v == null ? null : Math.round(v));
  return {
    nutrients: n,
    kcal: whole(n.energy),
    proteinG: whole(n.protein),
    carbsG: whole(n.carbs),
    fatG: whole(n.fat),
  };
}

/* Both strict: every field but `meal` is optional, so a misspelled one would
   parse cleanly and the entry would save without it. */
const createLogSchema = z.object(logFields).strict();
/* Everything optional on an edit, but the title may not be blanked: an
   entry with no title is a row nobody can identify in a list. */
const updateLogSchema = z.object({ ...logFields, meal: logFields.meal.optional() }).strict();

/*
  READ, with an optional window.

  `from` and `to` are ISO instants and the window is half-open [from, to),
  which is what makes "one day" expressible without the caller having to
  know anything about the length of a day in the user's timezone. Absent,
  the whole history comes back newest first, which is what the provider's
  record view wants.
*/
nutritionRouter.get("/logs", async (req, res) => {
  const userId = await subjectFor(req, "nutrition");

  const range = z
    .object({ from: z.string().datetime().optional(), to: z.string().datetime().optional() })
    .safeParse(req.query);
  if (!range.success) return res.status(400).json({ error: "Invalid date range." });

  const { from, to } = range.data;
  const logs = await prisma.nutritionLog.findMany({
    where: {
      userId,
      ...(from || to
        ? { loggedAt: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lt: new Date(to) } : {}) } }
        : {}),
    },
    orderBy: { loggedAt: "desc" },
    select: publicLog,
  });
  res.json(logs);
});

nutritionRouter.post("/logs", async (req, res) => {
  const parsed = createLogSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid entry." });

  const { loggedAt, ...rest } = parsed.data;
  let derived = {};
  if (rest.foodId != null) {
    if (rest.grams == null) return res.status(400).json({ error: "A food entry needs an amount." });
    const d = await fromFood(rest.foodId, rest.grams);
    if (!d) return res.status(400).json({ error: "No such food." });
    derived = d;
  }
  const log = await prisma.nutritionLog.create({
    /*
      req.userId, never a patient parameter. A provider reading this
      category through a grant can GET it and there is no code path that
      would let their POST land anywhere but their own record -- which is
      the rule the whole access model rests on, stated in lib/access.ts.
    */
    data: { ...rest, ...derived, userId: req.userId!, ...(loggedAt ? { loggedAt: new Date(loggedAt) } : {}) },
    select: publicLog,
  });
  res.status(201).json(log);
});

/*
  EDIT AND DELETE, which a log is not a log without.

  Both are scoped to the owner in the where clause rather than fetched and
  then checked, so another user's id matches nothing instead of being found
  and refused. `updateMany` and `deleteMany` are what make that expressible
  in one statement; the count is how we tell "not yours" from "not there",
  and both answer 404 because the caller is entitled to neither.
*/
nutritionRouter.patch("/logs/:id", async (req, res) => {
  const parsed = updateLogSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid entry." });

  const { loggedAt, ...rest } = parsed.data;

  /*
    Changing the food or the amount recomputes everything the entry
    contains, and clearing the food clears its nutrients. A food entry's
    figures are the food's: typed kcal in the same request is overwritten.
  */
  let derived: Record<string, unknown> = {};
  if (rest.foodId !== undefined || rest.grams !== undefined) {
    const current = await prisma.nutritionLog.findFirst({
      where: { id: req.params.id, userId: req.userId! },
      select: { foodId: true, grams: true },
    });
    if (!current) return res.status(404).json({ error: "No such entry." });
    const foodId = rest.foodId !== undefined ? rest.foodId : current.foodId;
    const grams = rest.grams !== undefined ? rest.grams : current.grams;
    if (foodId == null) {
      derived = { nutrients: Prisma.DbNull, grams: null };
    } else {
      if (grams == null) return res.status(400).json({ error: "A food entry needs an amount." });
      const d = await fromFood(foodId, grams);
      if (!d) return res.status(400).json({ error: "No such food." });
      derived = d;
    }
  }
  const result = await prisma.nutritionLog.updateMany({
    where: { id: req.params.id, userId: req.userId! },
    data: { ...rest, ...derived, ...(loggedAt ? { loggedAt: new Date(loggedAt) } : {}) },
  });
  if (result.count === 0) return res.status(404).json({ error: "No such entry." });

  const log = await prisma.nutritionLog.findUnique({ where: { id: req.params.id }, select: publicLog });
  res.json(log);
});

nutritionRouter.delete("/logs/:id", async (req, res) => {
  const result = await prisma.nutritionLog.deleteMany({
    where: { id: req.params.id, userId: req.userId! },
  });
  if (result.count === 0) return res.status(404).json({ error: "No such entry." });
  res.status(204).end();
});
