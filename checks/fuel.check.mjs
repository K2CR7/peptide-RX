/*
  The food log, end to end over HTTP.

  The thing actually under test is that NOTHING IS ZERO BY DEFAULT. A meal
  logged with no calories has to come back with null calories, a figure has
  to be clearable once entered, and a day window has to be expressible
  without the caller knowing how long a day is where the user lives.

  Also the ownership rule, which is the same one the whole access model
  rests on: another account's id matches nothing rather than being found
  and then refused.
*/
const API = "http://localhost:4000";
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra ? "  <- " + extra : "")); }
};

async function call(path, { method = "GET", token, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: "Bearer " + token } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  return { status: res.status, json, text };
}

const stamp = Date.now();
async function signUp(tag, role) {
  const email = `fuel-${tag}-${stamp}@example.test`;
  const r = await call("/auth/signup", {
    method: "POST",
    body: { email, password: "test-password-123", ...(role ? { role } : null) },
  });
  if (r.status >= 300) throw new Error(`register ${tag}: ${r.status} ${r.text.slice(0, 200)}`);
  return { email, token: r.json.accessToken, id: r.json.user?.id };
}

console.log("");
console.log("=== setting up ===");
const me = await signUp("owner");
const other = await signUp("other");
const doc = await signUp("doc", "CLINICIAN");
console.log("  three accounts");

console.log("");
console.log("=== a title is the only thing required ===");
const bare = await call("/nutrition/logs", {
  method: "POST", token: me.token, body: { meal: "Chicken and rice" },
});
ok("an entry with nothing but a title is accepted", bare.status === 201, `${bare.status} ${bare.text.slice(0,120)}`);
ok("its calories come back NULL, not 0", bare.json?.kcal === null, JSON.stringify(bare.json?.kcal));
ok("so does its protein", bare.json?.proteinG === null, JSON.stringify(bare.json?.proteinG));
ok("and its portion", bare.json?.portion === null, JSON.stringify(bare.json?.portion));
ok("it is stamped with a time", typeof bare.json?.loggedAt === "string", String(bare.json?.loggedAt));

const blank = await call("/nutrition/logs", { method: "POST", token: me.token, body: { meal: "   " } });
ok("a blank title is refused", blank.status === 400, String(blank.status));

console.log("");
console.log("=== everything else is optional and kept ===");
const full = await call("/nutrition/logs", {
  method: "POST", token: me.token,
  body: {
    meal: "Greek yogurt", kcal: 180, proteinG: 17, carbsG: 9, fatG: 8,
    portion: "PARTIAL", symptom: 2, notes: "half of it, felt queasy after",
  },
});
ok("a fully filled entry is accepted", full.status === 201, `${full.status} ${full.text.slice(0,140)}`);
ok("the numbers survive", full.json?.kcal === 180 && full.json?.proteinG === 17, JSON.stringify(full.json));
ok("the portion survives", full.json?.portion === "PARTIAL", String(full.json?.portion));
ok("the symptom scale survives", full.json?.symptom === 2, String(full.json?.symptom));

console.log("");
console.log("=== the scales are bounded ===");
const badSymptom = await call("/nutrition/logs", {
  method: "POST", token: me.token, body: { meal: "x", symptom: 4 },
});
ok("a symptom outside 0 to 3 is refused", badSymptom.status === 400, String(badSymptom.status));
const badPortion = await call("/nutrition/logs", {
  method: "POST", token: me.token, body: { meal: "x", portion: "DEMOLISHED" },
});
ok("an invented portion is refused", badPortion.status === 400, String(badPortion.status));
const negative = await call("/nutrition/logs", {
  method: "POST", token: me.token, body: { meal: "x", kcal: -5 },
});
ok("negative calories are refused", negative.status === 400, String(negative.status));

console.log("");
console.log("=== a figure can be taken back ===");
const edited = await call(`/nutrition/logs/${bare.json.id}`, {
  method: "PATCH", token: me.token, body: { kcal: 620 },
});
ok("a number can be added after the fact", edited.status === 200 && edited.json?.kcal === 620,
   `${edited.status} ${JSON.stringify(edited.json?.kcal)}`);
ok("and the title is untouched by it", edited.json?.meal === "Chicken and rice", String(edited.json?.meal));

const cleared = await call(`/nutrition/logs/${bare.json.id}`, {
  method: "PATCH", token: me.token, body: { kcal: null },
});
ok("and cleared back to unknown", cleared.status === 200 && cleared.json?.kcal === null,
   `${cleared.status} ${JSON.stringify(cleared.json?.kcal)}`);

const blankEdit = await call(`/nutrition/logs/${bare.json.id}`, {
  method: "PATCH", token: me.token, body: { meal: "" },
});
ok("but the title cannot be blanked", blankEdit.status === 400, String(blankEdit.status));

console.log("");
console.log("=== one day, without knowing how long a day is ===");
const old = await call("/nutrition/logs", {
  method: "POST", token: me.token,
  body: { meal: "Last week's dinner", loggedAt: new Date(Date.now() - 8 * 86400000).toISOString() },
});
ok("an entry can be backdated", old.status === 201, String(old.status));

const since = new Date(Date.now() - 86400000).toISOString();
const windowed = await call(`/nutrition/logs?from=${encodeURIComponent(since)}`, { token: me.token });
const titles = (windowed.json ?? []).map((l) => l.meal);
ok("a from-window excludes what is older", !titles.includes("Last week's dinner"), titles.join(" | "));
ok("and includes what is not", titles.includes("Greek yogurt"), titles.join(" | "));

const all = await call("/nutrition/logs", { token: me.token });
ok("no window returns everything", (all.json ?? []).some((l) => l.meal === "Last week's dinner"),
   String((all.json ?? []).length));
ok("newest first", new Date(all.json[0].loggedAt) >= new Date(all.json[all.json.length - 1].loggedAt));

const badRange = await call("/nutrition/logs?from=not-a-date", { token: me.token });
ok("a malformed window is refused", badRange.status === 400, String(badRange.status));

console.log("");
console.log("=== it is nobody else's log ===");
const peek = await call("/nutrition/logs", { token: other.token });
ok("another account sees its own, empty, log",
   Array.isArray(peek.json) && peek.json.length === 0, JSON.stringify(peek.json)?.slice(0, 120));

const steal = await call(`/nutrition/logs/${full.json.id}`, {
  method: "PATCH", token: other.token, body: { meal: "mine now" },
});
ok("another account cannot edit my entry", steal.status === 404, String(steal.status));

const wipe = await call(`/nutrition/logs/${full.json.id}`, { method: "DELETE", token: other.token });
ok("nor delete it", wipe.status === 404, String(wipe.status));

const mineStill = await call("/nutrition/logs", { token: me.token });
ok("and it is still there, unchanged",
   (mineStill.json ?? []).some((l) => l.id === full.json.id && l.meal === "Greek yogurt"));

console.log("");
console.log("=== a provider sees it only when it is shared ===");
const invite = await call("/share/grants", {
  method: "POST", token: me.token,
  body: { label: "Dr Fuel", scopeStack: true, scopeNutrition: false },
});
await call("/share/accept", { method: "POST", token: doc.token, body: { code: invite.json.code } });

const refused = await call(`/nutrition/logs?patient=${me.id}`, { token: doc.token });
ok("ungranted, the food log is refused", refused.status === 403, String(refused.status));

await call(`/share/grants/${invite.json.id}`, {
  method: "PATCH", token: me.token, body: { scopeNutrition: true },
});
const granted = await call(`/nutrition/logs?patient=${me.id}`, { token: doc.token });
ok("granted, it is readable", granted.status === 200 && Array.isArray(granted.json), String(granted.status));
ok("and it is the patient's entries",
   (granted.json ?? []).some((l) => l.meal === "Greek yogurt"), JSON.stringify(granted.json)?.slice(0, 140));

const providerWrite = await call("/nutrition/logs", {
  method: "POST", token: doc.token, body: { meal: "PROVIDER WROTE THIS" },
});
const patientLog = await call("/nutrition/logs", { token: me.token });
ok("a provider's write lands on their own record, never the patient's",
   !JSON.stringify(patientLog.json ?? []).includes("PROVIDER WROTE THIS"),
   `provider post was ${providerWrite.status}`);

console.log("");
console.log("=== delete means delete ===");
const gone = await call(`/nutrition/logs/${full.json.id}`, { method: "DELETE", token: me.token });
ok("the owner can delete", gone.status === 204, String(gone.status));
const after = await call("/nutrition/logs", { token: me.token });
ok("and it is gone", !(after.json ?? []).some((l) => l.id === full.json.id));
const again = await call(`/nutrition/logs/${full.json.id}`, { method: "DELETE", token: me.token });
ok("deleting it twice is a 404, not a 500", again.status === 404, String(again.status));

console.log("");
console.log("=== the dead feature is actually dead ===");
const plans = await call("/nutrition/plans", { token: me.token });
ok("the meal-plan route is gone", plans.status === 404, String(plans.status));

console.log("");
console.log(`${pass} passed, ${fail} failed`);
console.log("");
process.exit(fail === 0 ? 0 : 1);
