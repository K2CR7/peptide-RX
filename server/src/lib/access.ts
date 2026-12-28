/*
WHO IS ALLOWED TO READ WHOSE RECORD.

Every GET route used to answer that with `req.userId!`, which was correct
only because the viewer and the owner were always the same person. Sharing
makes them two different people, and there were 24 of those call sites. A
check written out at each one is 24 chances to get it wrong, and the way
this fails is not a crash -- it is quietly serving the wrong patient's
medical record to someone who is legitimately signed in.

So there is exactly one way to find out whose data a request may touch, and
it is this file.

READS ONLY. There is no write counterpart on purpose. Mutating routes keep
their bare `req.userId!` and never look at the `patient` parameter, so a
clinician cannot write to a patient's record even if they ask to -- not
because a check refuses them, but because no code path exists that would
take their request anywhere other than their own row. A capability that
was never built cannot be bypassed.
*/
import type { Request } from "express";
import { prisma } from "./prisma.js";

/** The categories a patient grants separately. */
export type Scope = "stack" | "logs" | "checkins" | "photos" | "nutrition";

const COLUMN: Record<Scope, "scopeStack" | "scopeLogs" | "scopeCheckins" | "scopePhotos" | "scopeNutrition"> = {
  stack: "scopeStack",
  logs: "scopeLogs",
  checkins: "scopeCheckins",
  photos: "scopePhotos",
  nutrition: "scopeNutrition",
};

export class AccessError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * A grant that is live right now: redeemed, not withdrawn.
 *
 * Expiry deliberately is not checked here. `expiresAt` governs how long an
 * unredeemed CODE can be typed in; once a grant has been accepted the
 * relationship lasts until the patient ends it. An access that quietly
 * lapsed on a timer would be worse than useless -- the patient would
 * believe their provider could still see them.
 */
function liveGrant(patientId: string, clinicianId: string) {
  return { patientId, clinicianId, acceptedAt: { not: null }, revokedAt: null } as const;
}

/**
 * Whose record this request is for, given what it wants to read.
 *
 * With no `patient` query parameter this is just the signed-in user, which
 * is what every existing call does. With one, the viewer must hold a live
 * grant from that patient AND that grant must cover this scope.
 *
 * The two failure modes are told apart on purpose: no grant at all is a
 * 403, while a grant that simply does not include this category is a 403
 * with a different message, so a provider can be told "they have not
 * shared photos with you" instead of being left guessing.
 */
export async function subjectFor(req: Request, scope: Scope): Promise<string> {
  const viewer = req.userId;
  if (!viewer) throw new AccessError(401, "Not signed in.");

  const raw = req.query.patient;
  const requested = typeof raw === "string" && raw.length > 0 ? raw : null;
  if (requested === null || requested === viewer) return viewer;

  // All five columns rather than the one in question: a computed key
  // defeats Prisma's generated types, and losing that checking on the one
  // query that decides who sees a medical record is a bad trade for four
  // booleans.
  const grant = await prisma.shareGrant.findFirst({
    where: liveGrant(requested, viewer),
    select: {
      scopeStack: true,
      scopeLogs: true,
      scopeCheckins: true,
      scopePhotos: true,
      scopeNutrition: true,
    },
  });

  if (!grant) throw new AccessError(403, "You do not have access to this record.");
  if (!grant[COLUMN[scope]]) {
    throw new AccessError(403, `This record is not shared with you at the ${scope} level.`);
  }
  return requested;
}

/**
 * The grant two people are talking through, for the message routes.
 *
 * Either side may read and post, and a revoked grant still reads: the
 * patient does not lose what they were told by withdrawing access, and the
 * clinician does not keep a live channel after they do. `canPost` is what
 * separates those.
 */
export async function grantForConversation(grantId: string, viewerId: string) {
  const grant = await prisma.shareGrant.findUnique({ where: { id: grantId } });
  if (!grant) throw new AccessError(404, "No such conversation.");

  const isPatient = grant.patientId === viewerId;
  const isClinician = grant.clinicianId === viewerId;
  if (!isPatient && !isClinician) throw new AccessError(403, "Not your conversation.");
  if (!grant.acceptedAt) throw new AccessError(403, "This invite has not been accepted yet.");

  return { grant, isPatient, canPost: grant.revokedAt === null };
}

const ALL_SCOPES: Record<Scope, boolean> = {
  stack: true, logs: true, checkins: true, photos: true, nutrition: true,
};

/**
 * Everything the viewer may see of this subject.
 *
 * `subjectFor` answers "may you open this door"; this answers "and what is
 * behind it", which is a different question whenever one response carries
 * more than one category. Check-ins are the case that forced it: the
 * photos come back nested inside them, so a provider granted check-ins but
 * not photos must be served the check-ins with the photos removed. The
 * route cannot refuse -- it has to filter -- and to filter it needs the
 * scopes themselves, not a yes or no about one of them.
 */
export async function scopesFor(viewerId: string, subjectId: string): Promise<Record<Scope, boolean>> {
  if (viewerId === subjectId) return ALL_SCOPES;

  const grant = await prisma.shareGrant.findFirst({
    where: liveGrant(subjectId, viewerId),
    select: {
      scopeStack: true, scopeLogs: true, scopeCheckins: true,
      scopePhotos: true, scopeNutrition: true,
    },
  });
  if (!grant) throw new AccessError(403, "You do not have access to this record.");

  return {
    stack: grant.scopeStack,
    logs: grant.scopeLogs,
    checkins: grant.scopeCheckins,
    photos: grant.scopePhotos,
    nutrition: grant.scopeNutrition,
  };
}
