// Builds ../index.html: Fisher & Mackenzie 1923 in the Soilytix illustration style (unbranded: colours and type only).
//   node soil-history/x/fisher-mackenzie-1923/_src/build.mjs [path/to/soilytix-illustration]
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
const fieldSvg = FIG.fieldSvg(12); // first frame: desktop layout, step 1

const steps = [
  ["The trial", "12 × 3 × 3 rows"],
  ["Varieties", "Differ a lot"],
  ["Potash", "Barely moves yield"],
  ["Response", "Same for every variety"],
];
const plate = k.plateHtml({
  fig: "Fig 1", title: "Rothamsted 1922 · dunged series", hint: "Click a heap · ← → on the field", readout: FIG.readout(),
  body: k.figureSvg({ width: FIG.L.W, height: FIG.L.H, label: "The Rothamsted plot on a map sheet: 12 potato varieties side by side, 3 patches each, each patch three earthed-up drill rows (sulphate of potash, chloride of potash, basal). The height of the potato heap on each row is its yield per plant.", body: `<g id="field">${fieldSvg}</g><g id="measure">${FIG.measureSvg()}</g>` }),
}).replace('<div class="iso-plate">', `<div class="iso-plate" tabindex="0" role="slider" aria-label="Variety: left and right arrows pick one" aria-valuemin="1" aria-valuemax="${FIG.NV}" aria-valuenow="${FIG.S.sel + 1}" aria-valuetext="${FIG.readout()}">`);

const sw = (c, e) => `<i class="sw" style="background:${c};box-shadow:inset 0 0 0 1.5px ${e}"></i>`;
const body = `
<header class="hd">
  <p class="eyebrow">Rothamsted 1922 · Fisher &amp; Mackenzie 1923</p>
  <h1>Twelve potato varieties differed a lot; their response to potash did not</h1>
</header>
${plate}
<div class="keys" id="keys" data-step="0">
  <span class="k0">Each heap: one drill row. Height = lb per plant.</span>
  <span class="k1">${sw("#8EDE3D", "#5C9A26")}Sulphate of potash</span><span class="k1">${sw("#D2AE78", "#B48240")}Chloride of potash</span><span class="k1">${sw("#E6E8E7", "#8A908D")}Basal, no potash</span>
</div>
<div class="story">
  <div class="stepcol">
    <div class="controls phone">
      <button id="prev" class="ghost" aria-label="Previous step">←</button>
      <span id="stepno" class="mono">1 / 4</span>
      <button id="next" class="ghost" aria-label="Next step">→</button>
    </div>
    <ol class="steps" aria-label="Steps">
      ${steps.map(([name, claim], i) => `<li class="step${i === 0 ? " on" : ""}"><button${i === 0 ? ' aria-current="step"' : ""}><span class="n mono">${i + 1}</span><span class="t">${name}<em>${claim}</em></span></button><p class="cap">${FIG.caption(i)}</p></li>`).join("")}
    </ol>
    <button id="tour" class="ghost" hidden>Pause tour</button>
  </div>
  <div class="panel">
    <div class="phead"><p class="ptitle" id="charttitle">Mean per dressing, lb per plant</p>
      <span class="seg" role="group" aria-label="Model"><button class="ghost" data-model="sum" aria-pressed="true" title="variety + dressing">Sum</button><button class="ghost" data-model="product" aria-pressed="false" title="variety × dressing (log scale)">Product</button></span></div>
    <svg id="chart" viewBox="0 0 340 176" role="img" aria-label="One line per variety across the three dressings. Parallel lines mean no differential response.">${FIG.chartSvg()}</svg>
  </div>
  <div class="panel">
    <p class="ptitle">Where the variation goes</p>
    <table aria-label="Analysis of variance">
      <thead><tr><th>Source</th><th>df</th><th>share</th><th></th><th>per df</th></tr></thead>
      <tbody id="tbl">${FIG.tableHtml()}</tbody>
    </table>
  </div>
</div>
<p id="sr" class="sr" role="status"></p>
<p class="foot"><strong>Data (historical):</strong> Fisher's worked example of the dunged plots of Eden's 1922 Rothamsted trial, as printed in <em>Statistical Methods for Research Workers</em> (1925), Ex. 41, Table 46: 108 rows, lb per plant; the sums of squares above reproduce his Tables 48–49.
<strong>What's simplified:</strong> patch positions are schematic (the real patches were scattered); heap height is the row's yield per plant, the heap itself is a drawing; the 1923 paper also analysed an undunged series, not shown; “Product” is the sum model on log yields, a stand-in for the paper's product formula.
Paper: <a href="https://doi.org/10.1017/S0021859600003592" target="_blank" rel="noopener">doi:10.1017/S0021859600003592</a> · Data: <a href="https://www.yorku.ca/pclassic/Fisher/Methods/chap7.htm" target="_blank" rel="noopener">SMRW ch. VII</a> · Drawn with the <a href="https://github.com/wheresryan22/anatomy" target="_blank" rel="noopener">anatomy</a> iso kit (MIT)</p>`;

// Heap tones: four side shades and a lighter top per role; edges in the role's deep tone.
const heap = (name, top, s0, s1, s2, s3, edge) => `.${name} .iso-solid{--anatomy-top:${top};--anatomy-paper:${s3};--anatomy-shade-0:${s0};--anatomy-shade-1:${s1};--anatomy-shade-2:${s2};--anatomy-shade-3:${s3};--anatomy-lo:${edge}}`;
const css = `<style>
.iso-page{width:min(1000px,100% - 24px);margin:14px auto 16px;color:var(--anatomy-text)}
.mono{font-family:var(--anatomy-mono);font-variant-numeric:tabular-nums}
.hd .eyebrow{margin:0;font:500 11px var(--anatomy-mono);letter-spacing:.08em;text-transform:uppercase;color:#646A67}
.hd h1{margin:2px 0 10px;font:600 22px/1.25 Inter,system-ui,sans-serif;color:#29332E}
.iso-plate{padding:34px 12px 28px;outline:none}
.iso-plate:focus-visible{box-shadow:0 0 0 2px #29332E}
.iso-figure{margin:0}
.heap{cursor:pointer}
.heap .iso-solid>path{transition:fill .45s ease,stroke .45s ease}
@media (prefers-reduced-motion:reduce){.heap .iso-solid>path,td.bar span{transition:none}}
${heap("h-pot", "#F1E6C2", "#B9A25E", "#C8B271", "#D6C285", "#E9D9A6", "#9C8648")}
${heap("h-pale", "#FAFAF8", "#E3E5E4", "#E9EBEA", "#EFF0F0", "#F5F6F6", "#D4D7D5")}
${heap("h-sul", "#A9E86A", "#5C9A26", "#6AAE29", "#77C22E", "#8EDE3D", "#4C8020")}
${heap("h-chl", "#E3C89C", "#9E7034", "#B48240", "#C39A5C", "#D2AE78", "#8F6430")}
${heap("h-base", "#FFFFFF", "#C9CDCB", "#D6D9D8", "#E1E4E3", "#ECEEED", "#8A908D")}
.lbl{font:10.5px Inter,system-ui,sans-serif;fill:#6D7471;cursor:pointer}
.lbl.on{fill:#29332E;font-weight:650}
.plab{font:9.5px var(--anatomy-mono);fill:#6D7471;letter-spacing:.04em}
.keys{display:flex;flex-wrap:wrap;gap:4px 16px;margin:8px 0 0;font-size:12px;color:#646A67;min-height:1.3em}
.keys span{display:inline-flex;align-items:center;gap:6px}
.keys[data-step="0"] .k1,.keys[data-step="1"] .k1,.keys[data-step="2"] .k0,.keys[data-step="3"] .k0{display:none}
.sw{display:inline-block;width:14px;height:10px;border-radius:2px}
.story{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1.05fr);gap:22px;align-items:start;margin-top:12px}
button{font:500 12.5px Inter,system-ui,sans-serif;border:0;border-radius:6px;background:#29332E;color:#fff;padding:5px 11px;cursor:pointer}
button.ghost{background:#fff;color:#29332E;box-shadow:inset 0 0 0 1px #CED0CF}
button.ghost:hover{background:#F5F6F6}
button.ghost[aria-pressed="true"]{background:#29332E;color:#fff;box-shadow:none}
button:focus-visible{outline:2px solid #29332E;outline-offset:2px}
.controls{display:flex;align-items:center;gap:8px;font-size:12.5px;color:#646A67;margin-bottom:6px}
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
.step .cap b{color:#29332E;font-weight:600}
.step.on .cap{display:block}
.panel svg{display:block;width:100%;height:auto}
#tour{margin-top:8px}
.phead{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px}
.seg{display:flex;gap:4px}.seg button{padding:3px 9px;font-size:11.5px}
.ptitle{margin:0 0 4px;font-size:12px;color:#646A67}
.phead .ptitle{margin:0}
#chart .tick{font:10px Inter,system-ui,sans-serif;fill:#6D7471}
#chart .tick.strong{fill:#29332E;font-weight:600}
#chart .vline{fill:none;stroke:#CED0CF;stroke-width:1.2;cursor:pointer}
#chart .vline.on{stroke:#29332E;stroke-width:2.4}
table{width:100%;border-collapse:collapse;font:11.5px var(--anatomy-mono);font-variant-numeric:tabular-nums}
th,td{text-align:right;padding:3px 4px;border-bottom:1px solid #E6E8E7;white-space:nowrap}
th:first-child,td:first-child{text-align:left;font-family:Inter,system-ui,sans-serif}
th{font:500 11px Inter,system-ui,sans-serif;color:#646A67}
td.bar{width:28%}td.bar span{display:block;height:7px;background:#CED0CF;border-radius:2px;transition:width .25s cubic-bezier(.16,1,.3,1)}
tr.on td{color:#29332E;font-weight:600;background:#fff}
tr.on td.bar span{background:#29332E}
tr:not(.on) td{color:#646A67}
.foot{margin:14px 0 0;padding-top:8px;border-top:1px solid #CED0CF;font-size:11.5px;line-height:1.5;color:#646A67}
.foot a{color:#29332E}
@media (max-width:900px){.story{grid-template-columns:1fr 1fr}.stepcol{grid-column:1 / -1}}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.iso-plate-corner[data-corner=hint],.iso-plate-corner[data-corner=title]{color:#646A67}
button{transition:transform .15s cubic-bezier(.25,1,.5,1),background-color .15s ease}
button:active{transform:scale(.96)}button.ghost:active{background:#E6E8E7}.step button:active{transform:none}
.step{position:relative}
.steps.touring .step.on::after{content:"";position:absolute;left:31px;right:10px;bottom:2px;height:2px;background:#29332E;transform-origin:left;transform:scaleX(var(--left,1))}
@media (prefers-reduced-motion:reduce){button:active{transform:none}}
@media (max-width:680px){.controls button{min-height:44px;min-width:44px}}
@media (max-width:680px){
  .story{grid-template-columns:1fr;gap:14px}
  .phone{display:flex}
  .step:not(.on){display:none}
  .step button{cursor:default}
  .hd h1{font-size:19px}
  .iso-plate{padding:40px 6px 52px}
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

const html = sxPage({ title: "Fisher & Mackenzie 1923 · Twelve potatoes, three dressings", body, width: 1000, script: `/* Isometric kit from the soilytix-illustration skill, vendored from the anatomy skill (https://github.com/wheresryan22/anatomy).\n\n${readFileSync(join(SKILL, "kit/LICENSE-anatomy"), "utf8").trim()}\n*/\n` + kit + "\n" + figure + "\n" + app })
  .replace("</head>", `${css}</head>`)
  .replace("<head>", "<head><!-- Generated by _src/build.mjs from figure.js and app.js; edit those, not this file. Kit: soilytix-illustration (anatomy, MIT). -->");
writeFileSync(join(HERE, "..", "index.html"), darkMode(html));
console.log("wrote", html.length, "bytes");
