/*
  Removing an item, and getting it back.

  Removing archives rather than deletes so the injection history survives.
  That was already true. What was not true is that the owner could ever see
  the item again: the server accepted ?includeArchived=true and
  archived:false the whole time, and no screen called either.
*/
const API = "http://localhost:4000";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? (pass++, console.log("  PASS  " + n)) : (fail++, console.log("  FAIL  " + n + (x ? "  <- " + x : ""))); };
const call = async (p, o = {}) => {
  const r = await fetch(API + p, { method: o.method || "GET", headers: { "content-type": "application/json", ...(o.token ? { authorization: "Bearer " + o.token } : {}) }, ...(o.body ? { body: JSON.stringify(o.body) } : {}) });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch {}
  return { status: r.status, json: j, text: t };
};

const s = await call("/auth/signup", { method: "POST", body: { email: `arch-${Date.now()}@example.test`, password: "test-password-123" } });
const tok = s.json.accessToken;

const made = await call("/stack-items", { method: "POST", token: tok, body: {
  peptideName: "Tirzepatide", dose: 5, unit: "mg", frequency: "Once weekly",
  dosesPerDay: 1, scheduleDays: [4], route: "SubQ", cycleOnDays: null, cycleOffDays: null,
}});
const id = made.json.id;
const other = await call("/stack-items", { method: "POST", token: tok, body: {
  peptideName: "Tirzepatide", dose: 10, unit: "mg", frequency: "Once weekly",
  dosesPerDay: 1, scheduleDays: [4], route: "SubQ", cycleOnDays: null, cycleOffDays: null,
}});

const logged = await call("/injection-logs", { method: "POST", token: tok, body: {
  stackItemId: id, site: "ABDOMEN_LEFT_UPPER", dose: 5, unit: "mg",
}});

console.log("");
console.log("=== removing ===");
const arch = await call(`/stack-items/${id}`, { method: "PATCH", token: tok, body: { archived: true } });
ok("removing stamps archivedAt", arch.status === 200 && typeof arch.json.archivedAt === "string", arch.status + " " + arch.text.slice(0, 90));

const plain = await call("/stack-items", { token: tok });
ok("it leaves the stack", !plain.json.some((i) => i.id === id), plain.json.length + " items");
ok("and the other strength stays", plain.json.some((i) => i.id === other.json.id));

console.log("");
console.log("=== the history behind it survives ===");
const logs = await call("/injection-logs", { token: tok });
ok("the dose logged against it is still there",
   logs.json.some((l) => l.id === logged.json.id), logs.json.length + " logs");

console.log("");
console.log("=== and it can be found and brought back ===");
const withArch = await call("/stack-items?includeArchived=true", { token: tok });
ok("includeArchived lists it", withArch.json.some((i) => i.id === id), withArch.json.length + " items");
ok("and it is the one marked archived",
   withArch.json.find((i) => i.id === id)?.archivedAt !== null);
ok("while the live one is not",
   withArch.json.find((i) => i.id === other.json.id)?.archivedAt === null);

const back = await call(`/stack-items/${id}`, { method: "PATCH", token: tok, body: { archived: false } });
ok("putting it back clears archivedAt", back.status === 200 && back.json.archivedAt === null, back.status + " " + String(back.json?.archivedAt));

const after = await call("/stack-items", { token: tok });
ok("it is in the stack again", after.json.some((i) => i.id === id));
ok("with its dose intact", after.json.find((i) => i.id === id)?.dose === 5);
ok("and nothing was duplicated", after.json.length === 2, String(after.json.length));

console.log("");
console.log("=== somebody else's item is nobody's to restore ===");
const s2 = await call("/auth/signup", { method: "POST", body: { email: `arch2-${Date.now()}@example.test`, password: "test-password-123" } });
const theirs = await call(`/stack-items/${id}`, { method: "PATCH", token: s2.json.accessToken, body: { archived: true } });
ok("another account cannot archive it", theirs.status === 404, String(theirs.status));

console.log("");
console.log(`${pass} passed, ${fail} failed`);
console.log("");
process.exit(fail === 0 ? 0 : 1);
