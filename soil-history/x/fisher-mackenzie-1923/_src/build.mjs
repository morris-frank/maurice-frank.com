// Inlines the soilytix-illustration iso kit into _src/page.html and writes ../index.html.
// Run: node soil-history/x/fisher-mackenzie-1923/_src/build.mjs [path-to-skill-folder]
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const skill = process.argv[2] ?? process.env.SX_ILLUSTRATION ??
  "/Users/mfr/.claude/plugins/synced/4658691d-e0f1-455c-a26b-f85a6a328ede_4da65625-6809-45af-af59-fa5bad4d1353/soilytix-general~g3/skills/soilytix-illustration";
const { kitScript } = await import(pathToFileURL(join(skill, "scripts/inline-kit.mjs")).href);
const licence = readFileSync(join(skill, "kit/LICENSE-anatomy"), "utf8");
// iso.css only: the Soilytix theme (soilytix.css) is replaced by the site-token mapping in page.html.
const css = readFileSync(join(skill, "kit/iso.css"), "utf8");
// pageHtml() in the kit holds a literal "</script>", which would end the inline <script> early.
const js = `/* iso kit (iso-kit.mjs + tokens.mjs) from the anatomy skill, vendored by soilytix-illustration.\n${licence}*/\n` + kitScript().replace(/<\/script/gi, "<\\/script");
const page = readFileSync(join(here, "page.html"), "utf8")
  .replace("/*@KIT_CSS@*/", () => css)
  .replace("/*@KIT_JS@*/", () => js);
writeFileSync(join(here, "..", "index.html"), page);
console.log("wrote index.html", page.length, "bytes");
