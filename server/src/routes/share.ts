import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { AccessError, grantForConversation } from "../lib/access.js";

export const shareRouter = Router();

/*
  THE INVITE CODE.

  Eight characters from a 32-letter alphabet is 40 bits, which is not
  password strength and is not meant to be: it exists to be read down a
  phone or typed off a screen in a clinic. What makes that safe is the
  short life and the single use -- a code is only ever accepted while the
  grant is unredeemed, and it stops working the moment it is taken.

  The alphabet drops I, L, O, U, 0 and 1. The first four are the pairs
  people mishear and mistype; U is dropped so the generator cannot produce
  a word someone has to read aloud to their doctor.
*/
const ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
const CODE_TTL_HOURS = 72;

function makeCode(): string {
  let out = "";
  for (let i = 0; i < 8; i++) out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return out;
}

const scopeSchema = z.object({
  scopeStack: z.boolean().optional(),
  scopeLogs: z.boolean().optional(),
  scopeCheckins: z.boolean().optional(),
  scopePhotos: z.boolean().optional(),
  scopeNutrition: z.boolean().optional(),
});

const publicGrant = {
  id: true,
  label: true,
  code: true,
  createdAt: true,
  expiresAt: true,
  acceptedAt: true,
  revokedAt: true,
  scopeStack: true,
  scopeLogs: true,
  scopeCheckins: true,
  scopePhotos: true,
  scopeNutrition: true,
} as const;

/* ---------------------------------------------------------------- patient */

/** Everyone the signed-in user has let in, live or not. */
shareRouter.get("/grants", async (req, res) => {
  const grants = await prisma.shareGrant.findMany({
    where: { patientId: req.userId! },
    orderBy: { createdAt: "desc" },
    select: {
      ...publicGrant,
      clinician: { select: { id: true, name: true, email: true } },
    },
  });
  res.json(grants);
});

/** Mint an invite. */
shareRouter.post("/grants", async (req, res) => {
  const parsed = scopeSchema.extend({ label: z.string().trim().min(1).max(80).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid invite." });

  const expiresAt = new Date(Date.now() + CODE_TTL_HOURS * 3600 * 1000);

  /*
    Collisions are vanishingly unlikely but not impossible, and the column
    is unique, so a clash would surface as a 500 on an action the patient
    cannot retry their way out of. Three attempts costs nothing.
  */
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const grant = await prisma.shareGrant.create({
        data: { patientId: req.userId!, code: makeCode(), expiresAt, ...parsed.data },
        select: publicGrant,
      });
      return res.status(201).json(grant);
    } catch (err) {
      if (attempt === 2) throw err;
    }
  }
});

/** Change what an existing grant covers. */
shareRouter.patch("/grants/:id", async (req, res) => {
  const parsed = scopeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid scopes." });

  // Scoped to the patient in the where clause, so another user's grant id
  // simply matches nothing rather than being found and then rejected.
  const result = await prisma.shareGrant.updateMany({
    where: { id: req.params.id, patientId: req.userId! },
    data: parsed.data,
  });
  if (result.count === 0) return res.status(404).json({ error: "No such grant." });

  const grant = await prisma.shareGrant.findUnique({ where: { id: req.params.id }, select: publicGrant });
  res.json(grant);
});

/*
  Withdraw access.

  A revoke, not a delete: the row stays so the patient keeps a record of
  who had access and when it ended, and so the conversation remains
  readable to both sides. Deleting would erase the evidence of the sharing
  along with the sharing.
*/
shareRouter.delete("/grants/:id", async (req, res) => {
  const result = await prisma.shareGrant.updateMany({
    where: { id: req.params.id, patientId: req.userId!, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (result.count === 0) return res.status(404).json({ error: "No such grant." });
  res.status(204).end();
});

/* -------------------------------------------------------------- clinician */

/** Redeem a code. */
shareRouter.post("/accept", async (req, res) => {
  const parsed = z.object({ code: z.string().trim().min(4).max(16) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter the code you were given." });

  const code = parsed.data.code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const grant = await prisma.shareGrant.findUnique({ where: { code } });

  // One message for every failure. Telling the difference between "no such
  // code" and "already used" would turn this into an oracle someone could
  // grind against to discover live codes.
  const bad = () => res.status(404).json({ error: "That code is not valid." });
  if (!grant || grant.acceptedAt || grant.revokedAt || grant.expiresAt < new Date()) return bad();
  if (grant.patientId === req.userId!) {
    return res.status(400).json({ error: "That is your own invite." });
  }

  const updated = await prisma.shareGrant.update({
    where: { id: grant.id },
    data: { clinicianId: req.userId!, acceptedAt: new Date() },
    select: { ...publicGrant, patient: { select: { id: true, name: true, email: true } } },
  });
  res.status(200).json(updated);
});

/** The patients who have let the signed-in user in. */
shareRouter.get("/patients", async (req, res) => {
  const grants = await prisma.shareGrant.findMany({
    where: { clinicianId: req.userId!, acceptedAt: { not: null } },
    orderBy: { acceptedAt: "desc" },
    select: {
      ...publicGrant,
      patient: { select: { id: true, name: true, email: true } },
    },
  });
  res.json(grants);
});

/* ----------------------------------------------------------------- thread */

shareRouter.get("/grants/:id/messages", async (req, res) => {
  const { grant, canPost } = await grantForConversation(req.params.id, req.userId!);

  const messages = await prisma.shareMessage.findMany({
    where: { grantId: grant.id },
    orderBy: { createdAt: "asc" },
    select: { id: true, body: true, senderId: true, createdAt: true, readAt: true },
  });

  // Mark what the other side wrote as seen, not your own.
  await prisma.shareMessage.updateMany({
    where: { grantId: grant.id, senderId: { not: req.userId! }, readAt: null },
    data: { readAt: new Date() },
  });

  res.json({ messages, canPost });
});

shareRouter.post("/grants/:id/messages", async (req, res) => {
  const parsed = z.object({ body: z.string().trim().min(1).max(2000) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Write something first." });

  const { grant, canPost } = await grantForConversation(req.params.id, req.userId!);
  if (!canPost) return res.status(403).json({ error: "This conversation is closed." });

  const message = await prisma.shareMessage.create({
    data: { grantId: grant.id, senderId: req.userId!, body: parsed.data.body },
    select: { id: true, body: true, senderId: true, createdAt: true, readAt: true },
  });
  res.status(201).json(message);
});

/* Access failures carry their own status; everything else is a 500. */
shareRouter.use((err: unknown, _req: unknown, res: import("express").Response, next: import("express").NextFunction) => {
  if (err instanceof AccessError) return res.status(err.status).json({ error: err.message });
  next(err);
});
