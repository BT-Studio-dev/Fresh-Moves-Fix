const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('../website/node_modules/jsdom');
const dom = new JSDOM(fs.readFileSync('website/public/creations/index.html', 'utf8'));
const d = dom.window.document;
const projects = [...d.querySelectorAll('#projects-grid .project-card')];
const mods = [...d.querySelectorAll('#project-mods-grid .project-card')];
const expectedProjects = ['pack', 'paint', 'editor', 'pfp', 'creator', 'title', 'animation'];
assert.deepEqual(projects.map(card => card.querySelector(':scope > img.project-illustration')?.dataset.projectImage), expectedProjects);
assert.equal(projects.length, 7);
for (const card of projects) {
  const image = card.querySelector(':scope > img.project-illustration');
  assert.equal(image.getAttribute('alt'), '', 'decorative image is named by its adjacent heading');
  assert(image.getAttribute('src').includes(`images/projects/${image.dataset.projectImage}.webp?v=`));
  assert(fs.existsSync(`website/public/images/projects/${image.dataset.projectImage}.webp`));
  assert(!card.querySelector('.project-iron-icon'));
  assert(card.querySelector('h2') && card.querySelector('.project-link-label'));
}
assert.equal(projects[0].getAttribute('href'), '../#download');
assert.equal(projects[0].querySelector('img').dataset.projectImage, 'pack', '3D eye image remains on the Projects pack card');
assert(!d.querySelector('header.top .project-illustration'), 'site branding remains unchanged');
assert.deepEqual(mods.map(card => card.querySelector(':scope > svg.project-iron-icon')?.dataset.projectIcon), ['skins','glow','reactions']);
for (const card of mods) {
  const icon = card.querySelector(':scope > svg.project-iron-icon');
  assert.equal(icon.getAttribute('aria-hidden'), 'true');
  assert.equal(icon.getAttribute('focusable'), 'false');
  assert(!card.querySelector('.project-illustration'));
}
assert.equal(new Set(mods.map(card => card.querySelector('g').innerHTML)).size, 3);
dom.window.close();
console.log('Seven illustrated Projects cards and three unchanged iron mod icons passed');
