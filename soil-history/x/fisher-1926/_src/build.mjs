// Builds ../index.html: the Fisher 1926 figure, drawn with the soilytix-illustration kit.
//   node soil-history/x/fisher-1926/_src/build.mjs [path/to/soilytix-illustration]
// Kit (anatomy iso core + Soilytix tokens, MIT) and page shell come from the skill; the first frame is rendered
// here so the page reads without script. Output is committed; nothing runs at serve time.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SKILL = process.argv[2] ?? process.env.SX_ILLUSTRATION ??
  join(process.env.HOME, ".claude/plugins/synced/4658691d-e0f1-455c-a26b-f85a6a328ede_4da65625-6809-45af-af59-fa5bad4d1353/soilytix-general~g5/skills/soilytix-illustration");
const load = (p) => import(pathToFileURL(join(SKILL, p)).href);
const { kitScript } = await load("scripts/inline-kit.mjs");
const { sxPage } = await load("kit/objects.mjs");
const k = await load("kit/iso-kit.mjs");
const src = (f) => readFileSync(join(HERE, f), "utf8");

// Known kit bug: iso-kit's pageHtml source holds a literal </script>; escape it before inlining.
const kit = kitScript().replace(/<\/script/gi, "<\\/script");
const figure = src("figure.js"), app = src("app.js");
const FIG = new Function(kit + "\n" + figure + "\nreturn FIG;")();
FIG.prefill(); FIG.harvest(1); // same seeds as the browser: this is its first frame

const steps = [
  ["sys", "Systematic ABBA", "The error bar is wrong", 'Unlike plots side by side, like plots far apart: such layouts <q>provide altogether false estimates of error</q>.'],
  ["crd", "Completely random", "Honest, but wide", '<q>No distinction can creep in between pairs of plots treated alike and pairs treated differently</q>.'],
  ["rcb", "Randomized blocks", "Honest and tighter", 'Hedgerows mark four blocks: between them, differences <q>completely eliminated</q>; within, <q>completely randomized</q>.'],
  ["lsq", "Latin square", "Tightest on this field", 'Pegs mark rows and columns, each balanced. Fisher found it <q>by far the most efficient</q>.'],
];
const p = FIG.permSvg();
const plate = k.plateHtml({
  fig: "Fig 1", title: "Simulated field", hint: "Tap the field to harvest", readout: FIG.readout(),
  body: k.figureSvg({ width: FIG.W, height: FIG.H, label: "Sixteen soil beds on a map sheet; darker soil is more fertile; denser crop is higher yield, lime-edged manured, gold-edged unmanured; the measure shows this harvest’s estimate and interval against the true effect", body: `<g id="field">${FIG.fieldSvg()}</g>` }),
}).replace('<div class="iso-plate">', '<div class="iso-plate" tabindex="0" role="button" aria-label="Harvest the field again">');

const body = `
<header class="hd">
  <p class="eyebrow">Fisher 1926 · The Arrangement of Field Experiments</p>
  <h1>Randomize, and the error bar tells the truth</h1>
  <p class="lede">Same field, four layouts. Darker soil is more fertile; the experimenter cannot see it.</p>
</header>
<div class="story">
  <div class="figcol">
    ${plate}
    <div class="keys">
      <span class="key"><i class="sw a"></i>A manured</span>
      <span class="key"><i class="sw b"></i>B unmanured</span>
      <span class="key"><i class="sw soil"></i>poorer → richer soil</span>
    </div>
    <div class="controls">
      <button id="prev" class="ghost phone" aria-label="Previous layout">←</button>
      <span id="stepno" class="mono phone">1 / 4</span>
      <button id="next" class="ghost phone" aria-label="Next layout">→</button>
      <button id="harvest">Harvest</button>
      <button id="harvest20" class="ghost">Harvest ×20</button>
      <button id="tour" class="ghost" hidden>Pause tour</button>
      <label>True effect <input id="effect" type="range" min="0" max="10" step="1" value="5"> <span id="effectv" class="mono">+5</span></label>
    </div>
    <div class="panel"><p class="ptitle">Each harvest: estimate ± 95% bar · gold line = true effect</p>
    <svg id="strip" viewBox="0 0 400 116" role="img" aria-label="Recent estimates with error bars">${FIG.stripSvg()}</svg></div>
  </div>
  <div class="side">
    <ol class="steps" aria-label="Plot layout">
      ${steps.map(([d, name, claim, cap], i) => `<li class="step${i === 0 ? " on" : ""}" data-d="${d}"><button${i === 0 ? ' aria-current="step"' : ""}><span class="n mono">${i + 1}</span><span class="t">${name}<em>${claim}</em></span></button><p class="cap">${cap}</p></li>`).join("")}
    </ol>
    <table aria-label="Real versus estimated error by layout, 100+ simulated harvests each">
      <thead><tr><th>Layout</th><th>Real error</th><th>Estimated</th><th>Bars catch truth</th></tr></thead>
      <tbody id="tbl">${FIG.tableHtml()}</tbody>
    </table>
    <div class="panel"><p class="ptitle">No-effect hypothesis · <span id="permtitle">${p.title}</span></p>
    <svg id="perm" viewBox="0 0 400 92" role="img" aria-label="Randomization distribution of the difference">${p.svg}</svg></div>
  </div>
</div>
<p id="sr" class="sr" role="status"></p>
<p class="foot"><strong>What's simplified:</strong> illustrative data, a simulated field and yields, not Rothamsted data. Two treatments (manured A, unmanured B) on 16 plots; a true Latin square has as many treatments as rows, so here it is the two-treatment version of its row-and-column balance. Each harvest re-draws the layout on the same field with fresh plot noise; crop density is drawn in proportion to plot yield. The randomization test in the lower panel is the form Fisher made explicit later, in <em>The Design of Experiments</em> (1935).
Source: R. A. Fisher (1926), <a href="https://doi.org/10.23637/ROTHAMSTED.8V61Q" target="_blank" rel="noopener">The Arrangement of Field Experiments</a>, <em>J. Ministry of Agriculture</em> 33.</p>`;

const css = `<style>
.iso-page{width:min(1000px,100% - 24px);margin:14px auto 16px;color:var(--anatomy-text)}
.mono{font-family:var(--anatomy-mono);font-variant-numeric:tabular-nums}
.hd .eyebrow{margin:0;font:500 11px var(--anatomy-mono);letter-spacing:.08em;text-transform:uppercase;color:#646A67}
.hd h1{margin:2px 0 2px;font:600 22px/1.25 Inter,system-ui,sans-serif;color:#29332E}
.hd .lede{margin:0 0 12px;font-size:13px;color:#646A67}
.story{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:20px;align-items:start}
.iso-plate{padding:38px 14px;cursor:pointer}
.iso-plate:focus-visible{outline:2px solid #29332E;outline-offset:2px}
.keys{display:flex;flex-wrap:wrap;gap:4px 16px;margin:8px 0 0;font-size:12px;color:#646A67}
.key{display:inline-flex;align-items:center;gap:6px}
.sw{display:inline-block;width:14px;height:10px;border-radius:2px}
.sw.a{background:#8EDE3D;box-shadow:inset 0 0 0 2px #5C9A26}.sw.b{background:#B7C79A;box-shadow:inset 0 0 0 2px #B48240}
.sw.soil{width:30px;background:linear-gradient(90deg,#EEE8DF,#9A7853);box-shadow:inset 0 0 0 1px #B8956A}
.controls{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-top:8px;font-size:12.5px;color:#646A67}
.controls label{display:flex;align-items:center;gap:6px}
button{font:500 12.5px Inter,system-ui,sans-serif;border:0;border-radius:6px;background:#29332E;color:#fff;padding:6px 12px;cursor:pointer}
button.ghost{background:#fff;color:#29332E;box-shadow:inset 0 0 0 1px #CED0CF}
button:hover{filter:brightness(1.15)}button.ghost:hover{background:#F5F6F6;filter:none}
button:focus-visible,input:focus-visible{outline:2px solid #29332E;outline-offset:2px}
input[type=range]{accent-color:#5C9A26;width:100px}
.phone{display:none}
.steps{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.step button{all:unset;box-sizing:border-box;display:flex;gap:10px;align-items:baseline;width:100%;cursor:pointer;padding:6px 10px 0}
.step button:focus-visible{outline:2px solid #29332E;outline-offset:1px}
.step{border-radius:2px;padding-bottom:6px}
.step.on{background:#fff;box-shadow:0 0 0 1px #8EDE3D}
.step .n{font-size:11px;color:#646A67}
.step .t{font:600 13.5px Inter,system-ui,sans-serif;color:#29332E}
.step .t em{font-style:normal;font-weight:400;color:#646A67;margin-left:6px}
.step .cap{display:none;margin:2px 10px 0 31px;font-size:12px;line-height:1.45;color:#646A67}
.step .cap q{color:#29332E}
.step.on .cap{display:block}
table{width:100%;border-collapse:collapse;margin-top:12px;font:11.5px var(--anatomy-mono);font-variant-numeric:tabular-nums}
th,td{text-align:right;padding:3px 4px;border-bottom:1px solid #E6E8E7}
th:first-child,td:first-child{text-align:left;font-family:Inter,system-ui,sans-serif}
th{font:500 11px Inter,system-ui,sans-serif;color:#646A67}
tr.on td{color:#29332E;font-weight:600;background:#fff}
tr:not(.on) td{color:#646A67}
.iso-figure{margin:0}
.panel{margin-top:12px}
.panel svg{display:block;width:100%;height:auto}
.ptitle{margin:0 0 4px;font-size:12px;color:#646A67}
.foot{margin:14px 0 0;padding-top:8px;border-top:1px solid #CED0CF;font-size:11.5px;line-height:1.5;color:#646A67}
.foot a{color:#29332E}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.iso-plate-corner[data-corner=hint],.iso-plate-corner[data-corner=title]{color:#646A67}
button{transition:transform .15s cubic-bezier(.25,1,.5,1),background-color .15s ease}
button:active{transform:scale(.96)}button.ghost:active{background:#E6E8E7}.step button:active{transform:none}
.step{position:relative}
.steps.touring .step.on::after{content:"";position:absolute;left:31px;right:10px;bottom:2px;height:2px;background:#29332E;transform-origin:left;transform:scaleX(var(--left,1))}
@media (prefers-reduced-motion:reduce){button:active{transform:none}}
@media (max-width:680px){.controls button{min-height:44px;min-width:44px}}
@media (max-width:680px){
  .story{display:flex;flex-direction:column;gap:0}
  .figcol,.side{display:contents}
  .iso-figure{order:1}.keys{order:2}.controls{order:3}.steps{order:4;margin-top:10px}.figcol .panel{order:5}table{order:6}.side .panel{order:7}
  .iso-plate{padding:34px 8px 60px}
  .phone{display:inline-block}
  .step:not(.on){display:none}
  .step button{cursor:default}
  .hd h1{font-size:19px}
}
</style>`;

// Dark mode, live with the OS scheme: sxPage pins data-theme="light", so a script right after <body> follows
// prefers-color-scheme instead. Neutral UI hexes in the page CSS become var(--ui-HEX,#HEX), and the SVG
// colours figure.js writes as attributes are re-mapped by attribute selectors. Material and data colours stay.
const DARK = { "29332E": "E6E8E7", "646A67": "A0A5A3", "6D7471": "A0A5A3", "8A908D": "7D8380", "A5A9A7": "6A706D", "B9BDBB": "5A605D", "CED0CF": "4A4F4D", "D9DCDA": "3D4240", "E6E8E7": "333836", "F5F6F6": "2A2D2C", "FFF": "212121", "EDFCDE": "26331C", "D23628": "F0605A" };
const DK = '.iso.sx[data-theme="dark"]';
const darkCss = `<style>
${DK}{color-scheme:dark;--anatomy-page:#181818;--anatomy-card:#212121;--anatomy-text:#A0A5A3;--anatomy-strong:#E6E8E7;--anatomy-muted:#7D8380;--anatomy-paper:#212121;--anatomy-face:#2B2B2B;--anatomy-top:#303030;--anatomy-shade-0:#1A1A1A;--anatomy-shade-1:#1F1F1F;--anatomy-shade-2:#242424;--anatomy-shade-3:#292929;--anatomy-lit-top:#3A3A3A;--anatomy-lit-shade:#2E2E2E;--anatomy-hi:#E6E8E7;--anatomy-mid:#5A605D;--anatomy-lo:#4F5452;--anatomy-faint:#363A38;--anatomy-lit:#E6E8E7;--anatomy-halo:#000;--anatomy-halo-opacity:.5;--anatomy-dot:#E6E8E7;--anatomy-mono:"IBM Plex Mono",ui-monospace,Menlo,monospace;--sx-lime:#8EDE3D;--sx-lime-side:#77C22E;--sx-lime-deep:#5C9A26;--sx-lime-wash:#26331C;--sx-gold:#D2AE78;--sx-gold-side:#B48240;--sx-gold-deep:#8F6430;--sx-gold-wash:#332B20;--sx-soil:#EEE8DF;--sx-soil-side:#DDD3C5;--sx-soil-row:#C7BAA6;--sx-straw:#E9D9A6;--sx-straw-side:#D6C285;--sx-straw-row:#B9A25E;--sx-lodged:#A3916F;--sx-warn:#E59D2A;--sx-risk:#F0605A;font-family:Inter,system-ui,sans-serif;${Object.entries(DARK).map(([k, v]) => `--ui-${k}:#${v}`).join(";")}}
${Object.entries(DARK).map(([k, v]) => `${DK} svg [fill="#${k}" i]{fill:#${v}}${DK} svg [stroke="#${k}" i]{stroke:#${v}}`).join("\n")}
</style>`;
const darkScript = `<script>(()=>{const q=matchMedia("(prefers-color-scheme: dark)"),s=()=>{document.body.dataset.theme=q.matches?"dark":"light"};s();q.addEventListener("change",s)})()</script>`;
const uiVars = (css) => css.replace(/([{;]\s*)([a-z][a-z-]*\s*:)([^;}]*)/g, (_, a, p, v) => a + p + v.replace(/#([0-9A-Fa-f]{6}|fff)\b/g, (h, x) => DARK[x.toUpperCase()] ? `var(--ui-${x.toUpperCase()},${h})` : h));
const darkMode = (html) => html
  .replace(/<style>((?:(?!<style>)[\s\S])*?)<\/style><\/head>/, (_, css) => `<style>${uiVars(css)}</style>${darkCss}</head>`)
  .replace('<body class="iso sx" data-theme="light">', (m) => m + darkScript)
  .replace("</head>", '<link rel="stylesheet" href="/soil-history/x/site.css"></head>'); // the site's look, last: ../site.css

const html = sxPage({ title: "Fisher 1926 · Randomize, and the error bar tells the truth", body, width: 1000, script: `/* Isometric kit from the soilytix-illustration skill, vendored from the anatomy skill (https://github.com/wheresryan22/anatomy).\n\n${readFileSync(join(SKILL, "kit/LICENSE-anatomy"), "utf8").trim()}\n*/\n` + kit + "\n" + figure + "\n" + app })
  .replace("</head>", `${css}</head>`)
  .replace("<head>", "<head><!-- Generated by _src/build.mjs from figure.js and app.js; edit those, not this file. Kit: soilytix-illustration (anatomy, MIT). -->");
writeFileSync(join(HERE, "..", "index.html"), darkMode(html));
console.log("wrote", html.length, "bytes");
