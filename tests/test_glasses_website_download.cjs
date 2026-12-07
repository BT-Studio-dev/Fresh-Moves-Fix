const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const JSZip = require('../website/node_modules/jszip');
const {JSDOM} = require('../website/node_modules/jsdom');
(async () => {
  const site = 'https://example.test/';
  const d = new JSDOM(fs.readFileSync('website/public/index.html', 'utf8'), {url:site}).window.document;
  const section = d.querySelector('#glasses-test-download');
  assert(section && /not been tested in Minecraft/i.test(section.textContent));
  assert.match(section.textContent, /instead of, not alongside/i);
  assert.equal(section.querySelector('a[href^="guides/"]').href, site + 'guides/fix-glasses-over-eyebrows/');
  const a = section.querySelector('a[download]'); assert(a);
  const url = new URL(a.href); assert.equal(url.pathname, '/downloads/fresh-moves-fix-glasses-test.zip');
  const file = fs.readFileSync(path.join('website/public', url.pathname));
  assert.equal(url.searchParams.get('v'), crypto.createHash('sha256').update(file).digest('hex').slice(0,12));
  assert.match(d.getElementById('download').textContent, /Previous release downloads/);
  const zip = await JSZip.loadAsync(file, {checkCRC32:true});
  const meta = JSON.parse(fs.readFileSync('pack.mcmeta','utf8'));
  const entries = ['pack.mcmeta','pack.png','LICENSE','INSTALL.txt','assets', ...meta.overlays.entries.map(x=>x.directory)];
  const files = [];
  function list(rel) { const stat=fs.statSync(rel); if(stat.isDirectory()) fs.readdirSync(rel).sort().forEach(name=>list(`${rel}/${name}`)); else files.push(rel); }
  entries.forEach(list);
  assert.deepEqual(Object.keys(zip.files).filter(n=>!zip.files[n].dir).sort(), files.sort(), 'ZIP matches universal pack file set');
  for (const name of files) assert((await zip.file(name).async('nodebuffer')).equals(fs.readFileSync(name)), `source bytes preserved: ${name}`);
  const mod = await import('../website/glasses-test-build.mjs');
  for (const dir of ['assets','v1_21_2/assets']) for (const name of ['player.jem','player_slim.jem']) {
    const rel = `${dir}/minecraft/optifine/cem/${name}`;
    const model = JSON.parse(await zip.file(rel).async('string'));
    mod.assertGlassesFix(model, rel);
    const head = model.models.find(m=>m.id==='head');
    const find = node => node.id === 'right_brow5' ? node : (node.submodels || []).map(find).find(Boolean);
    find(head).boxes[0].coordinates[2] = -0.15;
    assert.throws(()=>mod.assertGlassesFix(model, rel), /unpatched eyebrow/);
  }
  const rebuilt = await mod.buildGlassesTestZip(process.cwd());
  assert(file.equals(rebuilt), 'website archive is reproducible and built from the current source');
  console.log('Website glasses test link, source-matched ZIP, checksums and unpatched-model rejection passed');
})().catch(e=>{console.error(e);process.exitCode=1});
