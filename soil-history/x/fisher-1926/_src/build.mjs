// Inlines the soilytix-illustration kit (anatomy iso core + tokens, MIT) into page.html and writes ../index.html.
//   node soil-history/x/fisher-1926/_src/build.mjs [path/to/soilytix-illustration]
// Nothing runs at serve time; this runs once and its output is committed.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SKILL = process.argv[2] ?? process.env.SX_ILLUSTRATION ??
  join(process.env.HOME, ".claude/plugins/synced/4658691d-e0f1-455c-a26b-f85a6a328ede_4da65625-6809-45af-af59-fa5bad4d1353/soilytix-general~g3/skills/soilytix-illustration");
const { kitScript } = await import(pathToFileURL(join(SKILL, "scripts/inline-kit.mjs")).href);
const licence = readFileSync(join(SKILL, "kit/LICENSE-anatomy"), "utf8").trim();
const isoCss = readFileSync(join(SKILL, "kit/iso.css"), "utf8").trim();

const html = readFileSync(join(HERE, "page.html"), "utf8")
  .replace("/*@ISO_CSS*/", () => isoCss)
  .replace("/*@KIT*/", () => `/* Isometric kit from the soilytix-illustration skill, vendored from the anatomy skill
   (https://github.com/wheresryan22/anatomy). Inlined by _src/build.mjs.

${licence}
*/
${kitScript().replace(/<\/script/gi, "<\\/script")}`);
writeFileSync(join(HERE, "..", "index.html"), html);
console.log("wrote", html.length, "bytes");
