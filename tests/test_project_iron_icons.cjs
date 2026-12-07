const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('../website/node_modules/jsdom');
const dom = new JSDOM(fs.readFileSync('website/public/creations/index.html', 'utf8'));
const cards = [...dom.window.document.querySelectorAll('#projects-grid .project-card, #project-mods-grid .project-card')];
const expected = ['pack', 'paint', 'editor', 'pfp', 'creator', 'title', 'animation', 'skins', 'glow', 'reactions'];
assert.equal(cards.length, expected.length);
assert.deepEqual(cards.map(card => card.querySelector(':scope > svg.project-iron-icon')?.dataset.projectIcon), expected);
for (const card of cards) {
  const icon = card.querySelector(':scope > svg.project-iron-icon');
  assert.equal(icon.getAttribute('aria-hidden'), 'true');
  assert.equal(icon.getAttribute('focusable'), 'false');
  assert(card.querySelector('h2') && card.querySelector('.project-link-label'));
}
assert.equal(new Set(cards.map(card => card.querySelector('g').innerHTML)).size, expected.length, 'each project has its own glyph');
const pack = cards[0];
assert(pack.querySelector('[data-eye-3d]'), 'Fresh Moves Fix card uses the layered 3D-style eye');
assert.equal(pack.getAttribute('href'), '../#download');
assert(!dom.window.document.querySelector('header.top [data-eye-3d]'), 'site branding remains unchanged');
dom.window.close();
console.log('Ten distinct decorative iron project icons passed');
