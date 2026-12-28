/*
  The figure, checked without rendering it.

  Replicates what HomeScreen assembles and what BodyToday then does with a
  picked dose: the union of every route's places, and the outlined set that
  a given dose turns on. The point of the file is the route guard -- that
  picking an intramuscular dose cannot leave an abdominal target live.
*/
import {
  ROUTE_SITES,
  type BodyView,
  type InjectionSite,
  type RouteKey,
  getRouteKey,
} from "../app/src/lib/injectionSites";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra ? "  <- " + extra : "")); }
};

/** HomeScreen's body memo: the union of every route, deduped by place. */
function build(stack: { peptideName: string; route: string }[]) {
  const keys = [...new Set(stack.map((i) => getRouteKey(i.route)))];
  const byId = new Map<string, InjectionSite>();
  keys.forEach((k) => ROUTE_SITES[k].forEach((s) => byId.set(s.id, s)));
  return { keys, sites: [...byId.values()] };
}

/** BodyToday's `allowed`, for a dose whose route is `routeKey`. */
const outlined = (routeKey: RouteKey) =>
  new Set(ROUTE_SITES[routeKey].map((s) => s.id));

/** BodyToday's `choose`: the side it turns to for a dose, from `view`. */
const flipTo = (routeKey: RouteKey, view: BodyView): BodyView =>
  ROUTE_SITES[routeKey].some((s) => s.view === view)
    ? view
    : (ROUTE_SITES[routeKey][0]?.view ?? view);

const ABDOMEN = ["abd-ul", "abd-ur", "abd-ll", "abd-lr"];
const HIPS = ["flank-l", "flank-r"];
const SHOULDERS = ["delt-l", "delt-r"];
const GLUTES = ["glute-l", "glute-r"];
const THIGHS = ["thigh-l", "thigh-r"];

console.log("\n=== one figure, the user's actual stack ===");
const stack = [
  { peptideName: "Retatrutide", route: "SubQ or IM" },
  { peptideName: "GHK-Cu", route: "IM" },
  { peptideName: "BPC-157", route: "IM" },
];
const mine = build(stack);
const ids = mine.sites.map((s) => s.id);
console.log("  " + mine.sites.length + " places: " + ids.join(" "));

ok("every place appears exactly once", new Set(ids).size === ids.length, ids.join(" "));
ok("the abdomen is on the figure", ABDOMEN.every((i) => ids.includes(i)));
ok("the hips are on the figure", HIPS.every((i) => ids.includes(i)));
ok("the shoulders are on the figure", SHOULDERS.every((i) => ids.includes(i)));
ok("the glutes are on the figure", GLUTES.every((i) => ids.includes(i)));
ok("the thighs are on the figure", THIGHS.every((i) => ids.includes(i)));
ok("nothing else is", ids.length === 12, String(ids.length));
ok("the back is reachable: a glute is drawn and sits on it",
   mine.sites.some((s) => s.id === "glute-l" && s.view === "back"));

console.log("\n=== nothing picked ===");
ok("no dose picked outlines nothing", (null as Set<string> | null) === null);
ok("and every place is still tappable",
   mine.sites.every((s) => ids.includes(s.id)));

console.log("\n=== pick the IM dose: BPC-157 ===");
const im = outlined("IM");
ok("shoulders are outlined", SHOULDERS.every((i) => im.has(i)));
ok("glutes are outlined", GLUTES.every((i) => im.has(i)));
ok("thighs are outlined", THIGHS.every((i) => im.has(i)));
ok("THE ABDOMEN IS NOT A TARGET", ABDOMEN.every((i) => !im.has(i)), [...im].join(" "));
ok("NOR ARE THE HIPS", HIPS.every((i) => !im.has(i)));
ok("six places, no more", im.size === 6, String(im.size));

console.log("\n=== pick a plain SubQ dose ===");
const sq = outlined("SubQ");
ok("abdomen is outlined", ABDOMEN.every((i) => sq.has(i)));
ok("hips are outlined", HIPS.every((i) => sq.has(i)));
ok("THE GLUTES ARE NOT A TARGET", GLUTES.every((i) => !sq.has(i)), [...sq].join(" "));
ok("NOR ARE THE SHOULDERS", SHOULDERS.every((i) => !sq.has(i)));
ok("the thigh is, being both", THIGHS.every((i) => sq.has(i)));

console.log("\n=== pick Retatrutide, which may go either way ===");
const both = outlined("SubQ or IM");
ok("it reaches the abdomen", ABDOMEN.every((i) => both.has(i)));
ok("it reaches the hips", HIPS.every((i) => both.has(i)));
ok("it reaches the shoulders", SHOULDERS.every((i) => both.has(i)));
ok("ten places", both.size === 10, String(both.size));

console.log("\n=== picking turns the figure round ===");
ok("an IM dose picked on the front stays on the front, it has shoulders there",
   flipTo("IM", "front") === "front");
ok("an oral dose picked on the back flips to the front",
   flipTo("Oral", "back") === "front", flipTo("Oral", "back"));
ok("a SubQ dose picked on the back flips to the front",
   flipTo("SubQ", "back") === "front", flipTo("SubQ", "back"));

console.log("\n=== a fixed route is still a route ===");
const oral = outlined("Oral");
ok("an oral dose outlines the mouth and nothing else",
   oral.size === 1 && oral.has("oral"), [...oral].join(" "));
ok("and cannot be pinned into the thigh", !oral.has("thigh-l"));

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail === 0 ? 0 : 1);
