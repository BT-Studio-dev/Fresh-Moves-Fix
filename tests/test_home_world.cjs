const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('../website/node_modules/jsdom');
const html = fs.readFileSync('website/public/index.html', 'utf8');
const css = fs.readFileSync('website/style.css', 'utf8');
const dom = new JSDOM(html);
const d = dom.window.document;
assert(!d.querySelector('[id^="home-world"], [class^="home-world"]'));
assert.equal(d.querySelectorAll('.site-night-landscape[aria-hidden="true"]').length, 1);
assert(fs.existsSync('website/public/home-night-landscape.svg'));
assert.match(fs.readFileSync('website/refresh-2027.css', 'utf8'), /html\[data-background="off"\] \.site-night-landscape/);
assert(!html.includes('home-world.js'));
assert(d.querySelector('.home-hero a[href="#download"]') && d.querySelector('.owner-profiles'));
assert.match(css, /html\[data-background="off"\] body/);
const refresh=fs.readFileSync('website/refresh-2027.css','utf8');
assert.match(refresh, /html\[data-theme="oled"\]\.fmf-glass-blur/);
assert.match(refresh, /prefers-reduced-transparency: reduce/);
assert(!fs.existsSync('website/public/home-world-terrain.svg'));
assert(!fs.existsSync('website/public/home-world.js'));
dom.window.close();
function pages(dir) {
  return fs.readdirSync(dir, {withFileTypes:true}).flatMap(entry => {
    const file = dir + '/' + entry.name;
    return entry.isDirectory() ? pages(file) : entry.name.endsWith('.html') ? [file] : [];
  });
}
for (const file of pages('website/public')) {
  const content=fs.readFileSync(file,'utf8');
  // Google's verification file is intentionally copied unchanged.
  if (file.endsWith('google5091c15ca9dc0202.html')) continue;
  assert.equal((content.match(/class="site-night-landscape"/g) || []).length, 1, file);
}
console.log('Original night landscape is site-wide, decorative and respects the background setting');
