/*
  Turns assets/body-chart.svg into src/components/bodyCloudData.ts: the figure as
  a field of dots instead of a line.

    node scripts/build-cloud.cjs

  WHY THIS IS GENERATED AND NOT DRAWN AT RUNTIME. Sampling a few thousand
  points off a path needs getPointAtLength, which needs a DOM, which a phone
  does not have -- and even where it exists, doing it on mount costs a frame
  budget the figure cannot spare. So the cloud is computed here, once,
  against the same artwork BodyFigure.tsx renders, and baked into path data
  the component just draws.

  THE OUTPUT IS ONE <path> PER LAYER, NOT ONE <circle> PER DOT. Three
  thousand Circle nodes is three thousand views for react-native-svg to
  reconcile, which is a dropped-frame machine on native. Every dot in a
  layer is instead a zero-length subpath -- `M x y h.01` -- stroked with a
  round linecap, so the whole layer is a single node with a single colour
  and the renderer walks it as one shape.

  Points are emitted in the 200x360 space every site coordinate in
  injectionSites.ts already lives in, so the cloud and the marks line up by
  construction rather than by a transform the two have to agree on.
*/
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const svg = fs.readFileSync(path.join(ROOT, "assets/body-chart.svg"), "utf8");

/* The same normalisation BodyFigure.tsx applies, so the cloud lands where
   the line art used to. See scripts/build-figure.cjs. */
const S = 348 / 830.7;
const TY = 4 - 20 * S;
const TX = { front: 100 - 364 * S, back: 100 - 804 * S };

/* ---------------------------------------------------------------- parsing */

/** Absolute M/L/H/C/Q/Z only -- verified against this artwork. */
function flatten(d, steps = 24) {
  const toks = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
  const subpaths = [];
  let pts = null;
  let cmd = null;
  let i = 0;
  let cur = [0, 0];
  let start = [0, 0];
  const num = () => parseFloat(toks[i++]);
  const push = (p) => { if (pts) pts.push(p); cur = p; };

  const bez = (p0, ctrl, p1) => {
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const u = 1 - t;
      let x, y;
      if (ctrl.length === 2) {
        const [c1, c2] = ctrl;
        x = u*u*u*p0[0] + 3*u*u*t*c1[0] + 3*u*t*t*c2[0] + t*t*t*p1[0];
        y = u*u*u*p0[1] + 3*u*u*t*c1[1] + 3*u*t*t*c2[1] + t*t*t*p1[1];
      } else {
        const [c1] = ctrl;
        x = u*u*p0[0] + 2*u*t*c1[0] + t*t*p1[0];
        y = u*u*p0[1] + 2*u*t*c1[1] + t*t*p1[1];
      }
      push([x, y]);
    }
  };

  while (i < toks.length) {
    const tok = toks[i];
    if (/[A-Za-z]/.test(tok)) { cmd = tok; i++; }
    switch (cmd) {
      case "M": {
        pts = []; subpaths.push(pts);
        const p = [num(), num()];
        pts.push(p); cur = p; start = p;
        cmd = "L";
        break;
      }
      case "L": push([num(), num()]); break;
      case "H": push([num(), cur[1]]); break;
      case "C": {
        const c1 = [num(), num()], c2 = [num(), num()], p = [num(), num()];
        bez(cur, [c1, c2], p); cur = p; break;
      }
      case "Q": {
        const c1 = [num(), num()], p = [num(), num()];
        bez(cur, [c1], p); cur = p; break;
      }
      case "Z": push([start[0], start[1]]); cmd = null; i++; break;
      default: i++;
    }
  }
  return subpaths.filter((s) => s.length > 1);
}

function group(id) {
  const open = svg.indexOf(`<g id="${id}">`);
  const close = svg.indexOf("</g>", open);
  const chunk = svg.slice(open, close);
  return [...chunk.matchAll(/\bd="([^"]*)"/g)].map((m) => m[1]);
}

/* -------------------------------------------------------------- sampling */

const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Evenly spaced points along a polyline, by arc length. */
function walk(poly, spacing, out) {
  let carry = 0;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1], b = poly[i];
    const d = len(a, b);
    if (d === 0) continue;
    let t = carry;
    while (t < d) {
      out.push([a[0] + ((b[0] - a[0]) * t) / d, a[1] + ((b[1] - a[1]) * t) / d]);
      t += spacing;
    }
    carry = t - d;
  }
}

function inside(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/* Deterministic noise, so the cloud is identical on every build and a diff
   of this file means the ARTWORK changed, not that a random seed moved. */
let seed = 0x2f6e2b1;
const rnd = () => {
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
  return ((seed >>> 0) % 100000) / 100000;
};

function build(view) {
  const tx = TX[view];
  const ds = group(view);
  const map = ([x, y]) => [x * S + tx, y * S + TY];

  const outlines = flatten(ds[0]).map((sp) => sp.map(map));
  const details = ds.slice(1).flatMap((d) => flatten(d)).map((sp) => sp.map(map));
  const body = outlines.reduce((a, b) => (a.length > b.length ? a : b), []);

  /*
    THREE populations, each doing a different job.

    EDGE is the silhouette: sampled tight and jittered, so the body has a
    hard boundary made of grain rather than a dotted line.

    DETAIL is the interior anatomy -- pectoral line, kneecaps, navel,
    collarbone. Sampled tighter than the edge and jittered LESS, which is
    what makes it read as solid: grain that stays on its line looks drawn,
    grain that wanders looks like noise. These are the landmarks you locate
    a site against, so they are the one part of the figure that should not
    look uncertain.

    FILL is the body itself. This started as a sparse haze on the theory
    that an outline plus atmosphere reads as a form -- it does not, it reads
    as an empty shell with specks in it. The interior is now dense enough to
    be a surface you could point at.
  */
  const edge = [];
  outlines.forEach((sp) => walk(sp, 0.85, edge));

  const detail = [];
  details.forEach((sp) => walk(sp, 0.55, detail));

  const fill = [];
  const xs = body.map((p) => p[0]), ys = body.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const y0 = Math.min(...ys), y1 = Math.max(...ys);
  /*
    A JITTERED GRID, not a random scatter.

    Uniform random points are not uniformly spaced: they clump and they
    leave holes, which on a body reads as blotches rather than as grain.
    Walking a grid and pushing each point off its node by up to half a step
    gives even coverage with no visible lattice -- the standard trick, and
    the reason the fill now looks like a surface instead of a sprinkle.

    THE STEP IS SET BY PIXELS, NOT BY TASTE. At a 340px figure the scale is
    about 1.7, so a step of 1.25 viewBox units puts the dots ~2.1px apart
    and the 0.7-unit dot renders at ~1.2px. The previous numbers -- 1.05
    units apart, 0.42 wide -- drew a 0.71px dot, which is BELOW one device
    pixel: the browser antialiased each one down to a faint smudge and the
    whole interior disappeared. That, not the count, is why it looked
    empty. Any change here has to keep the dot above 1px at the figure size
    it is actually drawn at.
  */
  const STEP = 1.25;
  for (let y = y0; y <= y1; y += STEP) {
    for (let x = x0; x <= x1; x += STEP) {
      const jx = x + (rnd() - 0.5) * STEP * 0.9;
      const jy = y + (rnd() - 0.5) * STEP * 0.9;
      if (inside(body, jx, jy)) fill.push([jx, jy]);
    }
  }

  // Jitter the edge so it reads as grain rather than as a dotted line.
  const jit = (p, a) => [p[0] + (rnd() - 0.5) * a, p[1] + (rnd() - 0.5) * a];
  return {
    edge: edge.map((p) => jit(p, 0.9)),
    detail: detail.map((p) => jit(p, 0.35)),
    fill,
  };
}

/** Dots as zero-length subpaths. `h.01` plus a round cap draws a disc. */
const toD = (pts) =>
  pts.map(([x, y]) => `M${x.toFixed(1)} ${y.toFixed(1)}h.01`).join("");

/* Split into three interleaved layers so each can be faded independently:
   out of phase, that reads as the whole field shimmering, and it costs
   three animated values rather than three thousand. */
const split = (pts, n) => {
  const out = Array.from({ length: n }, () => []);
  pts.forEach((p, i) => out[i % n].push(p));
  return out;
};

const views = { front: build("front"), back: build("back") };
const LAYERS = 3;

let body = "";
let total = 0;
for (const v of ["front", "back"]) {
  for (const pop of ["EDGE", "DETAIL", "FILL"]) {
    const pts = views[v][pop.toLowerCase()];
    total += pts.length;
    body += `\nexport const ${v.toUpperCase()}_${pop} = [\n`
      + split(pts, LAYERS).map((l) => `  ${JSON.stringify(toD(l))},`).join("\n")
      + `\n] as const;\n`;
  }
}

const file = `/*
THE FIGURE AS A FIELD OF DOTS. Generated -- do not edit by hand.

  node scripts/build-cloud.cjs

Every dot is a zero-length subpath (\`M x y h.01\`) inside ONE path string, so
a layer of a thousand dots is a single node for react-native-svg rather than
a thousand Circles. Draw each with strokeLinecap="round"; strokeWidth IS the
dot diameter.

EDGE, DETAIL and FILL are three populations on purpose. EDGE is the
silhouette, sampled tight and jittered so the boundary is made of grain
rather than of a dotted line. DETAIL is the interior anatomy -- pectoral
line, kneecaps, navel -- sampled tighter and jittered LESS, which is what
makes it read as solid: grain that stays on its line looks drawn, grain that
wanders looks like noise. FILL is the body surface: a jittered grid, not a
random scatter, because random points clump and leave holes and that reads
as blotches rather than as grain.

Each is split into ${LAYERS} interleaved layers. Fading them out of phase makes
the whole field shimmer for the cost of ${LAYERS} animated values instead of one
per dot -- which is the only reason this can move at all.

Coordinates are already in the 200x360 space injectionSites.ts measures in,
so the cloud and the site marks line up by construction.

Deterministic: the noise is seeded, so rebuilding without changing the
artwork produces a byte-identical file.
*/
${body}`;

fs.writeFileSync(path.join(ROOT, "src/components/bodyCloudData.ts"), file);
console.log("wrote src/components/bodyCloudData.ts");
console.log("dots:", total, "across", LAYERS, "layers per population");
for (const v of ["front", "back"]) {
  const x = views[v];
  console.log(`  ${v}: edge ${x.edge.length}, detail ${x.detail.length}, fill ${x.fill.length}`);
}
