/*
  Who may read a medical record.

  This is the highest-stakes code in the app: one query decides whether a
  clinician sees a patient's doses, weight and photographs. e2e.mjs already
  covers the main path (an unredeemed invite grants nothing, a granted scope
  reads, an ungranted scope is refused, a stranger is refused, a revoked grant
  stops reading). This covers what that one does not.

  It reaches into the database directly for the expiry cases, because the only
  way to age a code by 48 hours is to move its timestamp.

  Needs the dev server on :4000 and a reachable DATABASE_URL.
*/
import { PrismaClient } from "@prisma/client";

const API = "http://localhost:4000";
const prisma = new PrismaClient();

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? (pass++, console.log("  PASS  " + n)) : (fail++, console.log("  FAIL  " + n + (x ? "  <- " + x : ""))); };

const call = async (p, o = {}) => {
  const r = await fetch(API + p, {
    method: o.method || "GET",
    headers: { "content-type": "application/json", ...(o.token ? { authorization: "Bearer " + o.token } : {}) },
    ...(o.body ? { body: JSON.stringify(o.body) } : {}),
  });
  const t = await r.text();
  let j = null; try { j = t ? JSON.parse(t) : null; } catch {}
  return { status: r.status, json: j, text: t };
};

async function account(tag) {
  const r = await call("/auth/signup", {
    method: "POST",
    body: { email: `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.test`, password: "test-password-123" },
  });
  if (r.status >= 300) throw new Error(`signup ${tag}: ${r.status} ${r.text.slice(0, 160)}`);
  return { token: r.json.accessToken, id: r.json.user.id };
}

const SCOPED = [
  ["stack", "/stack-items"],
  ["logs", "/injection-logs"],
  ["check-ins", "/checkins"],
  ["nutrition", "/nutrition/logs"],
];

try {
  console.log("");
  console.log("=== a code is single use ===");
  {
    const patient = await account("pt");
    const docA = await account("drA");
    const docB = await account("drB");

    const inv = await call("/share/grants", {
      method: "POST", token: patient.token,
      body: { scopeStack: true, scopeLogs: false, scopeCheckins: false, scopePhotos: false, scopeNutrition: false },
    });
    const code = inv.json.code;

    const first = await call("/share/accept", { method: "POST", token: docA.token, body: { code } });
    ok("the first clinician redeems it", first.status < 300, first.status + " " + first.text.slice(0, 90));

    const second = await call("/share/accept", { method: "POST", token: docB.token, body: { code } });
    ok("a second cannot redeem the same code", second.status >= 400, String(second.status));

    const reader = await call(`/stack-items?patient=${patient.id}`, { token: docB.token });
    ok("and reads nothing with it", reader.status === 403, String(reader.status));
  }

  console.log("");
  console.log("=== an expired code cannot be redeemed ===");
  {
    const patient = await account("pt");
    const doc = await account("dr");
    const inv = await call("/share/grants", {
      method: "POST", token: patient.token,
      body: { scopeStack: true, scopeLogs: false, scopeCheckins: false, scopePhotos: false, scopeNutrition: false },
    });

    await prisma.shareGrant.update({
      where: { id: inv.json.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const late = await call("/share/accept", { method: "POST", token: doc.token, body: { code: inv.json.code } });
    ok("redemption after expiry is refused", late.status >= 400, String(late.status));

    const reader = await call(`/stack-items?patient=${patient.id}`, { token: doc.token });
    ok("and nothing is readable", reader.status === 403, String(reader.status));
  }

  console.log("");
  console.log("=== expiry does NOT end an accepted relationship ===");
  {
    /*
      Deliberate, and documented in lib/access.ts: expiresAt bounds how long an
      unredeemed code can be typed in, not how long the relationship lasts. A
      grant that lapsed on a timer would be worse than useless, because the
      patient would believe their clinician could still see them. Asserted so
      that nobody "fixes" it into a silent lapse.
    */
    const patient = await account("pt");
    const doc = await account("dr");
    const inv = await call("/share/grants", {
      method: "POST", token: patient.token,
      body: { scopeStack: true, scopeLogs: false, scopeCheckins: false, scopePhotos: false, scopeNutrition: false },
    });
    await call("/share/accept", { method: "POST", token: doc.token, body: { code: inv.json.code } });

    await prisma.shareGrant.update({
      where: { id: inv.json.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const still = await call(`/stack-items?patient=${patient.id}`, { token: doc.token });
    ok("an accepted grant still reads after its code's expiry",
       still.status === 200, still.status + "  (if this fails, access now lapses silently)");
  }

  console.log("");
  console.log("=== narrowing a scope takes it away ===");
  {
    const patient = await account("pt");
    const doc = await account("dr");
    const inv = await call("/share/grants", {
      method: "POST", token: patient.token,
      body: { scopeStack: true, scopeLogs: true, scopeCheckins: true, scopePhotos: false, scopeNutrition: false },
    });
    await call("/share/accept", { method: "POST", token: doc.token, body: { code: inv.json.code } });

    const before = await call(`/checkins?patient=${patient.id}`, { token: doc.token });
    ok("check-ins readable while granted", before.status === 200, String(before.status));

    const narrowed = await call(`/share/grants/${inv.json.id}`, {
      method: "PATCH", token: patient.token, body: { scopeCheckins: false },
    });
    ok("the patient can narrow it", narrowed.status < 300, narrowed.status + " " + narrowed.text.slice(0, 90));

    const after = await call(`/checkins?patient=${patient.id}`, { token: doc.token });
    ok("and that scope stops reading at once", after.status === 403, String(after.status));

    const stack = await call(`/stack-items?patient=${patient.id}`, { token: doc.token });
    ok("while the scopes left alone keep reading", stack.status === 200, String(stack.status));
  }

  console.log("");
  console.log("=== only the patient controls their own grant ===");
  {
    const patient = await account("pt");
    const doc = await account("dr");
    const stranger = await account("sn");
    const inv = await call("/share/grants", {
      method: "POST", token: patient.token,
      body: { scopeStack: true, scopeLogs: false, scopeCheckins: false, scopePhotos: false, scopeNutrition: false },
    });
    await call("/share/accept", { method: "POST", token: doc.token, body: { code: inv.json.code } });

    const byDoc = await call(`/share/grants/${inv.json.id}`, {
      method: "PATCH", token: doc.token, body: { scopeCheckins: true },
    });
    ok("the clinician cannot widen their own access", byDoc.status >= 400, String(byDoc.status));

    const byStranger = await call(`/share/grants/${inv.json.id}`, {
      method: "DELETE", token: stranger.token,
    });
    ok("a stranger cannot revoke somebody else's grant", byStranger.status >= 400, String(byStranger.status));

    const still = await call(`/stack-items?patient=${patient.id}`, { token: doc.token });
    ok("and the grant is untouched by either attempt", still.status === 200, String(still.status));
  }

  console.log("");
  console.log("=== a stranger is refused on every scoped route ===");
  {
    const patient = await account("pt");
    const stranger = await account("sn");
    for (const [name, path] of SCOPED) {
      const r = await call(`${path}?patient=${patient.id}`, { token: stranger.token });
      ok(`${name} refuses a stranger`, r.status === 403, String(r.status));
    }
    const anon = await call(`/stack-items?patient=${patient.id}`);
    ok("and an unauthenticated request is refused", anon.status === 401, String(anon.status));
  }

  console.log("");
  console.log("=== a patient id that is not a real account reads nothing ===");
  {
    const doc = await account("dr");
    for (const [name, path] of SCOPED) {
      const r = await call(`${path}?patient=does-not-exist`, { token: doc.token });
      ok(`${name} refuses an invented patient id`, r.status === 403, String(r.status));
    }
  }

  console.log("");
  console.log("=== asking for your own record still works ===");
  {
    const me = await account("me");
    for (const [name, path] of SCOPED) {
      const bare = await call(path, { token: me.token });
      const self = await call(`${path}?patient=${me.id}`, { token: me.token });
      ok(`${name}: own record readable with and without the parameter`,
         bare.status === 200 && self.status === 200, `${bare.status}/${self.status}`);
    }
  }

  console.log("");
  console.log("=== a scope change that cannot be understood is refused, not mis-reported ===");
  {
    /*
      Every field on the scope schema is optional, so a misspelled one parsed
      to {} and an updateMany with no data counts zero rows -- which the handler
      reported as 404 "No such grant." about a grant that exists and is theirs.
      The 404 is now reserved for a grant that really is not yours.
    */
    const patient = await account("pt");
    const doc = await account("dr");
    const stranger = await account("sn");
    const inv = await call("/share/grants", {
      method: "POST", token: patient.token,
      body: { scopeStack: true, scopeLogs: true, scopeCheckins: true, scopePhotos: false, scopeNutrition: false },
    });
    await call("/share/accept", { method: "POST", token: doc.token, body: { code: inv.json.code } });
    const patch = (body, token) =>
      call(`/share/grants/${inv.json.id}`, { method: "PATCH", token, body });

    const typo = await patch({ scopeChekcins: false }, patient.token);
    ok("a misspelled scope is a 400, not a 404", typo.status === 400, String(typo.status));

    const empty = await patch({}, patient.token);
    ok("a body with no scopes at all is a 400", empty.status === 400, String(empty.status));

    const extra = await patch({ scopeCheckins: false, nope: 1 }, patient.token);
    ok("a valid scope plus an unknown key is a 400", extra.status === 400, String(extra.status));

    const real = await patch({ scopeCheckins: false }, patient.token);
    ok("a real narrowing still succeeds", real.status === 200, String(real.status));
    ok("and it actually took", real.json?.scopeCheckins === false, String(real.json?.scopeCheckins));

    const notYours = await patch({ scopeCheckins: true }, stranger.token);
    ok("a stranger with a valid body gets the 404", notYours.status === 404, String(notYours.status));
  }
} finally {
  await prisma.$disconnect();
}

console.log("");
console.log(`${pass} passed, ${fail} failed`);
console.log("");
process.exit(fail === 0 ? 0 : 1);
