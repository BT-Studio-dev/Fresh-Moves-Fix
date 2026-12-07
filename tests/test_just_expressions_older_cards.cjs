const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('../website/node_modules/jsdom');
const JSZip = require('../website/node_modules/jszip');

(async () => {
  const d = new JSDOM(fs.readFileSync('website/public/index.html','utf8'), {url:'https://example.test/'}).window.document;
  const section = d.querySelector('.just-expressions-packs');
  assert(section && /not Fresh Moves Fix builds/i.test(section.textContent));
  assert.match(section.textContent, /not been tested in Minecraft/i);
  assert.match(section.textContent, /exact version/i);
  assert.match(section.textContent, /Allow skin transparency/);
  const cards = [...section.querySelectorAll('#just-expressions-packs-cards a.ver')];
  const expected = [['1.15',5],['1.16.5',6],['1.17',7],['1.18',8],['1.19',9],['1.20.1',15],['1.21',34],['1.21.3',42],['1.21.4',46],['1.21.5',55],['1.21.6',63],['1.21.7',64],['1.21.8',64],['1.21.10',69],['1.21.11',75],['26.1',84],['26.2',88],['26.3',97]];
  const source = await JSZip.loadAsync(fs.readFileSync('website/downloads/just-expressions/just-expressions-fresh-moves-glasses.zip'), {checkCRC32:true});
  assert.equal(cards.length, expected.length);
  const all = [...section.querySelectorAll('#just-expressions-packs-cards > .ver')];
  const missing = [...section.querySelectorAll('.just-expressions-unavailable')];
  const versionList = [...fs.readFileSync('build.py','utf8').match(/VERSIONS = \{([\s\S]*?)\}/)[1].matchAll(/"([\d.]+)":\s*(\d+)/g)].map(m=>m[1]);
  assert.deepEqual(new Set(all.map(c=>c.querySelector('b').textContent)),new Set([...versionList,...expected.map(x=>x[0])]));
  assert.equal(missing.length, versionList.filter(v=>!expected.some(e=>e[0]===v)).length);
  for(const card of missing) { assert.match(card.textContent,/No ZIP in archive/); assert(!card.querySelector('a')); }

  for(const [i,[version,format]] of expected.entries()) {
    const card=cards[i], file=`JustExpressions-FreshMoves-glasses-${version}.zip`;
    assert.equal(card.querySelector('b').textContent,version);
    assert.match(card.textContent,/Just Expressions test/);
    assert.match(card.textContent,new RegExp(`format ${format}\\b`));
    assert(card.hasAttribute('download'));
    assert.equal(new URL(card.href).pathname, `/downloads/just-expressions/${file}`);
    assert(card.getAttribute('aria-label').includes(version));
    const bytes=fs.readFileSync(path.join('website/public/downloads/just-expressions', file));
    assert(bytes.equals(await source.file(file).async('nodebuffer')), `${file} must match uploaded archive exactly`);
    const pack=await JSZip.loadAsync(bytes, {checkCRC32:true});
    assert.equal(JSON.parse(await pack.file('pack.mcmeta').async('string')).pack.pack_format,format);
    assert(pack.file('assets/minecraft/emf/cem/player.jem'));
    assert(pack.file('assets/minecraft/optifine/cem/player.jem'));
  }
  assert.equal(d.querySelectorAll('#glasses-version-cards a.ver').length,24);
  assert.equal(d.querySelectorAll('#released-version-cards a.ver').length,24);
  assert(section.querySelector('a[href="https://github.com/IthanMendoza/Just-Expressions"]'));
  assert(section.querySelector('a[href="https://github.com/IthanMendoza/Fresh-Moves"]'));
  assert(section.querySelector('a[href*="3b2c0f736a8638ccc7968139cd7a6918163faee2/just-expressions"]'));
  console.log('All 18 separate Just Expressions cards download exact ZIPs from the uploaded archive');
})().catch(e => { console.error(e); process.exitCode=1; });
