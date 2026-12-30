import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../lib/jwt.js";

export const authRouter = Router();

/**
 * Whole years since a birth date. Derived rather than stored so it can't go
 * stale on someone's birthday and quietly shift their calorie targets.
 */
function ageFromBirthDate(dob: Date, now = new Date()): number {
  let years = now.getFullYear() - dob.getFullYear();
  const beforeBirthdayThisYear =
    now.getMonth() < dob.getMonth() ||
    (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate());
  if (beforeBirthdayThisYear) years -= 1;
  return years;
}

function serializeUser(user: {
  id: string;
  email: string;
  name: string | null;
  role: string;
  sex: string | null;
  experience: string | null;
  weightKg: number | null;
  heightCm: number | null;
  dateOfBirth: Date | null;
  age: number | null;
  confirmedAdultAt: Date | null;
  activityLevel: string | null;
  nutritionGoal: string | null;
  nutrientReference: string | null;
  checkinCadence: string;
  onboardedAt: Date | null;
  tourCompletedAt: Date | null;
  goals: string[];
  medications: string[];
  usedPeptidesBefore: boolean | null;
  priorExperienceNote: string | null;
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    sex: user.sex,
    experience: user.experience,
    weightKg: user.weightKg,
    heightCm: user.heightCm,
    dateOfBirth: user.dateOfBirth ? user.dateOfBirth.toISOString() : null,
    confirmedAdultAt: user.confirmedAdultAt ? user.confirmedAdultAt.toISOString() : null,
    age: user.dateOfBirth ? ageFromBirthDate(user.dateOfBirth) : user.age,
    activityLevel: user.activityLevel,
    nutritionGoal: user.nutritionGoal,
    nutrientReference: user.nutrientReference,
    checkinCadence: user.checkinCadence,
    onboardedAt: user.onboardedAt ? user.onboardedAt.toISOString() : null,
    tourCompletedAt: user.tourCompletedAt ? user.tourCompletedAt.toISOString() : null,
    goals: user.goals,
    medications: user.medications,
    usedPeptidesBefore: user.usedPeptidesBefore,
    priorExperienceNote: user.priorExperienceNote,
  };
}

authRouter.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.userId! } });
  if (!user) return res.status(404).json({ error: "Not found" });
  res.json(serializeUser(user));
});

const updateProfileSchema = z.object({
  name: z.string().optional(),
  /*
    WHAT THE CALCULATOR ASKED FOR.

    sex, heightCm, activityLevel and nutritionGoal were the inputs to a
    Mifflin-St Jeor calorie target, and experience was going to tune how much
    the app explained. The calculator is gone. No screen has sent any of
    these since, and the profile form that collected them went with it -- so
    the route was accepting five fields that nothing could produce and
    nothing would read.

    weightKg stays, and is the one that earned it: check-ins record weight
    and Progress charts it.

    The columns stay too, and the two rows holding values keep them. Still
    returned by /auth/me for the same reason.
  */
  weightKg: z.number().positive().optional(),
  /*
    A DATE OF BIRTH IS NO LONGER ACCEPTED, and neither is a bare age.

    The only thing this app ever derived from a birth date was whether the
    age was at least 18 -- and the step that asked for it told the user it
    was "Used for your calorie and macro targets", which stopped being true
    when the calculator went and was a thin justification for a precise
    identifier before that.

    A full birth date is not a mild thing to hold next to health records.
    HIPAA's Safe Harbor method lists birth date among the eighteen
    identifiers that must come out before a record counts as de-identified,
    and permits the year alone. This app hands records to clinicians, so the
    less of that it carries, the less there is to leak.

    What it needs is the answer to the question it was actually asking.
  */
  confirmedAdult: z.boolean().optional(),
  /*
    Which Dietary Reference Intake group Fuel compares against: sex and an
    adult age band, the way the DRI tables are published. A band, not an
    age, for the same reason the birth date went. Null shows amounts only.
  */
  nutrientReference: z
    .enum(["F19-30", "F31-50", "F51-70", "F71+", "M19-30", "M31-50", "M51-70", "M71+"])
    .nullable()
    .optional(),
  checkinCadence: z.enum(["DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY"]).optional(),

  // Onboarding. Dates come over as booleans — the client says "this is done"
  // and the server stamps the time, so a client clock can't set it.
  onboarded: z.boolean().optional(),
  tourCompleted: z.boolean().optional(),
  /*
    goals, usedPeptidesBefore and priorExperienceNote are no longer
    accepted. Nothing in the app ever read them, so there was no purpose
    for the collection to be necessary to, and the onboarding steps that
    asked are gone.

    THE COLUMNS STAY, and so does the one row that holds an answer:
    dropping somebody's own data to tidy a schema is not a trade worth
    making. They are still returned by /auth/me, so nothing that has data
    loses sight of it; the app simply stops asking anybody new.
  */
  medications: z.array(z.string()).optional(),

/*
  STRICT, so a field this route no longer accepts comes back as a 400 rather
  than being quietly stripped. Zod drops unknown keys by default, which meant
  a client sending dateOfBirth got a cheerful 200 and a profile with no birth
  date in it -- the same silence whether the field was removed on purpose or
  the key was simply misspelled. An old build deserves to be told.
*/
}).strict();

authRouter.patch("/me", requireAuth, async (req, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  // The client reports completion as a boolean and the server stamps the
  // time, so a wrong device clock can't write a bogus date — and re-sending
  // `onboarded: true` can't quietly move the original timestamp.
  const { onboarded, tourCompleted, confirmedAdult, ...rest } = parsed.data;
  const existing = await prisma.user.findUnique({
    where: { id: req.userId! },
    select: { onboardedAt: true, tourCompletedAt: true, confirmedAdultAt: true },
  });

  const user = await prisma.user.update({
    where: { id: req.userId! },
    data: {
      ...rest,
      // Same shape as onboarded below: the client says that it happened and
      // the server stamps when, so a wrong device clock cannot write a bogus
      // date and re-confirming cannot move the original.
      ...(confirmedAdult !== undefined
        ? { confirmedAdultAt: confirmedAdult ? (existing?.confirmedAdultAt ?? new Date()) : null }
        : {}),
      ...(onboarded !== undefined
        ? { onboardedAt: onboarded ? (existing?.onboardedAt ?? new Date()) : null }
        : {}),
      ...(tourCompleted !== undefined
        ? { tourCompletedAt: tourCompleted ? (existing?.tourCompletedAt ?? new Date()) : null }
        : {}),
    },
  });
  res.json(serializeUser(user));
});

const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function issueTokens(userId: string) {
  const accessToken = signAccessToken(userId);
  const refreshToken = signRefreshToken(userId);
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    },
  });
  return { accessToken, refreshToken };
}

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().optional(),
  /*
    Which app this account gets. Absent means PATIENT, so every existing
    client keeps working unchanged.

    This is self-declared and it is allowed to be, because it grants
    nothing. A clinician account can read exactly one thing more than a
    brand new patient account can: nothing. Everything it eventually sees
    arrives through a ShareGrant that a patient created, scoped and can
    revoke. Someone who lies here gets a different set of tabs and an empty
    patient list.

    Verifying a medical licence is the right call for a product that acts
    on this claim. This one does not act on it.
  */
  role: z.enum(["PATIENT", "CLINICIAN"]).optional(),

  /*
    Strict. `role` and `name` are both optional, so Zod stripped a misspelled
    one and signed the person up anyway -- a typo in `role` silently produced
    a patient account for somebody who asked for a clinician one, who then
    finds the wrong set of tabs and no way to tell why.
  */
}).strict();

authRouter.post("/signup", async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const { email, password, name, role } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return res.status(409).json({ error: "Email already registered" });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  /*
    A clinician skips first-run, and it is these two timestamps that do it
    (see App.tsx: both must be set to reach the app).

    The survey asks for date of birth, body weight, height, activity level
    and nutrition goal in order to compute the account holder's macros, and
    the tour walks through logging your own dose and building your own
    meal. Put a provider through that and the first thing the product does
    is ask a doctor their weight before letting them see a patient. None of
    the five answers is ever read for a clinician account.
  */
  const clinician = role === "CLINICIAN";
  const now = new Date();
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      name,
      role: clinician ? "CLINICIAN" : "PATIENT",
      ...(clinician ? { onboardedAt: now, tourCompletedAt: now } : null),
    },
  });

  const tokens = await issueTokens(user.id);
  res.status(201).json({
    user: serializeUser(user),
    ...tokens,
  });
});

const loginSchema = z
  .object({
    email: z.string().email(),
    password: z.string(),
  })
  .strict();

authRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const tokens = await issueTokens(user.id);
  res.json({ user: serializeUser(user), ...tokens });
});

const refreshSchema = z.object({ refreshToken: z.string() }).strict();

authRouter.post("/refresh", async (req, res) => {
  const parsed = refreshSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const { refreshToken } = parsed.data;

  let userId: string;
  try {
    userId = verifyRefreshToken(refreshToken).sub;
  } catch {
    return res.status(401).json({ error: "Invalid or expired refresh token" });
  }

  const tokenHash = hashToken(refreshToken);
  const stored = await prisma.refreshToken.findFirst({
    where: { userId, tokenHash, expiresAt: { gt: new Date() } },
  });
  if (!stored) {
    return res.status(401).json({ error: "Refresh token revoked or unknown" });
  }

  // Rotate: delete the used token, issue a new pair.
  await prisma.refreshToken.delete({ where: { id: stored.id } });
  const tokens = await issueTokens(userId);
  res.json(tokens);
});

authRouter.post("/logout", async (req, res) => {
  const parsed = refreshSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  await prisma.refreshToken.deleteMany({
    where: { tokenHash: hashToken(parsed.data.refreshToken) },
  });
  res.status(204).send();
});

/**
 * Wipe the signed-in user's tracked data, keeping the account itself.
 *
 * Scoped deliberately: stack items, their injection logs, check-ins, their
 * photos, and nutrition records. The account, password and profile answers
 * survive, because this is "start the protocol over", not "delete me".
 *
 * `replayFirstRun` additionally clears the onboarding stamps so the survey and
 * tour run again. It is separate from the wipe so either can be done alone —
 * replaying the tutorial should not cost you your history.
 */
const resetSchema = z.object({
  clearData: z.boolean().optional(),
  replayFirstRun: z.boolean().optional(),
});

authRouter.post("/me/reset", requireAuth, async (req, res) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const { clearData = false, replayFirstRun = false } = parsed.data;
  const userId = req.userId!;

  if (clearData) {
    // InjectionLog cascades from StackItem, CheckinPhoto from Checkin, so the
    // parents are enough. Done in one transaction: a half-cleared account is
    // worse than either outcome.
    await prisma.$transaction([
      prisma.stackItem.deleteMany({ where: { userId } }),
      prisma.checkin.deleteMany({ where: { userId } }),
      prisma.nutritionLog.deleteMany({ where: { userId } }),
    ]);
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: replayFirstRun ? { onboardedAt: null, tourCompletedAt: null } : {},
  });

  res.json(serializeUser(user));
});
