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

  /*
    Strict, and at least one key, because every field here is optional and
    Zod strips what it does not know. A misspelled scope parsed to {}, and an
    updateMany with no data counts zero rows, so a patient trying to turn off
    scopeCheckins with a typo got 404 "No such grant." about a grant that
    exists and is theirs. Failing loudly but describing the wrong problem is
    a bad error on the one screen where a patient decides who sees their
    record. Now the typo is a 400 that says the scopes are invalid, and the
    404 is reserved for a grant that really is not theirs.
  */
}).strict();

/*
  The same five, for a PATCH, where at least one of them has to be present:
  an updateMany with no data counts zero rows, which the handler would report
  as a grant that does not exist.
*/
const patchScopeSchema = scopeSchema.refine((v) => Object.keys(v).length > 0, {
  message: "No scopes given.",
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

/*
  THE LAST LINE AND THE UNREAD COUNT.

  A conversation list that carries only a name is a list of doors. What
  decides which row you open is the last thing said and whether anything is
  waiting, so both list routes return them and neither screen has to fetch
  every thread to find out.

  TWO QUERIES FOR THE WHOLE LIST, not two per row. Postgres returns the
  newest message per grant with DISTINCT ON, which Prisma exposes as
  `distinct` alongside an ordered findMany -- the order has to start with
  the distinct column for that to be legal -- and the unread tally is one
  groupBy. Neither grows with the number of conversations.

  UNREAD IS COUNTED FROM THE VIEWER'S SIDE, which is the only side that
  makes sense: a message is unread if somebody ELSE wrote it and this
  reader has not opened the thread since. Your own messages are never
  unread to you, and the thread route is what clears them.
*/
type WithConversation<T> = T & {
  lastMessage: { body: string; senderId: string; createdAt: Date } | null;
  unreadCount: number;
};

async function withConversations<T extends { id: string }>(
  grants: T[],
  viewerId: string,
): Promise<WithConversation<T>[]> {
  const ids = grants.map((g) => g.id);
  if (ids.length === 0) return [];

  const [latest, unread] = await Promise.all([
    prisma.shareMessage.findMany({
      where: { grantId: { in: ids } },
      orderBy: [{ grantId: "asc" }, { createdAt: "desc" }],
      distinct: ["grantId"],
      select: { grantId: true, body: true, senderId: true, createdAt: true },
    }),
    prisma.shareMessage.groupBy({
      by: ["grantId"],
      where: { grantId: { in: ids }, senderId: { not: viewerId }, readAt: null },
      _count: { _all: true },
    }),
  ]);

  const lastBy = new Map(latest.map((m) => [m.grantId, m]));
  const countBy = new Map(unread.map((u) => [u.grantId, u._count._all]));

  return grants.map((g) => {
    const last = lastBy.get(g.id);
    return {
      ...g,
      lastMessage: last
        ? { body: last.body, senderId: last.senderId, createdAt: last.createdAt }
        : null,
      unreadCount: countBy.get(g.id) ?? 0,
    };
  });
}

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
  res.json(await withConversations(grants, req.userId!));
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
  const parsed = patchScopeSchema.safeParse(req.body);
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
  res.json(await withConversations(grants, req.userId!));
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
