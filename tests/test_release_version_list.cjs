const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('../website/node_modules/jsdom');
const d = new JSDOM(fs.readFileSync('website/public/index.html','utf8'), {url:'https://example.test/'}).window.document;
const src = fs.readFileSync('build.py','utf8');
const pairs = [...src.match(/VERSIONS = \{([\s\S]*?)\}/)[1].matchAll(/"([\d.]+)":\s*(\d+)/g)];
const release = fs.readFileSync('VERSION','utf8').trim();
const groups = [];
for (const [,version,format] of pairs) groups.push({format,versions:[version]});
const cards = [...d.querySelectorAll('#released-version-cards a.ver')];
assert.equal(cards.length,groups.length);
for(const [i,g] of groups.entries()) {
 const card=cards[i], last=g.versions.at(-1), label=g.versions.length>1?`${g.versions[0]} – ${last}`:last;
 assert.equal(card.querySelector('.tool-head b').textContent,label);
 assert.equal(card.querySelector('.tags i').textContent,`format ${g.format}`);
 assert.equal(card.href,`https://github.com/BT-Studio-dev/Fresh-Moves-Fix/releases/download/v${release}/Fresh-Moves-Fix-mc${last}.zip`);
 assert(card.hasAttribute('download') && card.getAttribute('aria-label').includes(label));
 assert.equal(!!card.querySelector('.ver-new'),i===groups.length-1);
}
assert(!d.querySelector('.release-version-list'), 'list layout was removed');
assert(d.querySelector('#glasses-test-download a[download]'), 'test build remains separate from released files');
console.log('Version cards restored with matching release ZIPs and separate test build');
