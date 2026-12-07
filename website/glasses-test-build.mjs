// Build standalone universal and versioned test packs from the same source files
// as build.py. Never silently publish an unpatched or stale ZIP.
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

const brows = new Set(['right', 'left'].flatMap(side => [5, 6, 7, 8].map(n => `${side}_brow${n}`)));
const timestamp = new Date('2000-01-01T00:00:00Z');
const options = {type:'nodebuffer', compression:'DEFLATE', compressionOptions:{level:9}};
const zipFileOptions = {date: timestamp, createFolders: false};
export function assertGlassesFix(data, filename) {
  const head = data.models?.find(model => model.id === 'head');
  const hat = data.models?.find(model => model.id === 'headwear');
  const dimensions = hat?.boxes?.[0]?.coordinates;
  if (!head || !dimensions || JSON.stringify(dimensions) !== JSON.stringify([-4.5, 23.5, -4.5, 9, 9, 9]) || (hat.boxes[0].sizeAdd || 0) !== 0)
    throw new Error(`${filename}: missing or changed hat geometry`);
  const found = new Set();
  function visit(node, parentZ) {
    const z = parentZ + (node.translate?.[2] || 0);
    if (brows.has(node.id)) {
      if (found.has(node.id) || node.boxes?.length !== 1 || Math.abs(z + node.boxes[0].coordinates[2] - (node.boxes[0].sizeAdd || 0) + 4.35) > 0.000001)
        throw new Error(`${filename}: missing or unpatched eyebrow ${node.id}`);
      found.add(node.id);
    }
    for (const child of node.submodels || []) if (child && typeof child === 'object') visit(child, z);
  }
  visit(head, 0);
  if (found.size !== brows.size) throw new Error(`${filename}: missing patched eyebrows`);
}

export async function buildGlassesTestZip(root) {
  for (const dir of ['assets', 'v1_21_2/assets']) for (const name of ['player.jem', 'player_slim.jem']) {
    const rel = `${dir}/minecraft/optifine/cem/${name}`;
    assertGlassesFix(JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')), rel);
  }
  const metadata = JSON.parse(fs.readFileSync(path.join(root, 'pack.mcmeta'), 'utf8'));
  const overlays = (metadata.overlays?.entries || []).map(e => e.directory);
  if (overlays.some(dir => !/^[A-Za-z0-9_-]+$/.test(dir))) throw new Error('Invalid resource pack overlay directory');
  const zip = new JSZip();
  function add(rel) {
    const absolute = path.join(root, rel);
    const st = fs.lstatSync(absolute);
    if (st.isDirectory()) {
      for (const name of fs.readdirSync(absolute).sort()) add(`${rel}/${name}`);
    } else if (st.isFile()) {
      const data = fs.readFileSync(absolute);
      if (/\.(jem|jpm|json|mcmeta)$/.test(rel)) JSON.parse(data.toString('utf8'));
      zip.file(rel, data, zipFileOptions);
    } else throw new Error(`Unsupported resource pack file: ${rel}`);
  }
  for (const rel of ['pack.mcmeta', 'pack.png', 'LICENSE', 'INSTALL.txt', 'assets', ...overlays]) add(rel);
  return zip.generateAsync(options);
}

// Mirror build.py's version packs: copy base files, merge matching overlays
// in order, and write the version-specific metadata (no overlays in the ZIP).
export async function buildVersionedGlassesTestZips(universal, targets) {
  const source = await JSZip.loadAsync(universal, {checkCRC32: true});
  const entries = {};
  await Promise.all(Object.values(source.files).filter(file => !file.dir).map(async file => { entries[file.name] = await file.async('nodebuffer'); }));
  const metadata = JSON.parse(entries['pack.mcmeta'].toString('utf8'));
  const results = new Map();
  for (const {mc, format} of targets) {
    if (!/^\d+(?:\.\d+){1,2}$/.test(mc) || !Number.isInteger(format) || results.has(mc)) throw new Error('Invalid test pack version');
    const versionFiles = Object.fromEntries(Object.entries(entries).filter(([name]) => ['pack.png','LICENSE','INSTALL.txt'].includes(name) || name.startsWith('assets/')));
    for (const overlay of metadata.overlays?.entries || []) {
      const [lo, hi] = overlay.formats;
      if (format >= lo && format <= hi) {
        const prefix = overlay.directory + '/';
        for (const [name, content] of Object.entries(entries)) if (name.startsWith(prefix)) versionFiles[name.slice(prefix.length)] = content;
      }
    }
    const pack = {pack_format:format};
    if (format >= 65) { pack.min_format = format; pack.max_format = format; }
    pack.description = `§a☑ With Animated Eyes §b\n❖ For Minecraft ${mc}`;
    versionFiles['pack.mcmeta'] = Buffer.from(JSON.stringify({pack}, null, 4) + '\n');
    const zip = new JSZip();
    for (const name of Object.keys(versionFiles).sort()) zip.file(name, versionFiles[name], zipFileOptions);
    results.set(mc, await zip.generateAsync(options));
  }
  return results;
}
