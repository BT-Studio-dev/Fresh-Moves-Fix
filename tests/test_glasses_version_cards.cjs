const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const JSZip = require('../website/node_modules/jszip');
const {JSDOM} = require('../website/node_modules/jsdom');
(async () => {
  const d = new JSDOM(fs.readFileSync('website/public/index.html','utf8'), {url:'https://example.test/'}).window.document;
  const versionSource = fs.readFileSync('build.py','utf8').match(/VERSIONS = \{([\s\S]*?)\}/)[1];
  const groups = [...versionSource.matchAll(/"([\d.]+)":\s*(\d+)/g)].map(([,mc,fmt])=>({format:+fmt, versions:[mc]}));
  const cards = [...d.querySelectorAll('#glasses-version-cards a.ver')];
  assert.equal(cards.length,groups.length);
  assert.equal(d.querySelectorAll('#released-version-cards a.ver').length,groups.length,'original release cards retained');
  assert.match(d.querySelector('#glasses-test-download').textContent,/not been tested in Minecraft/i);
  const universal = await JSZip.loadAsync(fs.readFileSync('website/public/downloads/fresh-moves-fix-glasses-test.zip'), {checkCRC32:true});
  const packMeta = JSON.parse(await universal.file('pack.mcmeta').async('string'));
  const originals = {};
  for (const [name,file] of Object.entries(universal.files)) if (!file.dir) originals[name] = await file.async('nodebuffer');
  const {assertGlassesFix} = await import('../website/glasses-test-build.mjs');
  for(const [i,group] of groups.entries()) {
    const card=cards[i], mc=group.versions.at(-1), label=group.versions.length>1?`${group.versions[0]} – ${mc}`:mc;
    assert.equal(card.querySelector('.tool-head b').textContent,label);
    assert.match(card.textContent,/test/i); assert(card.hasAttribute('download'));
    const url=new URL(card.href); assert.equal(url.origin,'https://example.test');
    assert.equal(url.pathname,`/downloads/fresh-moves-fix-glasses-test-mc${mc}.zip`);
    const data=fs.readFileSync(path.join('website/public',url.pathname));
    assert.equal(url.searchParams.get('v'),crypto.createHash('sha256').update(data).digest('hex').slice(0,12));
    const zip=await JSZip.loadAsync(data,{checkCRC32:true});
    const expected=Object.fromEntries(Object.entries(originals).filter(([name])=>['pack.png','LICENSE','INSTALL.txt'].includes(name)||name.startsWith('assets/')));
    for(const overlay of packMeta.overlays.entries) if(group.format>=overlay.formats[0] && group.format<=overlay.formats[1]) {
      const prefix=overlay.directory+'/';
      for(const [name,bytes] of Object.entries(originals)) if(name.startsWith(prefix)) expected[name.slice(prefix.length)]=bytes;
    }
    assert.deepEqual(Object.keys(zip.files).filter(n=>!zip.files[n].dir).sort(),[...Object.keys(expected),'pack.mcmeta'].sort(), `version ${mc} file set`);
    for(const [name,bytes] of Object.entries(expected)) assert((await zip.file(name).async('nodebuffer')).equals(bytes),`${mc}: ${name}`);
    const meta=JSON.parse(await zip.file('pack.mcmeta').async('string'));
    assert.equal(meta.pack.pack_format,group.format); assert(!meta.overlays);
    if(group.format>=65) {assert.equal(meta.pack.min_format,group.format);assert.equal(meta.pack.max_format,group.format);}
    else {assert(!('min_format' in meta.pack));assert(!('max_format' in meta.pack));}
    assert(meta.pack.description.includes(`Minecraft ${mc}`));
    for (const name of ['player.jem','player_slim.jem']) assertGlassesFix(JSON.parse(await zip.file(`assets/minecraft/optifine/cem/${name}`).async('string')),mc+'/'+name);
  }
  console.log(`${cards.length} separate version test cards and archives validated against source, formats, overlays, CRC and patched models`);
})().catch(e=>{console.error(e);process.exitCode=1});
