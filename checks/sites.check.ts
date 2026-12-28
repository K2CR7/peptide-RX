import { ROUTE_SITES, canonSite, getNextSite, rotationHistory, siteLabel } from "../app/src/lib/injectionSites";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra ? "  <- " + extra : "")); }
};

console.log("\n=== the site sets ===");
for (const [k, v] of Object.entries(ROUTE_SITES)) {
  console.log("  " + k.padEnd(12) + v.length + "  " + v.map((s) => s.id).join(" "));
}

console.log("\n=== no two sites share a place ===");
const seen = new Map<string, string>();
let collisions = 0;
for (const [k, v] of Object.entries(ROUTE_SITES)) {
  for (const s of v) {
    const at = s.view + ":" + s.x + "," + s.y;
    const prev = seen.get(at);
    if (prev && prev !== s.id) { collisions++; console.log("    " + prev + " and " + s.id + " both at " + at); }
    seen.set(at, s.id);
  }
}
ok("no two site ids occupy one spot", collisions === 0, collisions + " collisions");

console.log("\n=== near misses, under 4 units apart ===");
const all = [...new Map(Object.values(ROUTE_SITES).flat().map((s) => [s.id, s])).values()];
let near = 0;
for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
  const a = all[i], b = all[j];
  if (a.view !== b.view) continue;
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  if (d < 4) { near++; console.log("    " + a.id + " / " + b.id + "  " + d.toFixed(1) + " units"); }
}
ok("no two sites are within 4 units", near === 0, near + " near misses");

console.log("\n=== an IM dose cannot be pinned in a SubQ-only spot ===");
const im = new Set(ROUTE_SITES.IM.map((s) => s.id));
const subq = new Set(ROUTE_SITES.SubQ.map((s) => s.id));
ok("abdomen is SubQ only", ["abd-ul", "abd-ur", "abd-ll", "abd-lr"].every((id) => subq.has(id) && !im.has(id)));
ok("flanks are SubQ only", ["flank-l", "flank-r"].every((id) => subq.has(id) && !im.has(id)));
ok("glutes are IM only", ["glute-l", "glute-r"].every((id) => im.has(id) && !subq.has(id)));
ok("deltoids are IM only", ["delt-l", "delt-r"].every((id) => im.has(id) && !subq.has(id)));
ok("the outer thigh takes both, as real tissue does", ["thigh-l", "thigh-r"].every((id) => im.has(id) && subq.has(id)));

console.log("\n=== the retired ids ===");
ok("lat-l reads as thigh-l", canonSite("lat-l") === "thigh-l");
ok("lat-r reads as thigh-r", canonSite("lat-r") === "thigh-r");
ok("a live id is left alone", canonSite("abd-ul") === "abd-ul");
ok("an old lat-l log still has a human label", siteLabel("lat-l") === "Left Outer Thigh", siteLabel("lat-l"));
ok("no route still offers lat-l", !Object.values(ROUTE_SITES).flat().some((s) => s.id === "lat-l"));

console.log("\n=== shared tissue shares its rest ===");
/* An IM dose into the outer thigh must make that thigh look used to the
   SubQ rotation too -- the whole reason the two ids were merged. */
const logs = [{ site: "lat-l", takenAt: new Date().toISOString() }];
const hist = rotationHistory(logs, "SubQ");
ok("an old IM thigh log lands in the SubQ history", hist.includes("thigh-l"), JSON.stringify(hist));
ok("and so is not recommended next", getNextSite("SubQ", hist)?.id !== "thigh-l", String(getNextSite("SubQ", hist)?.id));

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail === 0 ? 0 : 1);
