// Builds ../index.html: Besag & Higdon 1999 in the Soilytix illustration style, unbranded.
//   node soil-history/x/besag-higdon-1999/_src/build.mjs [path/to/soilytix-illustration]
// Kit (anatomy iso core + tokens, MIT) and page shell come from the skill; the first frame is rendered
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
const sampler = src("sampler.js"), figure = src("figure.js"), app = src("app.js");
const { FIG, BH } = new Function(kit + "\n" + sampler + "\n" + figure + "\nreturn { FIG, BH };")();

// First frame (also the no-script frame): raw yields, trend not yet known, G18 selected.
const sel = 17, naiveRank = (() => { const o = [...Array(BH.NV).keys()].sort((a, b) => BH.naive[b] - BH.naive[a]); const r = []; o.forEach((v, i) => (r[v] = i)); return r; })();
const pr = naiveRank[sel] + 1;
const first = { top: BH.Y, soil: new Float64Array(BH.N), sel, upper: "Yield", m: { label: "G18 rank, plain mean", value: "#" + pr, unit: "of 50", bar: [pr - 0.5, pr + 0.5], notch: pr } };

const steps = [
  ["Raw yields", "Neighbours rise and fall together", "50 wheat varieties, each once in each of three strips. Height is yield."],
  ["Find the trend", "The lower layer takes it", "A Gibbs sampler lets each plot lean on its two neighbours; the trend grows out of the lower sheet."],
  ["Rank, levelled", "The ranking changes", "Subtract the trend: what stays on top is variety plus noise. Bars are 90% intervals."],
];
const plate = k.plateHtml({
  fig: "Fig 1", title: "El Batán wheat trial", hint: "Tap a plot to pick a variety", readout: `G18 · plain mean #${pr}`,
  body: k.figureSvg({ width: FIG.W, height: FIG.H, label: "The field as two stacked sheets. Top: 150 wheat plots in three strips, block height is yield, the selected variety's three plots in lime. Below: the fitted fertility trend as soil blocks, darker and taller where conditions are better. The measure gives the selected variety's rank.", body: `<g id="field">${FIG.fieldSvg(first)}</g>` }),
});

const body = `
<header class="hd">
  <p class="eyebrow">Besag &amp; Higdon 1999 · Bayesian analysis of agricultural field experiments</p>
  <h1>Level the field first, then rank the wheat</h1>
  <p class="lede">A field is a trend layer plus a variety layer plus noise. Real yields from El Batán, Mexico.</p>
</header>
<div class="story">
  <div class="figcol">
    ${plate}
    <div class="keys">
      <span class="key"><i class="sw straw"></i>wheat, height = yield</span>
      <span class="key"><i class="sw a"></i>selected variety</span>
      <span class="key"><i class="sw soil"></i>fitted trend, poorer → better</span>
    </div>
    <div class="controls">
      <button id="prev" class="ghost phone" aria-label="Previous step">←</button>
      <span id="stepno" class="mono phone">1 / 3</span>
      <button id="next" class="ghost phone" aria-label="Next step">→</button>
      <button id="run">Run</button>
      <button id="rerun" class="ghost" title="Run a fresh chain with a new random seed">New seed</button>
      <span id="sweep" class="mono">chain not run</span>
    </div>
  </div>
  <div class="side">
    <ol class="steps" aria-label="Steps">
      ${steps.map(([name, claim, cap], i) => `<li class="step${i === 0 ? " on" : ""}"><button${i === 0 ? ' aria-current="step"' : ""}><span class="n mono">${i + 1}</span><span class="t">${name}<em>${claim}</em></span></button><p class="cap">${cap}</p></li>`).join("")}
    </ol>
    <div class="panel"><p class="ptitle">Variety effects · <span class="gold">○</span> plain mean · <span class="lime">●</span> levelled estimate, 90% bar</p>
    <svg id="ranks" viewBox="0 0 ${FIG.RW} ${FIG.RH}" tabindex="0" role="slider" aria-valuemin="1" aria-valuemax="50" aria-valuenow="${pr}" aria-label="Variety effects. Left and right arrows pick a variety.">${FIG.rankSvg({ slot: Float64Array.from(naiveRank), est: null, ci: null, sel, ranked: false })}</svg></div>
  </div>
</div>
<p id="sr" class="sr" role="status"></p>
<p class="foot"><strong>What's simplified:</strong> real yields (El Batán wheat trial, the paper's Table 1, via R package <code>agridat</code>, <code>besag.elbatan</code>); the fit is this page's own small Gibbs sampler, run in your browser, with one first-order neighbour trend per strip and weak priors, not the paper's full analysis. Plot shapes are drawn for readability.
Source: J. Besag &amp; D. Higdon (1999), <a href="https://doi.org/10.1111/1467-9868.00201" target="_blank" rel="noopener">Bayesian analysis of agricultural field experiments</a>, <em>J. R. Stat. Soc. B</em>.</p>`;

const css = `<style>
.iso-page{width:min(1000px,100% - 24px);margin:14px auto 16px;color:var(--anatomy-text)}
.mono{font-family:var(--anatomy-mono);font-variant-numeric:tabular-nums}
.hd .eyebrow{margin:0;font:500 11px var(--anatomy-mono);letter-spacing:.08em;text-transform:uppercase;color:#646A67}
.hd h1{margin:2px 0 2px;font:600 22px/1.25 Inter,system-ui,sans-serif;color:#29332E}
.hd .lede{margin:0 0 12px;font-size:13px;color:#646A67}
.story{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:20px;align-items:start}
.iso-plate{padding:38px 12px}
#field .p{cursor:pointer}
.keys{display:flex;flex-wrap:wrap;gap:4px 16px;margin:8px 0 0;font-size:12px;color:#646A67}
.key{display:inline-flex;align-items:center;gap:6px}
.sw{display:inline-block;width:14px;height:10px;border-radius:2px}
.sw.a{background:#8EDE3D;box-shadow:inset 0 0 0 1.5px #5C9A26}.sw.straw{background:#E9D9A6;box-shadow:inset 0 0 0 1.5px #A38D4E}
.sw.soil{width:30px;background:linear-gradient(90deg,#EEE8DF,#9A7853);box-shadow:inset 0 0 0 1px #B8956A}
.controls{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-top:8px;font-size:12px;color:#646A67}
button{font:500 12.5px Inter,system-ui,sans-serif;border:0;border-radius:6px;background:#29332E;color:#fff;padding:6px 12px;cursor:pointer}
button.ghost{background:#fff;color:#29332E;box-shadow:inset 0 0 0 1px #CED0CF}
button:hover{filter:brightness(1.15)}button.ghost:hover{background:#F5F6F6;filter:none}
button:disabled{opacity:.45;cursor:default;filter:none}
button:focus-visible,#ranks:focus-visible{outline:2px solid #29332E;outline-offset:2px}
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
.panel{margin-top:14px}
.panel svg{display:block;width:100%;height:auto;cursor:pointer}
.ptitle{margin:0 0 4px;font-size:12px;color:#646A67}
.ptitle .gold{color:#B48240;font-weight:700}.ptitle .lime{color:#5C9A26}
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
  .iso-figure{order:1}.keys{order:2}.controls{order:3}.steps{order:4;margin-top:10px}.panel{order:5}
  .iso-plate{padding:34px 6px 52px}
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

const html = sxPage({ title: "Besag & Higdon 1999 · Level the field first, then rank the wheat", body, width: 1000, script: `/* Isometric kit from the soilytix-illustration skill, vendored from the anatomy skill (https://github.com/wheresryan22/anatomy).\n\n${readFileSync(join(SKILL, "kit/LICENSE-anatomy"), "utf8").trim()}\n*/\n` + kit + "\n" + sampler + "\n" + figure + "\n" + app })
  .replace("</head>", `${css}</head>`)
  .replace("<head>", "<head><!-- Generated by _src/build.mjs from sampler.js, figure.js and app.js; edit those, not this file. Kit: soilytix-illustration (anatomy, MIT). -->");
writeFileSync(join(HERE, "..", "index.html"), darkMode(html));
console.log("wrote", html.length, "bytes; figure", FIG.W, "x", FIG.H);
