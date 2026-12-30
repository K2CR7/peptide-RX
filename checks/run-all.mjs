/*
  Run every check and print one table.

  Pure checks go through tsx from server/, which is where that dependency
  lives. HTTP checks need `npm run dev` in server/ first; without it they are
  reported as skipped rather than failed, because "the server is not running"
  and "the code is broken" are different answers and conflating them wastes an
  hour.

    node checks/run-all.mjs            # pure checks, plus HTTP if :4000 answers
    node checks/run-all.mjs --tz       # pure checks across six timezones too
*/
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const SERVER = path.join(ROOT, "server");

const PURE = [
  "week.check.ts", "dst.check.ts", "sched.check.ts", "dose.check.ts",
  "food.check.ts", "sites.check.ts", "figure.check.ts", "thread.check.ts",
  "guard.check.ts", "nutrients.check.ts",
];
const HTTP = [
  "e2e.mjs", "access.check.mjs", "fuel.check.mjs", "archive.check.mjs", "adult.check.mjs",
];
const ZONES = [
  "America/New_York", "Europe/London", "Australia/Sydney",
  "Asia/Kolkata", "UTC", "Pacific/Auckland",
];

const tally = (out) => {
  const m = /(\d+) passed, (\d+) failed/.exec(out);
  return m ? { passed: +m[1], failed: +m[2] } : null;
};

/*
  One command string rather than argv plus shell:true. Node deprecates the
  latter (DEP0190) because the arguments are concatenated rather than escaped;
  npx needs a shell on Windows, so the string is the honest form. Every path
  here is built by this file, never from input.
*/
function run(line, opts) {
  const r = spawnSync(line, { encoding: "utf8", shell: true, ...opts });
  return (r.stdout || "") + (r.stderr || "");
}

async function serverUp() {
  try {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 2000);
    const res = await fetch("http://localhost:4000/health", { signal: c.signal });
    clearTimeout(t);
    return res.ok;
  } catch { return false; }
}

let totalPass = 0, totalFail = 0, broken = 0;
const row = (name, note) => console.log("  " + name.padEnd(34) + note);

console.log("");
console.log("PURE");
for (const f of PURE) {
  const out = run(`npx tsx "${path.join("..", "checks", f)}"`, { cwd: SERVER });
  const t = tally(out);
  if (!t) { broken++; row(f, "DID NOT RUN"); console.log(out.trim().split("\n").slice(-3).map((l) => "      " + l).join("\n")); continue; }
  totalPass += t.passed; totalFail += t.failed;
  row(f, `${t.passed} passed, ${t.failed} failed` + (t.failed ? "   <-- FAILING" : ""));
}

if (process.argv.includes("--tz")) {
  console.log("");
  console.log("PURE, ACROSS TIMEZONES");
  for (const f of ["week.check.ts", "dst.check.ts", "food.check.ts"]) {
    for (const z of ZONES) {
      const out = run(`npx tsx "${path.join("..", "checks", f)}"`, { cwd: SERVER, env: { ...process.env, TZ: z } });
      const t = tally(out);
      if (!t) { broken++; row(`${f} @ ${z}`, "DID NOT RUN"); continue; }
      totalPass += t.passed; totalFail += t.failed;
      row(`${f} @ ${z}`, `${t.passed}/${t.passed + t.failed}` + (t.failed ? "   <-- FAILING" : ""));
    }
  }
}

console.log("");
if (await serverUp()) {
  console.log("OVER HTTP");
  for (const f of HTTP) {
    const out = run(`node "${path.join("checks", f)}"`, { cwd: ROOT });
    const t = tally(out);
    if (!t) { broken++; row(f, "DID NOT RUN"); continue; }
    totalPass += t.passed; totalFail += t.failed;
    row(f, `${t.passed} passed, ${t.failed} failed` + (t.failed ? "   <-- FAILING" : ""));
  }
  console.log("");
  console.log("  inject.check.mjs is not run here: it makes real model calls.");
  console.log("  Run it on its own when the assistant's prompt or guard changes.");
} else {
  console.log("OVER HTTP -- SKIPPED, nothing answering on :4000");
  console.log("  Start it with `npm run dev` in server/, then run this again.");
  console.log("  Skipped: " + HTTP.join(", "));
}

console.log("");
console.log("  " + "-".repeat(46));
console.log(`  ${totalPass} passed, ${totalFail} failed` + (broken ? `, ${broken} did not run` : ""));
console.log("");
process.exit(totalFail === 0 && broken === 0 ? 0 : 1);
