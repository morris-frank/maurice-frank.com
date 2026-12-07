// Builds soil-history/x/neyman-1923/index.html from template.html.
//   node tools/soil-history/neyman-1923/build.mjs
// Geometry is drawn once here with the vendored anatomy iso kit (kit/, MIT, see kit/LICENSE-anatomy);
// the page only toggles which crop each bed shows.
import * as k from "./kit/iso-kit.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "../../../soil-history/x/neyman-1923/index.html");

// ---- simulated potential yields (same seeded field as before) ----
const M = 12, COLS = 6;
let seed = 1923;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const gauss = () => { let u = 0; while (!u) u = rnd(); const v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const plots = [];
for (let i = 0; i < M; i++) {
  const col = i % COLS, row = Math.floor(i / COLS);
  const fert = 5.2 + 0.9 * (col / (COLS - 1) - 0.5) + 0.35 * row + 0.45 * gauss();
  const A = fert + 0.25 * gauss();
  const B = fert + 0.6 + 0.55 * gauss();
  plots.push({ k: i, col, row, A, B });
}

// ---- the field: a map sheet, 12 soil plots, two crop beds per plot ----
const PITCH = 13, PY = 15, PLOT = 10, HS = 1.35, SOIL = 1.2; // HS: world height per yield unit
const sheetPlan = { x: -6, y: -5, w: COLS * PITCH + 7, d: PY + PLOT + 8.5, r: 2 };
const maxH = Math.max(...plots.flatMap((p) => [p.A, p.B])) * HS + SOIL;
const W = 520, P = k.fitProjection(k.boxCorners(sheetPlan, -2, maxH), W, 400, { pad: 6, azimuth: 70 });
// crop the viewBox to the drawing's height
const ys = k.boxCorners(sheetPlan, -6, maxH).map((c) => k.iso(c, P)[1]);
P.origin[1] -= Math.min(...ys) - 4; const H = Math.ceil(Math.max(...ys) - Math.min(...ys) + 8);

const bedPlan = (p, v) => ({ x: p.col * PITCH + 0.8, y: p.row * PY + (v === "A" ? 0.8 : 5.4), w: PLOT - 1.6, d: 3.8, r: 0.7 });
const f1 = (n) => n.toFixed(1);
const out = [];

// sheet: halo, slab, pencil grid, registration crosses
out.push(`<path class="iso-halo" d="${k.haloOf(sheetPlan, -4.5, 1.6, P)}"/>`);
out.push(`<g class="sheet">${k.solidSvg(k.slabOf(sheetPlan, -1.6, 1.6, P, 8), { tone: "lo", crease: "none" })}</g>`);
const grid = [];
for (let x = sheetPlan.x + 6.5; x < sheetPlan.x + sheetPlan.w - 1; x += PITCH) grid.push(k.lineOnTop([x, sheetPlan.y + 1], [x, sheetPlan.y + sheetPlan.d - 1], 0.02, P));
for (const y of [sheetPlan.y + 2.4, PY - 2.5, sheetPlan.y + sheetPlan.d - 2.4]) grid.push(k.lineOnTop([sheetPlan.x + 1, y], [sheetPlan.x + sheetPlan.w - 1, y], 0.02, P));
out.push(k.lineSvg(grid.join(""), { tone: "faint" }));
const ticks = [];
for (const [x, y] of k.corners(sheetPlan, 2.2)) ticks.push(k.lineOnTop([x - 1.3, y], [x + 1.3, y], 0.03, P), k.lineOnTop([x, y - 1.3], [x, y + 1.3], 0.03, P));
out.push(k.lineSvg(ticks.join(""), { tone: "mid" }));

const stext = (xyz, text, cls, dy = 0) => { const [x, y] = k.iso(xyz, P); return `<text class="${cls}" x="${f1(x)}" y="${f1(y + dy)}" text-anchor="middle">${text}</text>`; };

// soil slabs (all below every crop, so they go first)
for (const p of [...plots].sort((a, b) => k.depthOf([a.col * PITCH, a.row * PY, 0], P) - k.depthOf([b.col * PITCH, b.row * PY, 0], P))) {
  const plan = { x: p.col * PITCH, y: p.row * PY, w: PLOT, d: PLOT, r: 0.8 };
  out.push(`<g class="soil">${k.solidSvg(k.slabOf(plan, 0, SOIL, P, 6), { tone: "lo", crease: "none" })}` +
    k.lineSvg(k.lineOnTop([plan.x + 0.6, plan.y + 5], [plan.x + PLOT - 0.6, plan.y + 5], SOIL + 0.02, P), { tone: "lo" }) + `</g>`);
}

// direct labels: A and B at the left end of the front row (screen text, upright)
for (const v of ["A", "B"]) out.push(stext([-3.2, PY + (v === "A" ? 2.7 : 7.3), 0], v, `lab v${v.toLowerCase()}`, 4));

// a crop stand: three drill rows of plants, each a stem and an ear, whose top is the potential yield
const jit = (() => { let s2 = 7; return () => (s2 = (s2 * 9301 + 49297) % 233280) / 233280 - 0.5; })();
const kpx = k.cameraOf(P).k;
const plants = (plan, h) => {
  const pts = [];
  for (const fy of [0.18, 0.5, 0.82]) for (let i = 0; i < 6; i++) pts.push([plan.x + 0.75 + i * (plan.w - 1.5) / 5 + jit() * 0.3, plan.y + fy * plan.d + jit() * 0.25, h]);
  pts.sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
  let stems = "", leaves = "", ears = "";
  for (const [x, y, hh] of pts) {
    const top = SOIL + hh;
    stems += k.segment([x, y, SOIL], [x, y, top - 1.1], P);
    const [lx, ly] = k.iso([x, y, SOIL + hh * 0.45], P), side = jit() > 0 ? 1 : -1, lw = 0.9 * kpx;
    leaves += `M${f1(lx)} ${f1(ly)}q${f1(side * lw * 0.6)} ${f1(-lw * 0.9)} ${f1(side * lw * 1.3)} ${f1(-lw * 0.5)}`;
    const [ex, ey] = k.iso([x, y, top - 0.85], P), rx = 0.3 * kpx, ry = 0.95 * kpx;
    ears += `<ellipse class="ear-s" cx="${f1(ex + rx * 0.3)}" cy="${f1(ey + 0.3)}" rx="${f1(rx)}" ry="${f1(ry)}"/><ellipse class="ear" cx="${f1(ex - rx * 0.1)}" cy="${f1(ey - 0.2)}" rx="${f1(rx * 0.8)}" ry="${f1(ry * 0.92)}"/>`;
  }
  return `<path class="stem" d="${stems}${leaves}"/>` + ears;
};

// beds, painted back to front; each shows its crop, a ghost of it (veil lifted) or a tarp over it (veil down)
const beds = plots.flatMap((p) => ["A", "B"].map((v) => ({ p, v, plan: bedPlan(p, v), h: p[v] * HS })));
beds.sort((a, b) => k.depthOf([a.plan.x + a.plan.w / 2, a.plan.y + a.plan.d / 2, 0], P) - k.depthOf([b.plan.x + b.plan.w / 2, b.plan.y + b.plan.d / 2, 0], P));
for (const b of beds) {
  const envelope = k.solidSvg(k.slabOf(b.plan, SOIL, b.h, P, 4), { tone: "hi", crease: "faint", flat: true });
  const tarp = { x: b.plan.x - 0.25, y: b.plan.y - 0.25, w: b.plan.w + 0.5, d: b.plan.d + 0.5, r: 0.5 };
  // tie-down pegs at the tarp's corners: a short post with a dot head
  const pegAt = k.corners(tarp, 0.35);
  const pegs = k.lineSvg(pegAt.map(([x, y]) => k.rise([x, y], SOIL + 1.1, SOIL + 1.8, P)).join(""), { tone: "mid" }) +
    k.dotsSvg(pegAt.map(([x, y]) => k.iso([x, y, SOIL + 1.8], P)), { size: 0.9, tone: "hi" });
  const cover = k.solidSvg(k.slabOf(tarp, SOIL, 1.1, P, 4), { tone: "lo", crease: "none" }) + pegs +
    stext([b.plan.x + b.plan.w / 2, b.plan.y + b.plan.d / 2, SOIL + 1.1], "?", "q", 3.5);
  out.push(`<g class="bed v${b.v.toLowerCase()}" data-k="${b.p.k}" data-v="${b.v}" data-s="grown"><g class="grown">${plants(b.plan, b.h)}</g><g class="ghost">${envelope}</g><g class="cover">${cover}</g></g>`);
}

const svg = k.figureSvg({ width: W, height: H, label: "Twelve field plots on a map sheet. Each plot has a bed for variety A (blue) and a bed for variety B (gold); a bed's crop height is the plot's potential yield under that variety. An unplanted bed shows as a dashed ghost when the veil is lifted, or under a tarp when it is down.", body: out }).replace("<svg", '<svg id="field"');
const PLOTS = JSON.stringify(plots.map(({ k: i, col, row, A, B }) => ({ k: i, col, row, A: +A.toFixed(4), B: +B.toFixed(4) })));
const tpl = readFileSync(join(HERE, "template.html"), "utf8");
const html = tpl
  .replace("/*@ISO_CSS@*/", () => readFileSync(join(HERE, "kit/iso.css"), "utf8"))
  .replace("<!--@FIELD@-->", () => svg)
  .replace("/*@PLOTS@*/", () => PLOTS);
writeFileSync(OUT, html);
console.log(`wrote ${OUT} (${html.length} bytes, ${beds.length} beds)`);
