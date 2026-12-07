const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('../website/node_modules/jsdom');
const metadata = JSON.parse(fs.readFileSync('website/glowing-eyes-release.json','utf8'));
const d = new JSDOM(fs.readFileSync('website/public/index.html','utf8'), {url:'https://example.test/'}).window.document;
const editor = new JSDOM(fs.readFileSync('website/public/editor/index.html','utf8'), {url:'https://example.test/editor/'}).window.document;
const card = d.getElementById('glowing-eyes-downloads');
assert(card && card.classList.contains('glow-downloads'), 'downloads appear on the homepage');
assert.equal(metadata.integrationBuild, '1.16.0');
assert.equal(metadata.modVersion, '2.1.3'); assert.equal(metadata.minecraftVersion, '1.21.11');
assert.match(card.textContent, /integration build 1\.16\.0/);
assert.match(card.textContent, /Glowing Eyes 2\.1\.3/); assert.match(card.textContent, /Minecraft Java 1\.21\.11/);
assert.match(card.textContent, /Official files are hosted by Modrinth, not built or hosted by Fresh Moves Fix/);
assert.match(card.textContent, /not downloaded or independently verified/); assert.match(card.textContent, /Fabric API/);
assert.equal(metadata.artifacts.length,2);
for (const artifact of metadata.artifacts) {
 assert.match(artifact.sha512,/^[0-9a-f]{128}$/);
 const url = new URL(artifact.url); assert.equal(url.hostname,'cdn.modrinth.com'); assert.equal(url.pathname.split('/').at(-1),artifact.filename);
 const link = [...card.querySelector('noscript').innerHTML.matchAll(/href="([^"]+)"/g)].some(m => m[1] === artifact.url);
 assert(link, `fallback ${artifact.loader} JAR link exists`);
 assert(card.querySelector('noscript').innerHTML.includes(artifact.versionPage),'official version page exists');
 assert(card.textContent.includes(artifact.sha512),'published checksum shown');
}
assert.equal(editor.querySelector('a[href="../#glowing-eyes-downloads"]').href, 'https://example.test/#glowing-eyes-downloads', 'editor links to the homepage');
assert(!editor.querySelector('.glow-downloads'), 'editor no longer contains download panel');
assert(editor.querySelector('#gl-grid') && editor.querySelector('#rx-grid'),'existing mod tools remain present');
console.log('Glowing Eyes official artifact links, versions, checksums and provenance passed');
