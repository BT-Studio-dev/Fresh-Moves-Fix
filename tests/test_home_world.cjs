const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('../website/node_modules/jsdom');
const html = fs.readFileSync('website/public/index.html', 'utf8');
const script = fs.readFileSync('website/home-world.js', 'utf8');
const css = fs.readFileSync('website/refresh-2027.css', 'utf8');
for (const hour of [0, 5, 6, 12, 17, 18, 23]) {
  const dom = new JSDOM(html, {url:'https://example.test/', runScripts:'outside-only'});
  const { window } = dom, d = window.document;
  const OriginalDate = window.Date;
  window.Date = class extends OriginalDate { getHours() { return hour; } };
  const scene = d.getElementById('home-world'), backdrop = d.getElementById('home-world-background');
  const npc = d.getElementById('home-world-steve'), status = d.getElementById('home-world-greeting');
  assert(scene && backdrop && npc.disabled && status.getAttribute('role') === 'status');
  assert.equal(scene.getAttribute('aria-labelledby'),'home-world-title');
  assert.equal(scene.querySelector('.home-world-credit a').href,'https://legacy.curseforge.com/minecraft/texture-packs/better-sun-moon/files/4545427');
  assert.match(scene.querySelector('.home-world-credit').textContent,/itsme64/);
  window.eval(script);
  const expected = hour >= 6 && hour < 18 ? 'day' : 'night';
  assert.equal(scene.dataset.worldTime, expected); assert.equal(backdrop.dataset.worldTime, expected);
  assert(!npc.disabled); npc.click();
  assert.match(status.textContent, /Hello! Welcome/); assert(npc.classList.contains('is-waving'));
  assert(d.querySelector('.home-hero a[href="#download"]') && d.querySelector('.owner-profiles'));
  window.close();
}
assert(fs.existsSync('website/public/home-world-terrain.svg'));
assert.match(css, /html\[data-background="off"\]\s*:is\(\.home-world, \.home-world-background\)/);
assert.match(css, /@media \(prefers-reduced-motion: reduce\).*home-world-steve/s);
for (const name of ['creations/index.html', 'editor/index.html', 'settings/index.html']) {
  const content=fs.readFileSync('website/public/'+name,'utf8');
  assert(!content.includes('id="home-world"') && !content.includes('home-world.js?'), `${name} has no world NPC`);
}
console.log('Homepage world: local day/night, Steve greeting, attribution, background opt-out and homepage-only scope passed');
