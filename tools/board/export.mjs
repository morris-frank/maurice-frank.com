// Export frames of an Obsidian Excalidraw board to notes/<slug>/ as a read-only scene.
// node export.mjs   (reads board.json for source, slug and the frames to publish)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import LZ from 'lz-string';
import { execFileSync } from 'node:child_process';

const here = path.dirname(new URL(import.meta.url).pathname);
const cfg = JSON.parse(fs.readFileSync(path.join(here, 'board.json'), 'utf8'));
const vault = process.env.VAULT || path.join(os.homedir(), 'vault');
const out = path.join(here, '../../notes', cfg.slug);

const md = fs.readFileSync(path.join(vault, cfg.source), 'utf8');
const b64 = md.split('```compressed-json\n')[1].split('\n```')[0].replace(/\s/g, '');
const scene = JSON.parse(LZ.decompressFromBase64(b64));
const live = scene.elements.filter((e) => !e.isDeleted);

// Keep the allowed frames, everything inside them, and text bound to kept containers.
const allow = new Set(cfg.frames.map((f) => f.id));
const keep = new Set(live.filter((e) => allow.has(e.id) || allow.has(e.frameId)).map((e) => e.id));
for (const e of live) if (e.containerId && keep.has(e.containerId)) keep.add(e.id);
const elements = live.filter((e) => keep.has(e.id)).map((e) => {
  const c = { ...e };
  if (c.link && !/^https?:\/\//.test(c.link)) c.link = null; // vault links lead nowhere public
  if (c.boundElements) c.boundElements = c.boundElements.filter((x) => keep.has(x.id));
  for (const k of ['startBinding', 'endBinding']) if (c[k] && !keep.has(c[k].elementId)) c[k] = null;
  if (c.type === 'frame') c.name = cfg.frames.find((f) => f.id === c.id).name ?? c.name;
  return c;
});

// Embedded files: "<fileId>: [[name]]" lines, resolved by vault path or by basename.
const links = Object.fromEntries([...md.matchAll(/^([0-9a-f]{40}): \[\[([^\]|]+)/gm)].map((m) => [m[1], m[2]]));
const index = new Map();
const walk = (d) => {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    if (f.name.startsWith('.') || f.name === 'node_modules') continue;
    const p = path.join(d, f.name);
    f.isDirectory() ? walk(p) : index.has(f.name) || index.set(f.name, p);
  }
};
walk(path.join(vault, 'private'));
walk(path.join(vault, 'team'));
const mime = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.gif': 'image/gif' };

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'img'), { recursive: true });
const files = {};
for (const id of new Set(elements.filter((e) => e.type === 'image').map((e) => e.fileId))) {
  const name = links[id];
  const src = name && (fs.existsSync(path.join(vault, name)) ? path.join(vault, name) : index.get(path.basename(name)));
  if (!src) { console.warn('missing image', id, name); continue; }
  if (cfg.dropImages.some((d) => src.includes(d))) continue; // not ours to redistribute
  let ext = path.extname(src).toLowerCase();
  if (ext === '.png') { // the Curtis sprites are ~2 MB each as PNG
    ext = '.webp';
    execFileSync('cwebp', ['-quiet', '-q', '85', '-alpha_q', '100', src, '-o', path.join(out, 'img', id + ext)]);
  } else fs.copyFileSync(src, path.join(out, 'img', id + ext));
  files[id] = { id, mimeType: mime[ext], src: `img/${id}${ext}`, name: path.basename(src) };
}

const shown = elements.filter((e) => e.type !== 'image' || files[e.fileId]);
fs.writeFileSync(path.join(out, 'scene.json'), JSON.stringify({ elements: shown, files: Object.values(files) }));
fs.copyFileSync(path.join(here, 'index.html'), path.join(out, 'index.html'));
console.log(`${shown.length} elements, ${Object.keys(files).length} images → ${path.relative(process.cwd(), out)}`);
