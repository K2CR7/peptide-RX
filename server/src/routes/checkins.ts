import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { getSignedUploadUrl } from "../lib/r2.js";
import { prisma } from "../lib/prisma.js";
import { scopesFor, subjectFor } from "../lib/access.js";

export const checkinsRouter = Router();

checkinsRouter.get("/", async (req, res) => {
  const userId = await subjectFor(req, "checkins");

  /*
    Photos are a scope of their own, and they arrive nested inside the
    check-ins rather than from a route a provider could simply be refused.
    So the include is conditional: someone granted check-ins but not photos
    gets the numbers with the images absent, not an error.

    The array is still present and empty rather than missing, so the client
    renders "no photos" instead of breaking on an undefined field -- a
    provider who was not given photos should see a record without them, not
    a record that looks broken.
  */
  const scopes = await scopesFor(req.userId!, userId);
  const checkins = await prisma.checkin.findMany({
    where: { userId },
    include: { photos: scopes.photos },
    orderBy: { createdAt: "desc" },
  });

  res.json(scopes.photos ? checkins : checkins.map((c) => ({ ...c, photos: [] })));
});

// Client asks for a presigned URL, uploads the compressed photo directly to
// R2, then includes the returned publicUrl when it POSTs the checkin below.
const uploadUrlSchema = z.object({
  angle: z.enum(["front", "side", "back"]),
  contentType: z.string().default("image/jpeg"),
});

checkinsRouter.post("/upload-url", async (req, res) => {
  const parsed = uploadUrlSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const key = `checkins/${req.userId}/${randomUUID()}-${parsed.data.angle}.jpg`;
  const urls = await getSignedUploadUrl(key, parsed.data.contentType);
  res.json(urls);
});

const createSchema = z.object({
  weightKg: z.number().positive().optional(),
  bodyFatPct: z.number().min(0).max(100).optional(),
  energy: z.number().int().min(1).max(10).optional(),
  mood: z.number().int().min(1).max(10).optional(),
  notes: z.string().optional(),
  /*
    Capped and de-duplicated server-side, not just in the picker.

    The chips are a fixed list in the client today, but this is a public
    endpoint and the next client — or a replayed request — can send anything.
    The bound keeps an unbounded array out of the row and the length cap keeps
    a single tag from being a paragraph.
  */
  tags: z
    .array(z.string().trim().min(1).max(32))
    .max(12)
    .default([])
    .transform((t) => [...new Set(t)]),
  photos: z
    .array(z.object({ angle: z.enum(["front", "side", "back"]), url: z.string().url() }))
    .default([]),
});

checkinsRouter.post("/", async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const { photos, ...rest } = parsed.data;
  const checkin = await prisma.checkin.create({
    data: {
      ...rest,
      userId: req.userId!,
      photos: { create: photos },
    },
    include: { photos: true },
  });
  res.status(201).json(checkin);
});

checkinsRouter.delete("/:id", async (req, res) => {
  const existing = await prisma.checkin.findFirst({
    where: { id: req.params.id, userId: req.userId! },
  });
  if (!existing) return res.status(404).json({ error: "Not found" });
  await prisma.checkin.delete({ where: { id: existing.id } });
  res.status(204).send();
});
