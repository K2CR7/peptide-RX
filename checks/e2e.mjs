/*
  End to end over HTTP against the running dev server.

  Two throwaway accounts, a real invite, a real redemption, and then the
  checks that matter: that a provider sees exactly the categories they were
  given, nothing from a patient who never shared, and nothing at all after
  a revoke.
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
  const email = `e2e-${tag}-${stamp}@example.test`;
  const r = await call("/auth/signup", { method: "POST", body: { email, password: "test-password-123", ...(role ? { role } : null) } });
  if (r.status >= 300) throw new Error(`register ${tag} failed: ${r.status} ${r.text.slice(0, 200)}`);
  const token = r.json.accessToken ?? r.json.token ?? r.json.access_token;
  if (!token) throw new Error(`no token for ${tag}: ${JSON.stringify(r.json).slice(0, 200)}`);
  return { email, token, id: r.json.user?.id, user: r.json.user };
}

console.log("\n=== setting up ===");
const patient = await signUp("patient");
const doctor = await signUp("doctor", "CLINICIAN");
const stranger = await signUp("stranger");
console.log("  three accounts created");

// Give the patient something to look at.
const item = await call("/stack-items", {
  method: "POST", token: patient.token,
  body: { peptideName: "Retatrutide", dose: 1, unit: "mg", frequency: "Once weekly", route: "SubQ", scheduleDays: [1] },
});
ok("patient can create a stack item", item.status === 201 || item.status === 200, `status ${item.status} ${item.text.slice(0,120)}`);

console.log("\n=== invite ===");
const invite = await call("/share/grants", {
  method: "POST", token: patient.token,
  body: { label: "Dr Rivera", scopeStack: true, scopeLogs: true, scopeCheckins: false, scopePhotos: false },
});
ok("patient mints an invite", invite.status === 201, `status ${invite.status} ${invite.text.slice(0,160)}`);
const code = invite.json?.code;
ok("invite carries a readable code", typeof code === "string" && code.length === 8, String(code));

console.log("\n=== before acceptance ===");
const early = await call(`/stack-items?patient=${patient.id}`, { token: doctor.token });
ok("unredeemed invite grants nothing", early.status === 403, `status ${early.status}`);

console.log("\n=== redemption ===");
const wrong = await call("/share/accept", { method: "POST", token: doctor.token, body: { code: "AAAAAAAA" } });
ok("a bad code is refused", wrong.status === 404, `status ${wrong.status}`);

const self = await call("/share/accept", { method: "POST", token: patient.token, body: { code } });
ok("you cannot redeem your own invite", self.status === 400, `status ${self.status}`);

const accept = await call("/share/accept", { method: "POST", token: doctor.token, body: { code } });
ok("doctor redeems the code", accept.status === 200, `status ${accept.status} ${accept.text.slice(0,160)}`);

const reuse = await call("/share/accept", { method: "POST", token: stranger.token, body: { code } });
ok("the code is single use", reuse.status === 404, `status ${reuse.status}`);

console.log("\n=== what the doctor can see ===");
const seesStack = await call(`/stack-items?patient=${patient.id}`, { token: doctor.token });
ok("granted scope: stack is readable", seesStack.status === 200 && Array.isArray(seesStack.json), `status ${seesStack.status}`);
ok("and it is the patient's data", seesStack.json?.[0]?.peptideName === "Retatrutide", JSON.stringify(seesStack.json)?.slice(0,120));

const seesLogs = await call(`/injection-logs?patient=${patient.id}`, { token: doctor.token });
ok("granted scope: logs is readable", seesLogs.status === 200, `status ${seesLogs.status}`);

const seesCheckins = await call(`/checkins?patient=${patient.id}`, { token: doctor.token });
ok("ungranted scope: check-ins refused", seesCheckins.status === 403, `status ${seesCheckins.status}`);

const seesNutrition = await call(`/nutrition/logs?patient=${patient.id}`, { token: doctor.token });
ok("ungranted scope: nutrition refused", seesNutrition.status === 403, `status ${seesNutrition.status}`);

console.log("\n=== the stranger ===");
const nosy = await call(`/stack-items?patient=${patient.id}`, { token: stranger.token });
ok("an unrelated account sees nothing", nosy.status === 403, `status ${nosy.status}`);

console.log("\n=== writes stay with the owner ===");
const write = await call("/stack-items", {
  method: "POST", token: doctor.token,
  body: { peptideName: "SNEAKY", dose: 1, unit: "mg", frequency: "Once weekly", route: "SubQ", scheduleDays: [1] },
});
const patientStack = await call("/stack-items", { token: patient.token });
ok("a doctor's write cannot land in the patient's record",
   !JSON.stringify(patientStack.json ?? []).includes("SNEAKY"), "SNEAKY leaked into the patient stack");

console.log("\n=== the conversation ===");
const grantId = invite.json.id;
const msg1 = await call(`/share/grants/${grantId}/messages`, {
  method: "POST", token: doctor.token, body: { body: "How are you finding the weekly dose?" },
});
ok("doctor can post", msg1.status === 201, `status ${msg1.status} ${msg1.text.slice(0,140)}`);

const msg2 = await call(`/share/grants/${grantId}/messages`, {
  method: "POST", token: patient.token, body: { body: "Fine so far." },
});
ok("patient can reply", msg2.status === 201, `status ${msg2.status}`);

const thread = await call(`/share/grants/${grantId}/messages`, { token: patient.token });
ok("both messages are in the thread", thread.json?.messages?.length === 2, JSON.stringify(thread.json)?.slice(0,140));

const intruder = await call(`/share/grants/${grantId}/messages`, { token: stranger.token });
ok("a stranger cannot read the thread", intruder.status === 403, `status ${intruder.status}`);

/*
  WHAT A CONVERSATION LIST NEEDS, which is the last line and how much is
  waiting. Checked from BOTH ends, because the two routes answer the same
  question from opposite directions and unread is the half that is
  viewer-relative: the same thread owes the doctor one message and the
  patient none, at the same instant.
*/
console.log("");
console.log("=== the conversation, as a list row ===");
const docList = await call("/share/patients", { token: doctor.token });
const docRow = (docList.json ?? []).find((g) => g.id === grantId);
ok("a provider's list carries the last line", docRow?.lastMessage?.body === "Fine so far.",
   JSON.stringify(docRow?.lastMessage));
ok("and counts what the patient said as waiting for them", docRow?.unreadCount === 1,
   "unreadCount " + docRow?.unreadCount);

const patList = await call("/share/grants", { token: patient.token });
const patRow = (patList.json ?? []).find((g) => g.id === grantId);
ok("a patient's list carries the same last line", patRow?.lastMessage?.body === "Fine so far.",
   JSON.stringify(patRow?.lastMessage));
ok("their own message is never waiting for them", patRow?.unreadCount === 0,
   "unreadCount " + patRow?.unreadCount);

// Opening the thread is what clears it, and only for the side that opened.
await call("/share/grants/" + grantId + "/messages", { token: doctor.token });
const docAfter = await call("/share/patients", { token: doctor.token });
const clearedRow = (docAfter.json ?? []).find((g) => g.id === grantId);
ok("reading the thread clears the count", clearedRow?.unreadCount === 0,
   "unreadCount " + clearedRow?.unreadCount);

const strangerList = await call("/share/patients", { token: stranger.token });
ok("an unrelated account's list is empty, not everyone else's",
   Array.isArray(strangerList.json) && strangerList.json.length === 0,
   JSON.stringify(strangerList.json)?.slice(0, 120));

console.log("\n=== narrowing a scope ===");
await call(`/share/grants/${grantId}`, { method: "PATCH", token: patient.token, body: { scopeLogs: false } });
const afterNarrow = await call(`/injection-logs?patient=${patient.id}`, { token: doctor.token });
ok("withdrawing one scope takes effect at once", afterNarrow.status === 403, `status ${afterNarrow.status}`);
const stillStack = await call(`/stack-items?patient=${patient.id}`, { token: doctor.token });
ok("and leaves the others alone", stillStack.status === 200, `status ${stillStack.status}`);

console.log("\n=== revoke ===");
const rev = await call(`/share/grants/${grantId}`, { method: "DELETE", token: patient.token });
ok("patient revokes", rev.status === 204, `status ${rev.status}`);

const afterRevoke = await call(`/stack-items?patient=${patient.id}`, { token: doctor.token });
ok("revoked access reads nothing", afterRevoke.status === 403, `status ${afterRevoke.status}`);

const threadAfter = await call(`/share/grants/${grantId}/messages`, { token: patient.token });
ok("the conversation is still readable after revoke", threadAfter.status === 200, `status ${threadAfter.status}`);
ok("but it is closed to new messages", threadAfter.json?.canPost === false, `canPost ${threadAfter.json?.canPost}`);

const postAfter = await call(`/share/grants/${grantId}/messages`, {
  method: "POST", token: doctor.token, body: { body: "still there?" },
});
ok("and posting is refused", postAfter.status === 403, `status ${postAfter.status}`);

console.log(`\n=== roles ===`);
ok("a plain signup is a patient", patient.user?.role === "PATIENT", `role ${patient.user?.role}`);
ok("a provider signup is a clinician", doctor.user?.role === "CLINICIAN", `role ${doctor.user?.role}`);
ok("a patient still has to go through first-run", patient.user?.onboardedAt == null);
ok(
  "a clinician skips the patient survey and tour",
  doctor.user?.onboardedAt != null && doctor.user?.tourCompletedAt != null,
);

/* The role is a VIEW, not a power. A clinician account nobody has shared
   with must read exactly nothing -- if declaring yourself a provider at
   signup bought any access at all, the grant model would be decoration. */
/* Against a BRAND NEW clinician. The doctor above deliberately wrote a
   stack item earlier -- that is the assertion proving a provider write
   lands on their own record rather than on the patient --
   so that account legitimately owns one by now. */
const freshDoc = await signUp("outsider", "CLINICIAN");
const docOwn = await call("/stack-items", { token: freshDoc.token });
ok(
  "a brand new clinician record is empty, not privileged",
  docOwn.status === 200 && Array.isArray(docOwn.json) && docOwn.json.length === 0,
  `status ${docOwn.status}`,
);
const reach = await call(`/stack-items?patient=${patient.id}`, { token: freshDoc.token });
ok("the role alone grants no access to a patient", reach.status === 403, `status ${reach.status}`);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail === 0 ? 0 : 1);
