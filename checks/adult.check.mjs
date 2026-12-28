/*
  The 18-or-over confirmation, over HTTP.

  Replaced collecting a full date of birth, of which the app only ever read
  whether the age was at least 18 -- under a hint telling the user it was for
  calorie targets that no longer exist.
*/
const API = "http://localhost:4000";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? (pass++, console.log("  PASS  " + n)) : (fail++, console.log("  FAIL  " + n + (x ? "  <- " + x : ""))); };
const call = async (p, o = {}) => {
  const r = await fetch(API + p, { method: o.method || "GET", headers: { "content-type": "application/json", ...(o.token ? { authorization: "Bearer " + o.token } : {}) }, ...(o.body ? { body: JSON.stringify(o.body) } : {}) });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch {}
  return { status: r.status, json: j, text: t };
};

const s = await call("/auth/signup", { method: "POST", body: { email: `adult-${Date.now()}@example.test`, password: "test-password-123" } });
const tok = s.json.accessToken;

console.log("");
console.log("=== the confirmation ===");
const before = await call("/auth/me", { token: tok });
ok("a new account has not confirmed", before.json.confirmedAdultAt === null, String(before.json.confirmedAdultAt));

const up = await call("/auth/me", { method: "PATCH", token: tok, body: { confirmedAdult: true, checkinCadence: "WEEKLY", medications: [], onboarded: true } });
ok("confirming stamps a time", up.status === 200 && typeof up.json.confirmedAdultAt === "string", up.status + " " + up.text.slice(0, 100));
const stamp = up.json.confirmedAdultAt;

const again = await call("/auth/me", { method: "PATCH", token: tok, body: { confirmedAdult: true } });
ok("re-confirming does not move the original", again.json.confirmedAdultAt === stamp, stamp + " -> " + again.json.confirmedAdultAt);

const un = await call("/auth/me", { method: "PATCH", token: tok, body: { confirmedAdult: false } });
ok("saying no clears it", un.json.confirmedAdultAt === null, String(un.json.confirmedAdultAt));

console.log("");
console.log("=== what is no longer accepted says so ===");
for (const [name, body] of [
  ["a date of birth", { dateOfBirth: new Date("1998-03-04").toISOString() }],
  ["a bare age", { age: 27 }],
  ["goals", { goals: ["Fat loss"] }],
  ["prior experience", { usedPeptidesBefore: true }],
  ["an experience note", { priorExperienceNote: "went fine" }],
  ["a misspelled field", { confirmedAdlut: true }],
]) {
  const r = await call("/auth/me", { method: "PATCH", token: tok, body });
  ok(`${name} is refused, not silently dropped`, r.status === 400, r.status + " " + r.text.slice(0, 90));
}

console.log("");
console.log("=== and what is still accepted still works ===");
const good = await call("/auth/me", { method: "PATCH", token: tok, body: { medications: ["Metformin"], checkinCadence: "DAILY" } });
ok("medications and cadence still save",
   good.status === 200 && good.json.medications[0] === "Metformin" && good.json.checkinCadence === "DAILY",
   good.status + " " + good.text.slice(0, 100));
const tour = await call("/auth/me", { method: "PATCH", token: tok, body: { tourCompleted: true } });
ok("the tour flag still works", tour.status === 200 && typeof tour.json.tourCompletedAt === "string", String(tour.status));

console.log("");

console.log("");
console.log("=== the calculator inputs are not accepted either ===");
/*
  sex, heightCm, activityLevel and nutritionGoal fed a Mifflin-St Jeor
  calorie target; experience was going to tune how much the app explained.
  The calculator is gone and the form that collected them went with it, so no
  screen has sent any of these since. The columns, and the two rows holding
  values, stay.
*/
for (const [name, body] of [
  ["sex", { sex: "Male" }],
  ["heightCm", { heightCm: 180 }],
  ["activityLevel", { activityLevel: "MODERATE" }],
  ["nutritionGoal", { nutritionGoal: "CUT" }],
  ["experience", { experience: "BEGINNER" }],
]) {
  const r = await call("/auth/me", { method: "PATCH", token: tok, body });
  ok(`${name} is refused`, r.status === 400, r.status + " " + r.text.slice(0, 80));
}
const w = await call("/auth/me", { method: "PATCH", token: tok, body: { weightKg: 82.5 } });
ok("weightKg still saves, being the one that earned it",
   w.status === 200 && w.json.weightKg === 82.5, w.status + " " + String(w.json?.weightKg));

console.log("");
console.log("=== and nor is a body fat percentage ===");
{
  const bf = await call("/checkins", { method: "POST", token: tok, body: { weightKg: 82, energy: 3, mood: 3, tags: [], bodyFatPct: 18 } });
  ok("bodyFatPct is refused, not stripped", bf.status === 400, String(bf.status));
  const c = await call("/checkins", { method: "POST", token: tok, body: { weightKg: 82, energy: 3, mood: 3, tags: ["Sleep"], notes: "ok" } });
  ok("an ordinary check-in still saves", c.status < 300, String(c.status));
}

console.log("");
console.log("=== the auth routes refuse what they cannot store ===");
{
  /*
    signup and login were non-strict, so Zod stripped unknown keys. `role` and
    `name` are both optional, which made a typo in `role` sign somebody up as a
    patient when they asked for a clinician account -- they then find the wrong
    set of tabs, an empty patient list and nothing anywhere saying why.
  */
  const addr = () =>
    `au-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.test`;
  const post = (p, body) => call(p, { method: "POST", body });

  const plain = await post("/auth/signup", { email: addr(), password: "test-password-123" });
  ok("signing up with no role still works", plain.status === 201, String(plain.status));
  ok("and that account is a patient", plain.json?.user?.role === "PATIENT", String(plain.json?.user?.role));

  const clin = await post("/auth/signup", {
    email: addr(), password: "test-password-123", name: "Example", role: "CLINICIAN",
  });
  ok("signing up as a clinician still works", clin.status === 201, String(clin.status));
  ok("and that account is a clinician", clin.json?.user?.role === "CLINICIAN", String(clin.json?.user?.role));

  const typoRole = await post("/auth/signup", {
    email: addr(), password: "test-password-123", rle: "CLINICIAN",
  });
  ok("a misspelled role is refused, not quietly made a patient", typoRole.status === 400, String(typoRole.status));

  const typoName = await post("/auth/signup", {
    email: addr(), password: "test-password-123", nmae: "Example",
  });
  ok("a misspelled name is refused", typoName.status === 400, String(typoName.status));

  const email = addr();
  await post("/auth/signup", { email, password: "test-password-123" });

  const good = await post("/auth/login", { email, password: "test-password-123" });
  ok("logging in still works", good.status === 200, String(good.status));

  const extra = await post("/auth/login", { email, password: "test-password-123", remember: true });
  ok("an unknown key on login is refused", extra.status === 400, String(extra.status));

  const refreshed = await post("/auth/refresh", { refreshToken: good.json.refreshToken });
  ok("refreshing still works", refreshed.status === 200, String(refreshed.status));

  const refreshExtra = await post("/auth/refresh", {
    refreshToken: refreshed.json.refreshToken, scope: "all",
  });
  ok("an unknown key on refresh is refused", refreshExtra.status === 400, String(refreshExtra.status));
}
console.log(`${pass} passed, ${fail} failed`);
console.log("");
process.exit(fail === 0 ? 0 : 1);
