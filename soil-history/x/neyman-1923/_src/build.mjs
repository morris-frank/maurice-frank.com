// Builds ../index.html: Neyman 1923, potential outcomes on a simulated field.
//   node soil-history/x/neyman-1923/_src/build.mjs [path/to/soilytix-illustration]
// Kit (anatomy iso core + tokens, MIT) and page shell come from the illustration skill; the first frame is
// rendered here so the page reads without script. Output is committed; nothing runs at serve time.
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
const sd = (v) => v.toFixed(2);

const steps = [
  ["Two yields per plot", "Both exist before planting", "Each plot has a potential yield under A and one under B. Shown both, the true average difference is plain."],
  ["A trial sees one", "Half the yields stay hidden", "Six plots are drawn for A, the rest get B. The other crop on each plot is never grown: it sits under the tarp."],
  ["Draw again", "Estimates scatter around the truth", "Every assignment gives another estimate. Averaged over all possible draws, mean B − mean A equals the true difference."],
  ["Lift the veil", "The spread needs what no plot shows", `Over all 924 draws the estimate spreads ${sd(FIG.exactSD)}; the usual formula expects ${sd(FIG.usualSD)}. The exact value needs how A and B co-vary on a plot, and no plot shows both.`],
];
const plate = k.plateHtml({
  fig: "Fig 1", title: "Simulated field", hint: "Tap to draw", readout: FIG.readout(),
  body: k.figureSvg({ width: FIG.W, height: FIG.H, label: "Twelve soil plots on a map sheet; darker soil is more fertile. Each plot has a lime bed for variety A and a gold bed for variety B; denser crop is a higher potential yield. A bed the trial did not plant shows as a dashed outline when the veil is lifted, or under a tarp when it is down. The measure shows this draw's estimate of mean B minus mean A against the true difference.", body: FIG.fieldSvg() }).replace("<svg", '<svg id="field"'),
}).replace('<div class="iso-plate">', '<div class="iso-plate" tabindex="0" role="button" aria-label="Draw a new random assignment">');

const body = `
<header class="hd">
  <p class="eyebrow">Neyman 1923 · Potential outcomes</p>
  <h1>Every plot has a yield under each variety. A trial sees only one.</h1>
  <p class="lede">Assign the varieties at random, again and again. Lift the veil to see what a real trial never shows.</p>
</header>
<div class="story">
  <div class="figcol">
    ${plate}
    <div class="keys">
      <span class="key"><i class="sw a"></i>A</span>
      <span class="key"><i class="sw b"></i>B</span>
      <span class="key"><i class="sw ghost"></i>not planted</span>
      <span class="key"><i class="sw tarp"></i>veiled</span>
      <span class="key"><i class="sw soil"></i>poorer → richer soil</span>
      <span class="key">denser crop = higher yield</span>
    </div>
    <div class="controls">
      <button id="prev" class="ghost phone" aria-label="Previous step">←</button>
      <span id="stepno" class="mono phone">4 / 4</span>
      <button id="next" class="ghost phone" aria-label="Next step">→</button>
      <button id="assign">Assign at random</button>
      <button id="many" class="ghost">×50</button>
      <button id="veil" class="ghost" aria-pressed="true">Lift veil</button>
      <button id="tour" class="ghost" hidden>Pause tour</button>
      <button id="reset" class="ghost">Clear draws</button>
    </div>
  </div>
  <div class="side">
    <ol class="steps" aria-label="Story steps">
      ${steps.map(([name, claim, cap], i) => `<li class="step${i === 3 ? " on" : ""}" data-n="${i + 1}"><button${i === 3 ? ' aria-current="step"' : ""}><span class="n mono">${i + 1}</span><span class="t">${name}<em>${claim}</em></span></button><p class="cap">${cap}</p></li>`).join("")}
    </ol>
    <div class="panel"><p class="ptitle">Each draw's estimate · dotted = all 924 draws · gold = true difference</p>
    <svg id="hist" viewBox="0 0 400 132" role="img" aria-label="Histogram of the estimates of mean B minus mean A, one per random assignment, with the exact distribution over all 924 assignments and the true average difference">${FIG.histSvg()}</svg></div>
  </div>
</div>
<p id="sr" class="sr" role="status"></p>
<p class="foot"><strong>What's simplified:</strong> simulated yields, not Neyman's data. 12 plots, 6 per variety, yields measured without error (as in Neyman's §9); Neyman drew plot labels from urns without replacement and did not yet speak of randomization; the exact spread uses all 924 possible assignments. Crop density is drawn in proportion to potential yield.
Source: J. Splawa-Neyman (1923), §9, transl. D. M. Dąbrowska &amp; T. P. Speed, <a href="https://doi.org/10.1214/ss/1177012031" target="_blank" rel="noopener">On the application of probability theory to agricultural experiments</a>, <em>Statistical Science</em> 5(4), 1990.</p>`;

const css = `<style>
.iso-page{width:min(1000px,100% - 24px);margin:14px auto 16px;color:var(--anatomy-text)}
.mono{font-family:var(--anatomy-mono);font-variant-numeric:tabular-nums}
.hd .eyebrow{margin:0;font:500 11px var(--anatomy-mono);letter-spacing:.08em;text-transform:uppercase;color:#646A67}
.hd h1{margin:2px 0 2px;font:600 22px/1.25 Inter,system-ui,sans-serif;color:#29332E}
.hd .lede{margin:0 0 12px;font-size:13px;color:#646A67}
.story{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:20px;align-items:start}
.iso-plate{padding:38px 14px;cursor:pointer}
.iso-plate:focus-visible{outline:2px solid #29332E;outline-offset:2px}
.bed>g{opacity:0;transition:opacity .55s cubic-bezier(.32,.72,0,1)}
.bed[data-s=grown]>.grown,.bed[data-s=ghost]>.ghost,.bed[data-s=cover]>.cover{opacity:1}
.bed[data-s=ghost]>.grown{opacity:.22}
@media (prefers-reduced-motion:reduce){.bed>g{transition:none}}
.keys{display:flex;flex-wrap:wrap;gap:4px 14px;margin:8px 0 0;font-size:12px;color:#646A67}
.key{display:inline-flex;align-items:center;gap:6px}
.sw{display:inline-block;width:14px;height:10px;border-radius:2px}
.sw.a{background:#8EDE3D;box-shadow:inset 0 0 0 2px #5C9A26}.sw.b{background:#B7C79A;box-shadow:inset 0 0 0 2px #B48240}
.sw.ghost{border:1.3px dashed #6D7471}.sw.tarp{background:#D9DCDA;box-shadow:inset 0 0 0 1px #8A908D}
.sw.soil{width:30px;background:linear-gradient(90deg,#EEE8DF,#9A7853);box-shadow:inset 0 0 0 1px #B8956A}
.controls{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin-top:8px;font-size:12.5px;color:#646A67}
button{font:500 12.5px Inter,system-ui,sans-serif;border:0;border-radius:6px;background:#29332E;color:#fff;padding:6px 12px;cursor:pointer}
button.ghost{background:#fff;color:#29332E;box-shadow:inset 0 0 0 1px #CED0CF}
button#veil[aria-pressed=true]{box-shadow:inset 0 0 0 1.5px #29332E}
#reset{margin-left:auto}
button:hover{filter:brightness(1.15)}button.ghost:hover{background:#F5F6F6;filter:none}
button:focus-visible{outline:2px solid #29332E;outline-offset:2px}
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
.step.on .cap{display:block}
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
  .iso-figure{order:1}.keys{order:2}.controls{order:3}.steps{order:4;margin-top:10px}.side .panel{order:5}
  .iso-plate{padding:34px 6px 30px}
  .phone{display:inline-block}
  .step:not(.on){display:none}
  .step button{cursor:default}
  .hd h1{font-size:19px}
  .iso-plate-corner[data-corner=hint]{display:none}
  .iso-plate-corner[data-corner=readout]{left:0;white-space:normal;letter-spacing:0;line-height:1.3;text-align:right}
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

const html = sxPage({ title: "Neyman 1923 · Every plot has a yield under each variety; a trial sees only one", body, width: 1000, script: `/* Isometric kit vendored from the anatomy skill (https://github.com/wheresryan22/anatomy).\n\n${readFileSync(join(SKILL, "kit/LICENSE-anatomy"), "utf8").trim()}\n*/\n` + kit + "\n" + figure + "\n" + app })
  .replace("</head>", `${css}</head>`)
  .replace(/Soilytix /g, "") // kit source comments only: the page carries no company name
  .replace("<head>", "<head><!-- Generated by _src/build.mjs from figure.js and app.js; edit those, not this file. Kit: anatomy (MIT). -->");
writeFileSync(join(HERE, "..", "index.html"), darkMode(html));
console.log("wrote", html.length, "bytes · true", FIG.trueDiff.toFixed(2), "exact SD", sd(FIG.exactSD), "usual SD", sd(FIG.usualSD));
