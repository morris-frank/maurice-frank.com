// Dark mode shared by every figure page, applied by each _src/build.mjs to the page it writes: the body follows
// prefers-color-scheme as data-theme (sxPage pins it to light), the page CSS's neutral hexes become
// var(--ui-HEX,#HEX), and site.css, linked last, holds the dark values for those, the kit and the figures' objects.
export const DARK = { "29332E": "E6E8E7", "646A67": "A0A5A3", "6D7471": "A0A5A3", "8A908D": "7D8380", "A5A9A7": "6A706D", "B9BDBB": "5A605D", "CED0CF": "4A4F4D", "D9DCDA": "3D4240", "E6E8E7": "333836", "F5F6F6": "2A2D2C", "FFF": "212121", "EDFCDE": "26331C", "D23628": "F0605A" };
const darkScript = `<script>(()=>{const q=matchMedia("(prefers-color-scheme: dark)"),s=()=>{document.body.dataset.theme=q.matches?"dark":"light"};s();q.addEventListener("change",s)})()</script>`;
const uiVars = (css) => css.replace(/([{;]\s*)([a-z][a-z-]*\s*:)([^;}]*)/g, (_, a, p, v) => a + p + v.replace(/#([0-9A-Fa-f]{6}|fff)\b/g, (h, x) => DARK[x.toUpperCase()] ? `var(--ui-${x.toUpperCase()},${h})` : h));
export const darkMode = (html) => html
  .replace(/<style>((?:(?!<style>)[\s\S])*?)<\/style><\/head>/, (_, css) => `<style>${uiVars(css)}</style></head>`)
  .replace('<body class="iso sx" data-theme="light">', (m) => m + darkScript)
  .replace("</head>", '<link rel="stylesheet" href="/notes/soil-history/x/site.css?v=2"><script src="/rag.js" defer></script></head>'); // the site's look, last
