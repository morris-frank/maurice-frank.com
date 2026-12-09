// No fingernail borders: a border drawn on one side only is allowed solely as a 1px neutral
// hairline divider (between rows, under a header, between panes). Accent strips, state bars,
// coloured or thick single-side borders, and any single-side border on a rounded surface fail.
// Mark state with a fill, a full ring, weight or colour of the text — never one edge.
// Usage: node scripts/check-no-fingernails.mjs [ignore-regex]  (run from the repo root)
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const EXT = /\.(css|scss|html|tsx|jsx|ts|js|mjs|astro|svelte|vue)$/;
const SKIP = /(^|\/)(node_modules|dist|build|vendor)\/|\.min\.|check-no-fingernails/;
const IGNORE = process.argv[2] ? new RegExp(process.argv[2]) : null; // bundled third-party exports only
const SIDE = "(?:left|right|top|bottom|inline-start|inline-end|block-start|block-end)";
const NEUTRAL_NAME = "border|line|rule|grid|hairline|divider|ink|text|muted|n\\d+|gr[ae]y|shade|neutral|charcoal|stone|graphite|slate";
const NEUTRAL = new RegExp(`var\\(--[\\w-]*(${NEUTRAL_NAME})[\\w-]*\\)|^\\s*(transparent|currentcolor)\\s*(!important)?\\s*$`, "i");
const ACCENT_VAR = new RegExp(`var\\(--(?![\\w-]*(${NEUTRAL_NAME}))[\\w-]+\\)`, "i");
const EXEMPT_SELECTOR = /\.cm-cursor/; // the text caret is a border, not a surface edge

const widthOf = (v) => {
  if (/(^|\s)(medium|thick)(\s|$)/.test(v)) return 3;
  const m = v.match(/(^|\s)([\d.]+)(px|rem|em|mm)?\b/);
  if (!m) return null;
  const n = Number(m[2]);
  return m[3] === "rem" || m[3] === "em" ? n * 16 : m[3] === "mm" ? n * 3.78 : n;
};

const files = execFileSync("git", ["ls-files"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => EXT.test(f) && !SKIP.test(f) && !IGNORE?.test(f));

const errors = [];
for (const file of files) {
  let text;
  try { text = readFileSync(file, "utf8"); } catch { continue; }
  const starts = [0];
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) starts.push(i + 1);
  const lineOf = (i) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= i) lo = mid; else hi = mid - 1; }
    return lo + 1;
  };
  const flag = (i, why) => errors.push(`${file}:${lineOf(i)}: ${why}`);

  // CSS rule blocks: `selector { body }`.
  for (const m of text.matchAll(/([^{}\n]{0,400})\{([^{}]{0,4000})\}/g)) {
    const [, selector, body] = m;
    if (EXEMPT_SELECTOR.test(selector)) continue;
    const at = m.index + selector.length;
    let oneSided = false;
    for (const d of body.matchAll(new RegExp(`border-${SIDE}(-width|-color|-style)?\\s*:\\s*([^;]+)`, "gi"))) {
      const [, part, value] = d;
      if (/^\s*(0|none)\b/.test(value)) continue;
      oneSided = true;
      const w = part === "-color" || part === "-style" ? null : widthOf(value);
      if (w !== null && w > 1) flag(at + d.index, `one-sided border ${w}px wide (only 1px hairlines allowed)`);
      if (part === "-color" && !NEUTRAL.test(value)) flag(at + d.index, "one-sided border colour change (state/accent strip)");
      if (!part && ACCENT_VAR.test(value)) flag(at + d.index, "one-sided border in an accent colour");
    }
    if (oneSided && /border-radius\s*:\s*(?!0\b)/.test(body)) flag(at, "one-sided border on a rounded surface");
  }

  // JSX inline styles.
  for (const d of text.matchAll(/border(Left|Right|Top|Bottom|InlineStart|InlineEnd|BlockStart|BlockEnd)(Width|Color)?\s*:\s*("[^"]*"|'[^']*'|`[^`]*`|[\d.]+)/g)) {
    const [, , part, raw] = d;
    const value = raw.replace(/^["'`]|["'`]$/g, "");
    if (/^\s*(0|none)\b/.test(value)) continue;
    const w = part === "Color" ? null : widthOf(value);
    if (w !== null && w > 1) flag(d.index, `one-sided border ${w}px wide (only 1px hairlines allowed)`);
    if (part === "Color") flag(d.index, "one-sided border colour change (state/accent strip)");
    if (!part && ACCENT_VAR.test(value)) flag(d.index, "one-sided border in an accent colour");
  }

  // Tailwind utilities, judged per line.
  text.split("\n").forEach((line, n) => {
    const flag = (_, why) => errors.push(`${file}:${n + 1}: ${why}`);
    if (/(^|[\s"'`])border-[lrtbse]-([2-9]|\d{2}|\[)/.test(line)) flag(0, "one-sided Tailwind border wider than 1px");
    if (/(^|[\s"'`])(?:[\w[\]&=.-]+:)*(hover|focus|focus-visible|focus-within|active|visited|checked|selected|open|disabled|aria-[\w[\]=-]+|data-[\w[\]=-]+|group-[\w[\]=-]+|peer-[\w[\]=-]+):(?:[\w[\]&=.-]+:)*border-[lrtbse](?!-0\b)(-|[\s"'`]|$)/.test(line)) flag(0, "one-sided Tailwind border toggled by state");
    if (/(^|[\s"'`])border-[lrtbse]-(brand|status|functional|accent|lime|gold|warn|primary-(?!dark))/.test(line)) flag(0, "one-sided Tailwind border in an accent colour");
    if (/(^|[\s"'`])rounded(-|[\s"'`]|$)/.test(line) && /(^|[\s"'`])border-[lrtbse](?!-0\b)([\s"'`-]|$)/.test(line)) flag(0, "one-sided Tailwind border on a rounded surface");
  });
}

if (errors.length) {
  process.stderr.write(`${errors.join("\n")}\n\nNo fingernail borders: a single-side border is only ever a 1px neutral hairline divider. Mark state or emphasis with a fill, a full ring, or the text itself.\n`);
  process.exit(1);
}
process.stdout.write("No fingernail borders.\n");
