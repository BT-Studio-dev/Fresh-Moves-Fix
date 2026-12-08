// Builds the static website into ./public from the repository files.
import { marked } from "marked";
import JSZip from "jszip";
import { build as bundle } from "esbuild";
import { buildGlassesTestZip, buildVersionedGlassesTestZips } from "./glasses-test-build.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const out = path.join(here, "public");
const REPO = "https://github.com/BT-Studio-dev/Fresh-Moves-Fix";
// The original mod has its own pinned prerelease; never expose the historical upstream HD Skins jars as ours.
const skinRelease = JSON.parse(fs.readFileSync(path.join(root, "minecraft-skins/original-release-request.json"), "utf8"));
// Official upstream metadata remains separate from our attributed experimental builds.
const glowRelease = JSON.parse(fs.readFileSync(path.join(here, "glowing-eyes-release.json"), "utf8"));
const glowExperimental = JSON.parse(fs.readFileSync(path.join(here, "glowing-eyes-experimental.json"), "utf8"));

const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const version = read("VERSION").trim();
// time of the release on GitHub (asked at build time; the page asks again when it is opened)
let releaseTime = "";
try {
  const r = await fetch(`https://api.github.com/repos/BT-Studio-dev/Fresh-Moves-Fix/releases/tags/v${version}`, { headers: { "User-Agent": "fresh-moves-fix-site" }, signal: AbortSignal.timeout(8000) });
  if (r.ok) { const j = await r.json(); releaseTime = (j.assets || []).map((x) => x.updated_at).sort().pop() || j.published_at || ""; }
} catch (e) {}
const dl = (file) => `${REPO}/releases/download/v${version}/${file}`;

// A short fingerprint of a file, added to its address, so browsers fetch the new file after every change
// instead of showing an old saved copy of the styles or scripts.
import { createHash } from "node:crypto";
// a new address when the banner changes, so chat apps (Discord...) fetch the new picture for link previews
const bannerVer = createHash("sha1").update(fs.readFileSync(path.join(root, "docs/images/banner.png"))).digest("hex").slice(0, 8);
const ver = (f) => createHash("sha1").update(fs.readFileSync(path.join(here, f))).digest("hex").slice(0, 8);

// Minecraft versions and pack formats come from build.py, so the site matches the builds.
const versions = [...read("build.py").match(/VERSIONS = \{([\s\S]*?)\}/)[1].matchAll(/"([\d.]+)":\s*(\d+)/g)]
  .map((m) => ({ mc: m[1], format: Number(m[2]) }));
// Versions in the supplied Just Expressions archive; these are not Fresh Moves Fix releases.
const justExpressionsVersions = [
  {mc:"1.15", format:5}, {mc:"1.16.5", format:6}, {mc:"1.17", format:7},
  {mc:"1.18", format:8}, {mc:"1.19", format:9}, {mc:"1.20.1", format:15},
  {mc:"1.21", format:34}, {mc:"1.21.3", format:42}, {mc:"1.21.4", format:46},
  {mc:"1.21.5", format:55}, {mc:"1.21.6", format:63}, {mc:"1.21.7", format:64},
  {mc:"1.21.8", format:64}, {mc:"1.21.10", format:69}, {mc:"1.21.11", format:75},
  {mc:"26.1", format:84}, {mc:"26.2", format:88}, {mc:"26.3", format:97},
];
const allCardVersions = [...new Map([...versions, ...justExpressionsVersions].map(v => [v.mc, v])).values()]
  .sort((a,b) => { const x=a.mc.split('.').map(Number), y=b.mc.split('.').map(Number); for (let i=0;i<Math.max(x.length,y.length);i++) if ((x[i]||0)!==(y[i]||0)) return (x[i]||0)-(y[i]||0); return a.mc.localeCompare(b.mc); });

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Icons are drawn as inline SVG, so they look the same in every browser (no emoji or symbol fonts needed).
const svg = (d, extra = "") => `<svg class="ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
const ICON = {
  music: svg('<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
  down: svg('<path d="M12 4v13"/><path d="M6 12l6 6 6-6"/><path d="M5 21h14"/>'),
  up: svg('<path d="M12 20V7"/><path d="M6 12l6-6 6 6"/><path d="M5 3h14"/>'),
  right: svg('<path d="M9 5l7 7-7 7"/>'),
  close: svg('<path d="M6 6l12 12"/><path d="M18 6L6 18"/>'),
  lock: svg('<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>'),
  play: svg('<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z"/>'),
  globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 3 3 15 0 18c-3-3-3-15 0-18z"/>'),
  brush: svg('<path d="M20 4l-9 9"/><path d="M11 13c-2-1-5 0-5 3 0 2-2 3-3 3 3 2 9 1 9-4z"/>'),
  smile: svg('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8.5 10h.01M15.5 10h.01"/><path d="M9 15h6"/>'),
  grid: svg('<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 9.300h16M4 14.700h16M9.300 4v16M14.700 4v16"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.500h.01"/>'),
  left: svg('<path d="M15 5l-7 7 7 7"/>'),
  person: svg('<path d="M9 3h6v6H9zM7 12h10v5h-2v4h-2v-4h-2v4H9v-4H7z"/>'),
  home: svg('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>'),
  book: svg('<path d="M5 3h14v16H7l-2 2zM5 3v18M7 19v2h12"/>'),
  eye: svg('<path d="M2 12h2V9h3V7h10v2h3v3h2v1h-2v3h-3v2H7v-2H4v-3H2z"/><path d="M10 10h4v5h-4z"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>'),
  code: svg('<path d="M8 6l-6 6 6 6"/><path d="M16 6l6 6-6 6"/>'),
  ext: svg('<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v6H4V6h6"/>'),
  run: svg('<circle cx="14" cy="4.5" r="2"/><path d="M6 11l4-3 4 1 2 4 3 1"/><path d="M12 9l-2 6 4 3v4"/><path d="M10 15l-2 3H4"/>'),
  wrench: svg('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3-3a6 6 0 0 1-7.7 7.7l-6.8 6.8a2.1 2.1 0 0 1-3-3l6.8-6.8a6 6 0 0 1 7.7-7.7z"/>'),
  hand: svg('<path d="M8 13V5a1.500 1.500 0 0 1 3 0v6"/><path d="M11 11V4a1.500 1.500 0 0 1 3 0v7"/><path d="M14 11V6a1.500 1.500 0 0 1 3 0v8"/><path d="M8 13l-1.500-2a1.500 1.500 0 0 0-2.500 1.700L7 18a5 5 0 0 0 4 2h2a4 4 0 0 0 4-4v-2"/>'),
  star: svg('<path d="M12 3l2.700 5.600 6.100.800-4.500 4.300 1.100 6.100L12 16.900 6.600 19.800l1.100-6.100L3.200 9.400l6.100-.800z"/>'),
  list: svg('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>'),
  box: svg('<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/>'),
  bug: svg('<path d="M8 8h8v10H8zM10 5h4M12 8v10M4 11h4M16 11h4M4 16h4M16 16h4M6 5l2 3M18 5l-2 3"/>'),
  tag: svg('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.500" cy="7.500" r="1.200"/>'),
};
function page({ title, body, depth = 0, description = "", active = "" }) {
  const up = "../".repeat(depth);
  const nav = (id, href, label) => `<a${id === active ? ' class="on" aria-current="page"' : ""} href="${href}">${label}</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0f1412" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#f4f6f5" media="(prefers-color-scheme: light)">
<meta name="mobile-web-app-capable" content="yes">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description || "Fresh Moves Fix - player animation resource pack for Minecraft")}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:image" content="https://fresh-moves-fix.vercel.app/banner.png?v=${bannerVer}">
<meta property="og:image:width" content="1920">
<meta property="og:image:height" content="1080">
<meta name="twitter:card" content="summary_large_image">
<script>(function(){var t="";try{t=localStorage.getItem("fmf-theme")||""}catch(e){}
if(!t){try{var m=document.cookie.match(/(?:^|; )fmf-theme=([a-z]+)/);if(m)t=m[1]}catch(e){}}
if(["system","light","dark","oled","glass","minecraft","nightsky","livesky"].indexOf(t)<0)t="dark";
if(t==="system")t=window.matchMedia&&matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";
document.documentElement.setAttribute("data-theme",t);
var glass=t==="glass";try{var g=localStorage.getItem("fmf-glass-blur");if(g!==null)glass=g==="1"}catch(e){}
document.documentElement.classList.toggle("fmf-glass-blur",glass);
var bg="";try{bg=localStorage.getItem("fmf-background")||""}catch(e){}
if(!bg){try{var b=document.cookie.match(/(?:^|; )fmf-background=(on|off)/);if(b)bg=b[1]}catch(e){}}
document.documentElement.setAttribute("data-background",bg==="off"?"off":"on");
var sb="";try{sb=localStorage.getItem("fmf-scrollbar")||""}catch(e){}
if(!sb){try{var sm=document.cookie.match(/(?:^|; )fmf-scrollbar=(on|off)/);if(sm)sb=sm[1]}catch(e){}}
document.documentElement.setAttribute("data-scrollbar",sb==="off"?"off":"on");
var mb="on";try{mb=localStorage.getItem("fmf-show-music-button")||"on"}catch(e){}
document.documentElement.setAttribute("data-music-button",mb==="off"?"off":"on")})()</script>
<link rel="icon" href="${up}favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="192x192" href="${up}icon-192.png">
<link rel="apple-touch-icon" href="${up}icon-180.png">
<link rel="manifest" href="${up}site.webmanifest">
<link rel="yandex-tableau-widget" href="${up}tableau.json">
<meta name="application-name" content="Fresh Moves Fix">
<meta name="apple-mobile-web-app-title" content="Fresh Moves Fix">
<link rel="stylesheet" href="${up}style.css?v=${ver("style.css")}">
<link rel="stylesheet" href="${up}refresh-2026.css?v=${ver("refresh-2026.css")}">
<link rel="stylesheet" href="${up}refresh-2027.css?v=${ver("refresh-2027.css")}">
</head>
<body${active === "account" ? ' class="account-page"' : ""}>
<div class="site-night-landscape" aria-hidden="true"></div>
<header class="top"><div class="bar">
  <a class="brand" href="${up || "./"}"><img src="${up}pack.png" alt=""><span>Fresh Moves Fix</span></a>
  <nav aria-label="Main navigation">
    ${nav("home", up || "./", ICON.home + " Home")}
    ${nav("guides", up + "guides/", ICON.book + " Guides")}
    ${nav("creations", up + "creations/", ICON.box + " Projects")}
    ${nav("settings", up + "settings/", svg('<path d="M10 2h4l.5 2.2a8 8 0 0 1 2 1.1l2.1-.7 2 3.5-1.7 1.5a8 8 0 0 1 0 2.8l1.7 1.5-2 3.5-2.1-.7a8 8 0 0 1-2 1.1L14 20h-4l-.5-2.2a8 8 0 0 1-2-1.1l-2.1.7-2-3.5 1.7-1.5a8 8 0 0 1 0-2.8L3.4 8.1l2-3.5 2.1.7a8 8 0 0 1 2-1.1z"/><circle cx="12" cy="11" r="2.6"/>') + " Settings")}
    ${nav("account", up + "account/", svg('<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1.5a7 7 0 0 1 14 0V20z"/>') + ' <span id="account-nav-label">Login</span>')}
  </nav>
  <span class="snd-wrap">
    <button type="button" class="snd" data-music-toggle aria-pressed="false" aria-label="Music">${ICON.music}</button>
    <span class="snd-card"><span class="snd-box">
      <span class="snd-head">${ICON.music} <b data-music-state>Music: off</b> <i data-music-time>0:00 / 3:34</i></span>
      <label class="snd-line"><input type="checkbox" data-music-check> Play music <i data-music-name>Calm</i></label>
      <label class="snd-line">Volume <input type="range" min="0" max="100" value="35" data-music-volume> <span data-music-volume-value>35%</span></label>
      <button type="button" class="snd-more" data-music-mute aria-pressed="false">Mute music</button>
      <a class="snd-more" href="${up}settings/#music">${ICON.gear} Music settings</a>
    </span></span>
  </span>
  <span class="site-help" id="site-help"><button type="button" class="site-help-toggle" aria-label="Help" aria-expanded="false" aria-controls="site-help-card" title="Help">${svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4.3 1.7c-1.1 1-1.8 1.4-1.8 3M12 17h.01"/>')}</button><section class="site-help-card" id="site-help-card" aria-labelledby="site-help-title" hidden><div class="site-help-heading"><div><span>FRESH MOVES FIX</span><h2 id="site-help-title">How can we help?</h2></div><button type="button" class="site-help-close" aria-label="Close help">${ICON.close}</button></div><p>Find guides, manage your account or report a problem.</p><div class="site-help-links"><a href="${up}guides/">${ICON.book}<span><b>Guides</b><small>Learn about eyes and setup</small></span>${ICON.right}</a><a href="${up}guides/fix-black-eyes/">${ICON.wrench}<span><b>Fix black eyes</b><small>Try the troubleshooting guide</small></span>${ICON.right}</a><a href="${up}keybinds/">${ICON.gear}<span><b>Keybinds</b><small>View keyboard shortcuts</small></span>${ICON.right}</a><a href="${up}account/">${ICON.person}<span><b>Account &amp; profiles</b><small>Sign in and find the community</small></span>${ICON.right}</a><a href="${REPO}/issues" target="_blank" rel="noopener noreferrer">${ICON.bug}<span><b>Report an issue</b><small>Open an issue on GitHub</small></span>${ICON.ext}</a></div></section></span>
  <a class="get" href="${up}#download">${ICON.down} Download</a>
</div></header>
${body}
<footer><div class="bar">
  <div class="cols">
    <div class="about">
      <a class="brand" href="${up || "./"}"><img src="${up}pack.png" alt=""><span>Fresh Moves Fix</span></a>
      <p>Fresh Moves Fix is <a rel="noopener" href="${REPO}">open source</a>.</p>
      <p>CC0 1.0 · a fork of <a rel="noopener" href="https://github.com/IthanMendoza/Fresh-Moves">Fresh Moves</a> by IthanMendoza, based on Fresh Animations by FreshLX.</p>
    </div>
    <div><h2>${ICON.box} Pack</h2>
      <a href="${up}#download">${ICON.down} Download</a>
      <a rel="noopener" href="${REPO}/releases">${ICON.tag} Releases</a>
      <a rel="noopener" href="${REPO}#changes-from-the-original-pack">${ICON.star} Changes</a>
    </div>
    <div><h2>${ICON.eye} Skins</h2>
      <a href="${up}guides/">${ICON.book} Eye guides</a>
      <a href="${up}editor/">${ICON.eye} Eye editor</a>
      <a href="${up}title/">${ICON.tag} Title</a>
      <a href="${up}guides/fix-black-eyes/">${ICON.wrench} Fix black eyes</a>
    </div>
    <div><h2>${ICON.wrench} Required mods</h2>
      <a class="footer-mod" rel="noopener" href="https://modrinth.com/mod/entity-model-features"><img src="${up}emf-icon.png" alt="" width="36" height="36" loading="lazy"><span>Entity Model Features</span></a>
      <a class="footer-mod" rel="noopener" href="https://modrinth.com/mod/entitytexturefeatures"><img src="${up}etf-icon.png" alt="" width="36" height="36" loading="lazy"><span>Entity Texture Features</span></a>
    </div>
    <div><h2>${ICON.list} Resources</h2>
      <a rel="noopener" href="${REPO}">${ICON.code} GitHub</a>
      <a rel="noopener" href="${REPO}/issues">${ICON.bug} Report issues</a>
      <a href="${up}settings/">${ICON.gear} Settings</a>
      <a href="${up}profiles/">${ICON.person} Community profiles</a>
    </div>
  </div>
  <p class="legal">Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.</p>
  <p class="design-edition">2027 design edition</p>
</div></footer>
<script src="${up}i18n.js?v=${ver("i18n.js")}"></script>
<script src="${up}music.js?v=${ver("music.js")}"></script>
<script src="${up}guide-video.js?v=${ver("guide-video.js")}"></script>
<script src="${up}nav.js?v=${ver("nav.js")}"></script>
<script src="${up}enhancements.js?v=${ver("enhancements.js")}"></script>
<script src="${up}help.js?v=${ver("help.js")}"></script>
<script src="${up}context-menu.js?v=${ver("context-menu.js")}"></script>
<script src="${up}account-nav.bundle.js?v=${ver("account-nav.js")}"></script>
<script src="${up}livesky.bundle.js?v=${ver("livesky.js")}"></script>
</body>
</html>
`;
}

const commentPages = new Set(["editor", "title", "paint", "model", "animation", "cape", "render", "pfp", "highlights", "banner-studio", "pfp-studio", "pose", "creator"]);
// Only public content pages belong in the sitemap; account and utility pages
// should not be search results. This is not an access-control mechanism.
const noIndexPages = new Set(["404.html", "account/index.html", "messages/index.html", "profiles/index.html", "settings/index.html"]);
const sitemapUrls = [];
function write(rel, html) {
  const pageId = rel.endsWith("/index.html") ? rel.slice(0, -"/index.html".length) : "";
  if (noIndexPages.has(rel)) {
    html = html.replace("</head>", '<meta name="robots" content="noindex, follow">\n</head>');
  } else {
    const route = rel === "index.html" ? "" : rel.replace(/index\.html$/, "");
    const canonical = new URL(route, SITE).href;
    sitemapUrls.push(canonical);
    html = html.replace("</head>", `<link rel="canonical" href="${esc(canonical)}">\n<meta property="og:url" content="${esc(canonical)}">\n</head>`);
  }
  if (commentPages.has(pageId)) {
    const comments = `<div class="wrap comments-wrap"><section class="card comments-card" id="tool-comments" data-page="${pageId}" aria-labelledby="comments-title"><h2 id="comments-title">Comments</h2><p>Share your thoughts about this tool. Comments are public.</p><p data-comments-login>Want to join in? <a href="../account/">Sign in to comment</a>.</p><form hidden><label for="comment-body">Your comment</label><textarea id="comment-body" maxlength="1000" rows="3" required placeholder="Write a comment…"></textarea><div class="comment-image-field"><label for="comment-image">Add an image (optional)</label><input id="comment-image" type="file" accept="image/png,image/jpeg,image/webp"><small>PNG, JPEG or WebP, up to 2 MB. Images are resized before posting.</small><img data-comment-preview alt="Selected image preview" hidden></div><div class="comments-actions"><small>Up to 1,000 characters</small><button class="btn" type="submit">Post comment</button></div></form><p data-comments-status role="status" aria-live="polite"></p><div data-comments-list></div></section></div><script src="../comments.bundle.js?v=${ver("comments.js")}"></script>`;
    html = html.replace("<footer>", comments + "<footer>");
  }
  const guardId = ["Reactions", "glowingeyes"].includes(pageId) ? "editor" : pageId;
  if (new Set(["paint", "editor", "pfp", "creator", "title", "animation", "minecraft-skins"]).has(guardId)) {
    html = html.replace("</head>", `<script>document.documentElement.classList.add("project-guard-active");</script></head>`);
    const guard = `<div id="project-lock-screen" data-project-guard="${guardId}" role="status"><div class="project-lock-dialog"><h1>Checking project availability</h1><p>Please wait…</p><button type="button" class="btn" hidden>Try again</button><a class="btn ghost project-lock-back" href="../creations/">${ICON.left} Back to Projects</a></div></div><script>(function(){var screen=document.getElementById("project-lock-screen"),retry=screen.querySelector("button");retry.addEventListener("click",function(){if(!screen.dataset.guardStarted)location.reload()});setTimeout(function(){if(!screen.isConnected||screen.dataset.guardStarted)return;screen.querySelector("h1").textContent="Unable to check project";screen.querySelector("p").textContent="The project check did not load. Please try again or return to Projects.";retry.hidden=false},10000)})()</script><script src="../project-guard.js?v=${ver("project-guard.js")}"></script>`;
    html = html.replace('<header class="top">', guard + '<header class="top">');
  }
  const file = path.join(out, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
// Generate from the current pack source, not an older GitHub release or a
// checked-in binary. The builder fails if the glasses adjustment is absent.
const glassesTestPath = "downloads/fresh-moves-fix-glasses-test.zip";
const glassesTestZip = await buildGlassesTestZip(root);
const glassesTestVer = createHash("sha256").update(glassesTestZip).digest("hex").slice(0, 12);
fs.mkdirSync(path.join(out, "downloads"), { recursive: true });
fs.writeFileSync(path.join(out, glassesTestPath), glassesTestZip);
const glassesVersions = await buildVersionedGlassesTestZips(glassesTestZip, versions);
const glassesVersionLinks = new Map();
for (const [mc, data] of glassesVersions) {
  const rel = `downloads/fresh-moves-fix-glasses-test-mc${mc}.zip`;
  fs.writeFileSync(path.join(out, rel), data);
  glassesVersionLinks.set(mc, `${rel}?v=${createHash("sha256").update(data).digest("hex").slice(0, 12)}`);
}
// Google Search Console requires this owner's supplied file at the site root,
// byte for byte. Keep it deployed after verification succeeds.
fs.copyFileSync(path.join(here, "google5091c15ca9dc0202.html"), path.join(out, "google5091c15ca9dc0202.html"));
// Ship only verified, explicitly listed experimental JARs. A missing or altered
// file must fail the build instead of producing a broken download link.
const glowDownloads = path.join(here, "downloads/glowing-eyes");
const glowOut = path.join(out, "downloads/glowing-eyes");
fs.mkdirSync(glowOut, { recursive: true });
for (const entry of glowExperimental) {
  if (!/^glowing-eyes-fmf-(fabric|neoforge)-[\d.]+-experimental\.jar$/.test(entry.file)) throw new Error("Invalid experimental JAR filename");
  const data = fs.readFileSync(path.join(glowDownloads, entry.file));
  if (createHash("sha256").update(data).digest("hex") !== entry.sha256) throw new Error(`Experimental JAR checksum mismatch: ${entry.file}`);
  fs.writeFileSync(path.join(glowOut, entry.file), data);
}
fs.copyFileSync(path.join(glowDownloads, "glowing-eyes-experimental-source.zip"), path.join(glowOut, "glowing-eyes-experimental-source.zip"));
await bundle({ entryPoints: [path.join(here, "messages.js")], outfile: path.join(out, "messages.bundle.js"), bundle: true, minify: true, format: "iife", target: "es2020" });
await bundle({ entryPoints: [path.join(here, "profiles.js")], outfile: path.join(out, "profiles.bundle.js"), bundle: true, minify: true, format: "iife", target: "es2020" });
await bundle({ entryPoints: [path.join(here, "project-locks.js")], outfile: path.join(out, "project-locks.bundle.js"), bundle: true, minify: true, format: "iife", target: "es2020" });
await bundle({ entryPoints: [path.join(here, "account-nav.js")], outfile: path.join(out, "account-nav.bundle.js"), bundle: true, minify: true, format: "iife", target: "es2020" });
await bundle({ entryPoints: [path.join(here, "comments.js")], outfile: path.join(out, "comments.bundle.js"), bundle: true, minify: true, format: "iife", target: "es2020" });
fs.copyFileSync(path.join(root, "pack.png"), path.join(out, "pack.png"));
fs.copyFileSync(path.join(here, "title.png"), path.join(out, "title.png"));
// Minecraft Skins JARs are linked from the original mod's GitHub prerelease, not the historical bundled upstream JARs.
// icons for browser start pages, bookmarks and "add to home screen"
for (const f of ["favicon.ico", "icon-180.png", "icon-192.png", "icon-512.png", "tile-logo.png"]) fs.copyFileSync(path.join(here, f), path.join(out, f));
const SITE = "https://fresh-moves-fix.vercel.app/";
fs.writeFileSync(path.join(out, "site.webmanifest"), JSON.stringify({
  name: "Fresh Moves Fix", short_name: "Fresh Moves", start_url: "/", display: "browser",
  background_color: "#0f1412", theme_color: "#17362a",
  icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
}));
fs.writeFileSync(path.join(out, "tableau.json"), JSON.stringify({
  version: "1.0", api_version: 1,
  layout: { logo: SITE + "tile-logo.png", color: "#17362a", show_title: true },
}));
for (const f of ["icon-skin.png", "icon-title.png", "icon-alex.png", "icon-dummy.png", "icon-dummy2.png", "icon-anim.png", "icon-model.png", "icon-paint.png", "icon-painted.png", "icon-painter-dummy.png", "icon-paint-pixel.svg", "icon-model-pixel.svg", "icon-anim-pixel.svg", "icon-cape-project-pixel.svg", "icon-lock-project-pixel.svg"]) fs.copyFileSync(path.join(here, f), path.join(out, f));
fs.copyFileSync(path.join(here, "style.css"), path.join(out, "style.css"));
for (const f of ["night-stars.svg", "night-clouds.svg", "night-moon.svg", "home-night-landscape.svg", "owner-profile.png", "owner-skin.png", "lie-kg-skin.png", "lie-kg-profile.png", "emf-icon.png", "etf-icon.png"]) fs.copyFileSync(path.join(here, f), path.join(out, f));
fs.copyFileSync(path.join(here, "refresh-2026.css"), path.join(out, "refresh-2026.css"));
fs.copyFileSync(path.join(here, "refresh-2027.css"), path.join(out, "refresh-2027.css"));
fs.copyFileSync(path.join(here, "fresh-moves-banner.mp4"), path.join(out, "fresh-moves-banner.mp4"));
fs.copyFileSync(path.join(here, "fresh-moves-banner-poster.png"), path.join(out, "fresh-moves-banner-poster.png"));
fs.copyFileSync(path.join(here, "enhancements.js"), path.join(out, "enhancements.js"));
fs.copyFileSync(path.join(here, "help.js"), path.join(out, "help.js"));
fs.copyFileSync(path.join(here, "context-menu.js"), path.join(out, "context-menu.js"));
await bundle({ entryPoints: [path.join(here, "livesky.js")], outfile: path.join(out, "livesky.bundle.js"), bundle: true, minify: true, format: "iife", target: "es2020" });
fs.copyFileSync(path.join(here, "i18n.js"), path.join(out, "i18n.js"));
fs.copyFileSync(path.join(here, "music.js"), path.join(out, "music.js"));
fs.copyFileSync(path.join(here, "guide-video.js"), path.join(out, "guide-video.js"));
fs.copyFileSync(path.join(here, "nav.js"), path.join(out, "nav.js"));
// flag pictures for the language list (flag-icons, MIT), so no flag emoji are needed
fs.mkdirSync(path.join(out, "flags"), { recursive: true });
for (const f of ["us", "eg", "de", "es", "fr", "it", "br", "ru", "pl", "ua", "tr", "cn", "jp"])
  fs.copyFileSync(path.join(here, `node_modules/flag-icons/flags/4x3/${f}.svg`), path.join(out, "flags", `${f}.svg`));
fs.copyFileSync(path.join(root, "docs/images/banner.png"), path.join(out, "banner.png"));

// ---------- guides (from docs/*.md) ----------
const docsDir = path.join(root, "docs");
const docs = fs.readdirSync(docsDir)
  .filter((f) => f.endsWith(".md") && f !== "Home.md" && f !== "Versions.md")
  .map((f) => {
    const name = f.slice(0, -3).replace(/-/g, " ");
    return { file: f, name, slug: slug(name) };
  });
const bySource = new Map(docs.map((d) => [d.file, d]));

function renderDoc(md) {
  // bare GitHub attachment links are videos: show a video card with the player on the page,
  // and a plain link below in case it does not load
  md = md.replace(/^(https:\/\/github\.com\/\S+\/assets\/\S+)\s*$/gm, (m, url) =>
    `\n<figure class="video-card"><div class="video-head">${ICON.play}<span>Video</span></div>` +
    `<video controls playsinline preload="none" src="${url}" aria-label="Guide video"></video>` +
    `<figcaption><span data-guide-video-status role="status" aria-live="polite" hidden></span> If the video does not play, <a href="${url}" target="_blank" rel="noopener noreferrer">open it on GitHub</a>. The website music pauses while the video plays.</figcaption></figure>\n`);
  let html = marked.parse(md);
  // links between docs -> links between pages
  html = html.replace(/href="<?([^"]+?\.md)>?"/g, (m, target) => {
    const d = bySource.get(decodeURIComponent(target));
    return d ? `href="../${d.slug}/"` : m;
  });
  html = html.replace(/%%PLAY%%/g, ICON.play);
  return html.replace(/<a href="http/g, '<a rel="noopener" href="http').replace(/<img /g, '<img loading="lazy" ');
}

for (const [i, d] of docs.entries()) {
  const md = fs.readFileSync(path.join(docsDir, d.file), "utf8").replace(/^# .*\n/, "");
  write(`guides/${d.slug}/index.html`, page({
    title: `${d.name} - Fresh Moves Fix`,
    active: "guides",
    depth: 2,
    body: `<div class="wrap"><article>
<div class="crumb"><a href="../">${ICON.book} Guides</a></div>
<h1>${d.name.startsWith("Fix") ? ICON.wrench : ICON.eye} ${esc(d.name)}</h1>
<div class="text-card guide-prose">${renderDoc(md)}</div>
<div class="guide-nav">
  ${docs[i - 1] ? `<a class="card go back" href="../${docs[i - 1].slug}/">${ICON.left}<span>${esc(docs[i - 1].name)}</span></a>` : ""}
  ${docs[i + 1] ? `<a class="card go" href="../${docs[i + 1].slug}/"><span>${esc(docs[i + 1].name)}</span>${ICON.right}</a>` : ""}
</div>
<p class="guide-cta"><a class="btn" href="../../editor/">${ICON.eye} Open the eye editor</a> <a class="btn ghost" href="../">${ICON.book} All guides</a></p>
</article></div>`,
  }));
}

const fixes = docs.filter((d) => d.name.startsWith("Fix"));
const eyes = docs.filter((d) => !d.name.startsWith("Fix"));
const cards = (list) => `<div class="cards">${list.map((d) =>
  `<a class="card go" href="${d.slug}/"><span>${d.name.startsWith("Fix") ? ICON.wrench : ICON.eye} ${esc(d.name)}</span>${ICON.right}</a>`).join("")}</div>`;

// Local copies of upstream 2.0 guides; they are not Fresh Moves Fix instructions.
const jeGuides = [
  ["Standard 2×1 eyes", "2x1-Eyes-(Standard-&-Far‐set)"],
  ["Derp 2×1 eyes", "2x1-Eyes-(Standard-&-Far‐set)#derp-eyes-2x1"],
  ["Far-set 2×1 eyes", "2x1-Eyes-(Standard-&-Far‐set)#far-set-eyes-2x1"],
  ["Far-set derp 2×1 eyes", "2x1-Eyes-(Standard-&-Far‐set)"],
  ["Square 2×2 eyes", "2x2-Eyes-(Square-&-Far‐set-Square)"],
  ["Far-set square 2×2 eyes", "2x2-Eyes-(Square-&-Far‐set-Square)"],
  ["Wide 3×1 eyes", "3x1-Eyes-(Wide-&-Flat)"],
  ["Flat 3×1 eyes", "3x1-Eyes-(Wide-&-Flat)"],
  ["Toon 2×3 eyes", "2x3-Eyes-(Toon)"],
  ["Curious 2×2 eyes", "Other-Requested-Eye-Shapes"],
  ["Rectangle 3×2 eyes", "3x2-Eyes-(Rectangle-&-Big)"],
  ["Big 3×2 eyes", "3x2-Eyes-(Rectangle-&-Big)"],
  ["Dots 1×1 eyes", "1x1-Eyes-(Dots)"],
  ["Short 1×2 eyes", "1x2-Eyes-(Short)"],
  ["Long 1×3 eyes", "1x3-Eyes-(Long)"],
  ["Lateral eyes", "Other-Requested-Eye-Shapes"],
  ["Cyclops eye", "Other-Requested-Eye-Shapes"],
  ["Single eye", "Other-Requested-Eye-Shapes"],
  ["Eyebrows", "Eyebrows-(Up-to-3-pixels-long-each)"],
  ["Second-layer eyebrows", "Eyebrows-(Up-to-3-pixels-long-each)#eyebrows-in-the-2nd-layer"],
  ["Eyelashes", "Eyelashes-(For-2x1-and-2x2)"],
  ["Mouths", "Mouths-(Up-to-4-pixels-long)"],
  ["Villager eyebrow and nose", "Villager-Impersonation-(Eyebrow-and-Nose)"],
  ["Universal mask", "What-is-The-Universal-Mask"],
];
const jeSections = {
  "Standard 2×1 eyes": "Standard Eyes (2x1)", "Derp 2×1 eyes": "Derp Eyes (2x1)",
  "Far-set 2×1 eyes": "Far-set Eyes (2x1)", "Far-set derp 2×1 eyes": "Far-set Derp Eyes (2x1) ❇️",
  "Square 2×2 eyes": "Square Eyes (2x2)", "Far-set square 2×2 eyes": "Far-set Square Eyes (2x2) ❇️",
  "Wide 3×1 eyes": "Wide Eyes (3x1)", "Flat 3×1 eyes": "Flat Eyes (3x1) ❇️",
  "Curious 2×2 eyes": "Curious Eyes (2x2) ❇️", "Rectangle 3×2 eyes": "Rectangle Eyes (3x2) ❇️",
  "Big 3×2 eyes": "Big Eyes (3x2) ❇️", "Lateral eyes": "Lateral Eyes (2x1) ❇️",
  "Cyclops eye": "Cyclops Eye (2x4) ❇️", "Single eye": "A Single Eye ❇️",
  "Eyebrows": "Regular Eyebrows", "Second-layer eyebrows": "Eyebrows in the 2nd-Layer",
};
const jeSlug = (label) => slug(label.replace(/×/g, "x"));
for (const [i, [label, source]] of jeGuides.entries()) {
  const sourcePage = source.split("#")[0];
  let md = fs.readFileSync(path.join(here, "just-expressions-guides", `${sourcePage}.md`), "utf8");
  if (jeSections[label]) {
    const heading = `# ${jeSections[label]}`;
    const start = md.indexOf(heading + "\n");
    if (start < 0) throw new Error(`Missing upstream section: ${label}`);
    const next = md.slice(start + heading.length).search(/\n# /);
    md = next < 0 ? md.slice(start) : md.slice(start, start + heading.length + next);
  }
  const upstream = `https://github.com/IthanMendoza/Just-Expressions/wiki/${encodeURIComponent(sourcePage)}`;
  write(`guides/just-expressions/${jeSlug(label)}/index.html`, page({
    title: `${label} - Just Expressions guide`, active: "guides", depth: 3,
    body: `<div class="wrap"><article>
<div class="crumb"><a href="../../">${ICON.book} Guides</a></div>
<h1>${ICON.eye} ${esc(label)}</h1>
<p class="text-card">Just Expressions 2.0 guide. Its skin markers have not all been verified for Fresh Moves Fix. Text and diagrams are from <a href="${esc(upstream)}" target="_blank" rel="noopener noreferrer">IthanMendoza’s original wiki</a>; diagrams load from GitHub.</p>
<div class="text-card guide-prose je-guide-prose">${renderDoc(md)}</div>
<div class="guide-nav">
  ${jeGuides[i - 1] ? `<a class="card go back" href="../${jeSlug(jeGuides[i - 1][0])}/">${ICON.left}<span>${esc(jeGuides[i - 1][0])}</span></a>` : ""}
  ${jeGuides[i + 1] ? `<a class="card go" href="../${jeSlug(jeGuides[i + 1][0])}/"><span>${esc(jeGuides[i + 1][0])}</span>${ICON.right}</a>` : ""}
</div>
<p class="guide-cta"><a class="btn" href="../../../editor/">${ICON.eye} Open the eye editor</a> <a class="btn ghost" href="../../">${ICON.book} All guides</a></p>
</article></div>`,
  }));
}
const jeCards = `<div class="cards">${jeGuides.map(([label]) =>
  `<a class="card go" href="just-expressions/${jeSlug(label)}/"><span>${ICON.eye} ${esc(label)}</span>${ICON.right}</a>`).join("")}</div>`;

write("guides/index.html", page({
  title: "Guides - Fresh Moves Fix",
  active: "guides",
  depth: 1,
  body: `<div class="wrap"><article class="guides-index">
<h1>${ICON.book} Guides</h1>
<div class="text-card">
<h2>${ICON.list} How to animate the eyes</h2>
<ol class="steps">
<li>Get the skin you want to use (from your Minecraft account, NameMC, or any skin you like).</li>
<li>Open it in a .png editor that supports transparency, such as Blockbench (free), GIMP or Photoshop.</li>
<li>Add the extra pixels for your eye type and size, following the matching guide below. Leave the face itself untouched, so players without the pack see a normal skin.</li>
<li>Save the skin and upload it in the Minecraft launcher or on your Minecraft account.</li>
</ol>
</div>
<h2>${ICON.wrench} Fixes</h2>
${cards(fixes)}
<h2 id="eye-and-eyebrow-types">${ICON.eye} Eye and eyebrow types</h2>
${cards(eyes)}
<h2 id="just-expressions-guides">${ICON.book} Just Expressions 2.0 guides</h2>
<p class="text-card">These guides reproduce text and diagrams from IthanMendoza’s Just Expressions wiki. Its 2.0 skin layout differs from the Fresh Moves Fix guides above; its features and markers have not all been verified with this pack.</p>
${jeCards}
<p class="text-card guide-credit">Some Fresh Moves Fix guides are copied from the original Fresh Moves wiki; fix guides are maintained here. The Just Expressions guide pages credit and link to their original upstream guides.</p>
</article></div>`,
}));

// Shared preview-only backdrop controls for the two skin editors.
const backdropControls = `<div class="backdrop-controls" role="group" aria-label="Preview backdrop">
  <span>Backdrop</span>
  <button type="button" data-backdrop="default" aria-label="Theme backdrop" title="Theme backdrop" aria-pressed="true"></button>
  <button type="button" data-backdrop="#101714" style="--swatch:#101714" aria-label="Dark backdrop" title="Dark backdrop" aria-pressed="false"></button>
  <button type="button" data-backdrop="#303844" style="--swatch:#303844" aria-label="Slate backdrop" title="Slate backdrop" aria-pressed="false"></button>
  <button type="button" data-backdrop="#e1e7e3" style="--swatch:#e1e7e3" aria-label="Light backdrop" title="Light backdrop" aria-pressed="false"></button>
  <button type="button" data-backdrop="#7fb8ff" style="--swatch:#7fb8ff" aria-label="Blue backdrop" title="Blue backdrop" aria-pressed="false"></button>
  <label class="backdrop-custom">Custom <input type="color" data-backdrop-custom value="#7fb8ff" aria-label="Custom backdrop colour"></label>
</div>`;

// Supabase client is bundled locally; only its public publishable key is included.
await bundle({ entryPoints: [path.join(here, "account.js")], outfile: path.join(out, "account.bundle.js"), bundle: true, minify: true, format: "iife", target: "es2020" });
write("account/index.html", page({ title: "Account - Fresh Moves Fix", active: "account", depth: 1, body: `<div class="wrap"><main class="account-wrap"><section class="card account-card" aria-label="Fresh Moves Fix account">
<div class="account-brand"><span class="account-brand-icon">${svg('<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1.5a7 7 0 0 1 14 0V20z"/>')}</span><span><b>Fresh Moves Fix</b><small>YOUR ACCOUNT</small></span></div>
<div id="account-signin"><span class="account-kicker">WELCOME BACK</span><h1>Sign in</h1><p>Sign in with your email and password.</p><form id="signin-form"><label>Email<input name="email" type="email" autocomplete="email" placeholder="you@example.com" required></label><label>Password<input name="password" type="password" autocomplete="current-password" placeholder="Enter your password" required></label><button type="submit" class="btn">Sign in</button></form><div class="account-links"><button type="button" data-account-view="signup">Sign up with email</button><button type="button" data-account-view="forgot">Forgot your password?</button></div></div>
<div id="account-signup" hidden><span class="account-kicker">JOIN US</span><h1>Create your account</h1><p>Get started with your email and a display name.</p><form id="signup-form"><label>Username<input name="username" maxlength="40" autocomplete="nickname" required></label><label>Email<input name="email" type="email" autocomplete="email" placeholder="you@example.com" required></label><label>Password<input name="password" type="password" minlength="6" autocomplete="new-password" required></label><label>Repeat password<input name="repeat" type="password" minlength="6" autocomplete="new-password" required></label><button class="btn" type="submit">Sign up</button></form><p>Username is a display name; sign in with your email.</p><div class="account-links"><button type="button" data-account-view="signin">Already have an account? Sign in</button></div></div>
<div id="account-forgot" hidden><span class="account-kicker">ACCOUNT HELP</span><h1>Password reset</h1><p>Enter your email and we’ll send you reset instructions.</p><form id="forgot-form"><label>Email<input name="email" type="email" autocomplete="email" placeholder="you@example.com" required></label><button class="btn" type="submit">Send reset link</button></form><div class="account-links"><button type="button" data-account-view="signin">Back to sign in</button></div></div>
<div id="account-reset" hidden><span class="account-kicker">ACCOUNT SECURITY</span><h1>Choose a new password</h1><form id="reset-form"><label>New password<input name="password" type="password" minlength="6" autocomplete="new-password" required></label><label>Repeat password<input name="repeat" type="password" minlength="6" autocomplete="new-password" required></label><button class="btn" type="submit">Update password</button></form></div>
<div id="account-signed-in" hidden><span class="account-kicker">WELCOME BACK</span><h1>Your account</h1><p>Manage your Fresh Moves Fix account.</p><div class="account-profile"><span class="account-avatar" id="account-avatar" aria-hidden="true"></span><div class="account-profile-info"><span class="account-profile-label">DISPLAY NAME</span><strong id="account-user"></strong><span id="account-role" class="account-role" hidden></span><span class="account-status"><span aria-hidden="true"></span> Signed in</span></div></div><p><a class="btn ghost" href="../profiles/">View community profiles</a> <a class="btn ghost" href="../messages/">Private messages</a></p><div class="account-details"><span>Email</span><strong id="account-email"></strong></div><div class="account-details"><span>Account created</span><strong id="account-created">Not available</strong></div><div class="account-details"><span>Last active</span><strong id="account-last-active">Not available</strong></div><p class="account-activity-note">Last active is approximate and starts tracking after this feature was added.</p><button class="btn account-signout" id="account-signout" type="button">Sign out</button><div class="account-delete-area"><button class="btn ghost" id="account-delete" type="button">Delete account</button><div id="account-delete-confirm" class="account-delete-confirm" role="group" aria-labelledby="account-delete-title" hidden><h2 id="account-delete-title">Delete your account?</h2><p>This permanently deletes your account, comments, uploads, images, friendships and private messages immediately. Messages shared with other people are deleted too. This cannot be undone.</p><div class="account-delete-actions"><button class="btn ghost" id="account-delete-cancel" type="button">No, keep account</button><button class="btn account-delete-yes" id="account-delete-yes" type="button">Yes, delete account</button></div></div></div></div>
<p id="account-message" role="status" aria-live="polite"></p><div class="account-footnote">${ICON.lock}<span>Accounts powered by Supabase</span></div></section><section id="project-lock-admin" class="card project-lock-admin" hidden><h2>Owner project controls</h2><p>Lock or unlock project cards and their tool pages. This does not secure files or external downloads.</p><div id="project-lock-controls"></div><p id="project-lock-status" role="status" aria-live="polite"></p></section></main></div><script src="../account.bundle.js?v=${ver("account.js")}"></script><script src="../project-locks.bundle.js?v=${ver("project-locks.js")}"></script>` }));

// ---------- public user profiles ----------
write("profiles/index.html", page({ title: "Community profiles - Fresh Moves Fix", active: "account", depth: 1, description: "Explore community profiles, uploads and friends.", body: `<div class="wrap profiles-page" id="profiles-page"><header class="profile-welcome"><div><span class="home-eyebrow">FRESH MOVES FIX COMMUNITY</span><h1>Meet the community</h1><p>Explore profiles, discover shared skins and images, and connect with other players.</p><a class="btn ghost" href="../account/">${ICON.person} Your account</a> <a class="btn ghost" href="../messages/">Messages</a></div><span class="profile-welcome-mark" aria-hidden="true">${ICON.person}</span></header>
<section class="card profile-directory-card"><div class="profile-section-heading"><div><span class="profile-kicker">COMMUNITY DIRECTORY</span><h2>Find a creator</h2><p>Choose a player to see their profile and creations.</p></div><span class="profile-section-icon" aria-hidden="true">${ICON.person}</span></div><label class="profile-search" for="profile-search"><span>Search players</span><input id="profile-search" type="search" placeholder="Search by display name" autocomplete="off"></label><div id="profile-directory" class="profile-directory profile-creator-grid"></div><p id="profile-search-empty" class="profile-search-empty" hidden>No matching players found.</p><p id="profile-status" role="status" aria-live="polite">Getting profiles ready…</p></section>
<div id="profile-view" hidden><section class="card profile-hero"><span class="profile-avatar" id="profile-avatar" aria-hidden="true"></span><div class="profile-identity"><span class="profile-kicker">PLAYER PROFILE</span><h2 id="profile-name"></h2><p id="profile-created"></p><p id="profile-active"></p></div><div id="profile-friend-action" class="profile-actions"></div></section>
<section class="card profile-section"><div class="profile-section-heading"><div><span class="profile-kicker">CONNECTIONS</span><h2 id="profile-friend-count">Friends</h2><p>Friends who have accepted each other’s requests.</p></div></div><div id="profile-friends" class="profile-directory"></div></section>
<section class="card profile-section"><div class="profile-section-heading"><div><span class="profile-kicker">CREATIONS</span><h2>Uploads</h2><p>Skins and images shared by this player.</p></div></div><form id="profile-upload-form" class="profile-upload-form" hidden><div class="profile-upload-intro"><b>Share a creation</b><small>Uploads are public on your profile.</small></div><label for="profile-upload-title">Title</label><input id="profile-upload-title" maxlength="80" placeholder="Name your creation" required><div class="profile-kind-control"><span id="profile-kind-label">Type</span><div class="ed profile-kind-picker"><select id="profile-kind" aria-labelledby="profile-kind-label"><option value="skin">Minecraft skin</option><option value="image">Image</option></select></div></div><label class="profile-file-card" for="profile-file"><span class="profile-file-icon" aria-hidden="true">${ICON.up}</span><span><b>Choose a file</b><small>Skin PNG or image from your device</small></span></label><input id="profile-file" type="file" accept="image/png,image/jpeg,image/webp" required><small>PNG skins: 64×64 or 64×32. Images: PNG, JPEG or WebP up to 2 MB.</small><button class="btn" type="submit">Share upload</button></form><div id="profile-uploads" class="profile-upload-grid"></div></section>
<section class="card profile-section"><div class="profile-section-heading"><div><span class="profile-kicker">SAY HELLO</span><h2>Comments</h2><p>Public messages refresh automatically while this page is open.</p></div></div><p id="profile-login">Please <a href="../account/">sign in</a> to comment.</p><form id="profile-comment-form" hidden><label for="profile-comment-text">Your comment</label><textarea id="profile-comment-text" maxlength="1000" required rows="3"></textarea><button class="btn" type="submit">Post comment</button></form><div id="profile-comments"></div></section></div></div><script src="../ui.js?v=${ver("ui.js")}"></script><script src="../profiles.bundle.js?v=${ver("profiles.js")}"></script>` }));

// ---------- private messages and keyboard shortcuts ----------
write("messages/index.html", page({ title: "Messages - Fresh Moves Fix", active: "account", depth: 1, body: `<main class="wrap messages-page" id="messages-page"><header class="profile-welcome"><div><span class="home-eyebrow">COMMUNITY</span><h1>Private messages</h1><p>Messages are visible to their participants, but are not end-to-end encrypted. Don’t share passwords or sensitive information.</p><a class="btn ghost" href="../profiles/">Find a player</a></div></header><p id="dm-login">Please <a href="../account/">sign in</a> to use messages.</p><p id="dm-status" role="status" aria-live="polite"></p><div id="dm-app" hidden><section class="card profile-section"><h2>Conversations</h2><p>Showing your most recent messages. Select a player, or visit their profile to start a conversation.</p><div id="dm-conversations" class="dm-conversations"></div></section><section class="card profile-section" id="dm-thread" hidden><div class="dm-heading"><h2 id="dm-title">Conversation</h2><button type="button" class="btn ghost" id="dm-block">Block</button></div><p>Blocking prevents new messages in either direction. Existing messages remain visible.</p><div id="dm-list" class="dm-list" aria-live="polite"></div><form id="dm-form"><label for="dm-text">Your message</label><textarea id="dm-text" maxlength="1000" rows="3" required></textarea><button type="submit" class="btn">Send message</button></form></section></div></main><script src="../messages.bundle.js?v=${ver("messages.js")}"></script>` }));
write("keybinds/index.html", page({ title: "Keybinds - Fresh Moves Fix", active: "guides", depth: 1, body: `<main class="wrap"><section class="card profile-section"><span class="profile-kicker">HELP</span><h1>Keyboard shortcuts</h1><h2>Skin Painter</h2><p>These shortcuts work while you’re not typing in a field.</p><ul><li><kbd>B</kbd> or <kbd>P</kbd> — Brush</li><li><kbd>E</kbd> — Eraser</li><li><kbd>G</kbd> or <kbd>F</kbd> — Fill</li><li><kbd>I</kbd> — Pick colour</li><li><kbd>T</kbd> — Auto tone</li><li><kbd>L</kbd> — Lighten</li><li><kbd>D</kbd> — Darken</li><li><kbd>Ctrl</kbd> + <kbd>Z</kbd> — Undo; <kbd>Ctrl</kbd> + <kbd>Y</kbd> or <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> — Redo (use Command on Mac)</li></ul><h2>Menus</h2><ul><li><kbd>Escape</kbd> — Close the Help or themed context menu</li><li>Arrow keys, Home and End — Navigate the themed context menu</li><li><kbd>Shift</kbd> + right-click — Use the browser’s normal menu</li></ul><p>These are website shortcuts, not Minecraft keybinds. Browser and device shortcuts may differ.</p></section></main>` }));

// ---------- skin eye editor ----------
// the two default skins are embedded in the page, so the editor needs no extra requests
const skinData = (p) => "data:image/png;base64," + fs.readFileSync(path.join(root, "assets/minecraft/textures/entity/player", p)).toString("base64");
fs.copyFileSync(path.join(here, "editor.js"), path.join(out, "editor.js"));
fs.copyFileSync(path.join(here, "mod-eye-tools.js"), path.join(out, "mod-eye-tools.js"));
fs.copyFileSync(path.join(here, "glowing-eyes-downloads.js"), path.join(out, "glowing-eyes-downloads.js"));
fs.copyFileSync(path.join(here, "eye-detect.js"), path.join(out, "eye-detect.js"));
fs.copyFileSync(path.join(here, "paint.js"), path.join(out, "paint.js"));
fs.copyFileSync(path.join(here, "render.js"), path.join(out, "render.js"));
fs.copyFileSync(path.join(here, "pfp.js"), path.join(out, "pfp.js"));
fs.copyFileSync(path.join(here, "project-guard.js"), path.join(out, "project-guard.js"));
fs.copyFileSync(path.join(here, "creator.js"), path.join(out, "creator.js"));
fs.copyFileSync(path.join(here, "pose.js"), path.join(out, "pose.js"));
fs.copyFileSync(path.join(here, "pfp-studio.js"), path.join(out, "pfp-studio.js"));
fs.copyFileSync(path.join(here, "banner-studio.js"), path.join(out, "banner-studio.js"));
fs.copyFileSync(path.join(here, "highlights.js"), path.join(out, "highlights.js"));
fs.copyFileSync(path.join(here, "pfp-3d.js"), path.join(out, "pfp-3d.js"));
fs.copyFileSync(path.join(here, "painter-dummy.png"), path.join(out, "render-dummy.png"));
fs.copyFileSync(path.join(here, "pfp-default-skin.png"), path.join(out, "pfp-default-skin.png"));
fs.copyFileSync(path.join(here, "backdrop.js"), path.join(out, "backdrop.js"));
fs.copyFileSync(path.join(here, "player.js"), path.join(out, "player.js"));
await bundle({ entryPoints: [path.join(here, "owner-profiles.js")], outfile: path.join(out, "owner-profiles.bundle.js"), bundle: true, minify: true, format: "iife", target: "es2020" });
fs.copyFileSync(path.join(here, "studio.js"), path.join(out, "studio.js"));
fs.copyFileSync(path.join(here, "ui.js"), path.join(out, "ui.js"));
fs.copyFileSync(path.join(here, "title.js"), path.join(out, "title.js"));
fs.copyFileSync(path.join(here, "cape.js"), path.join(out, "cape.js"));
await bundle({ entryPoints: [path.join(here, "cape-preview.js")], outfile: path.join(out, "cape-preview.bundle.js"), bundle: true, minify: true, format: "iife", target: "es2020" });
fs.copyFileSync(path.join(here, "node_modules/jszip/dist/jszip.min.js"), path.join(out, "jszip.min.js"));
// 3D preview library (skinview3d, MIT licence), served from this site
fs.copyFileSync(path.join(here, "node_modules/skinview3d/bundles/skinview3d.bundle.js"), path.join(out, "skinview3d.bundle.js"));
// 2.0 tools live in the same editor and share its skin, preview, and download.
fs.copyFileSync(path.join(here, "just-expressions-editor.js"), path.join(out, "just-expressions-editor.js"));
fs.copyFileSync(path.join(here, "je-thumbnails.js"), path.join(out, "je-thumbnails.js"));
const jeEditorBody = `<div class="je-editor" id="je-editor" hidden>
<p class="je-hint je-brief">2.0 in-game compatibility is unverified. Keep a backup.</p>
<div class="je-layout"><div class="je-controls">
<h4>Automatic eye markers</h4><label for="je-eye-shape">Eye shape</label><select id="je-eye-shape"><option value="keep">Do not change</option><option value="standard">Standard 2×1</option><option value="derp">Derp 2×1</option><option value="far">Far-set 2×1</option><option value="far-derp">Far-set derp 2×1</option><option value="square">Square 2×2</option><option value="square-far">Far-set square 2×2</option><option value="wide">Wide 3×1</option><option value="flat">Flat 3×1</option><option value="toon">Toon 2×3</option><option value="rectangle">Rectangle 3×2</option><option value="big">Big 3×2</option><option value="curious">Curious 2×2</option><option value="cyclops">Cyclops 2×4</option><option value="lateral">Lateral 2×1</option><option value="single-big">Single eye — big pupil</option><option value="single-small">Single eye — small pupil</option><option value="dots-close">Close-set dots 1×1</option><option value="dots-far">Far-set dots 1×1</option><option value="short-close">Close-set short 1×2</option><option value="short-far">Far-set short 1×2</option><option value="long-close">Close-set long 1×3</option><option value="long-far">Far-set long 1×3</option></select>
<div id="je-standard-options"><label for="je-eye-position">Position on the face</label><select id="je-eye-position"><option value="upper">Upper middle</option><option value="lower">Lower middle</option><option value="top">Top</option><option value="bottom">Bottom</option><option value="super">Super top (1-high eyes)</option></select></div>
<div id="je-toon-options" hidden><label for="je-toon-position">Toon position</label><select id="je-toon-position"><option value="bottom">Bottom</option><option value="mid">Middle</option><option value="top">Top</option></select></div>
<div id="je-curious-options" hidden><label for="je-curious-position">Curious / cyclops position</label><select id="je-curious-position"><option value="bottom">Bottom</option><option value="top">Top</option></select></div>
<div id="je-dot-options" hidden><label for="je-dot-position">Dots / short / long: bottom eye row</label><select id="je-dot-position"><option value="6">Bottom (row 6)</option><option value="5">Row 5</option><option value="4">Row 4</option><option value="3">Row 3</option><option value="2">Row 2</option><option value="1">Top (row 1, dots only)</option></select><p class="je-hint">These eyes require a Universal Mask. Short and long markers store one colour per eye, copied from the bottom pixel; use a single colour per eye.</p></div>
<div class="je-color-action"><div class="je-color-choice"><label for="je-eye-white">Eye white</label><input id="je-eye-white" type="color" value="#ffffff"></div><div class="je-color-choice"><label for="je-eye-pupil">Pupil / eye</label><input id="je-eye-pupil" type="color" value="#383838"></div></div>
<p class="je-hint je-brief">Selections paint the face and markers. Conflicting selected features may move to a compatible position. Detectable original eyes are replaced using an approximate skin colour; check the result. Overlapping outer-layer pixels are cleared. Undo restores them.</p>
<h4>Eyebrows and mouth</h4><label for="je-brow">Eyebrows</label><select id="je-brow"><option value="keep">Do not change</option><option value="regular-top">Regular — top</option><option value="regular-upper">Regular — upper middle</option><option value="regular-lower">Regular — lower middle</option><option value="regular-bottom">Regular — bottom</option><option value="regular-super">Regular — super top</option><option value="layer-top">Second layer — top</option><option value="layer-upper">Second layer — upper middle</option><option value="layer-lower">Second layer — lower middle</option><option value="layer-bottom">Second layer — bottom</option></select>
<div class="je-color-action"><div class="je-color-choice"><label for="je-brow-color">Colour</label><input id="je-brow-color" type="color" value="#463124" aria-label="Eyebrow colour"></div></div>
<label for="je-mouth">Mouth</label><select id="je-mouth"><option value="keep">Do not change</option><option value="top-long">Top — long</option><option value="top-short">Top — short</option><option value="bottom-long">Bottom — long</option><option value="bottom-short">Bottom — short</option></select>
<div class="je-color-action"><div class="je-color-choice"><label for="je-mouth-color">Colour</label><input id="je-mouth-color" type="color" value="#c4826a" aria-label="Mouth colour"></div></div>
<p class="je-hint je-brief">Eyebrows and mouths require a Universal Mask.</p>
<label class="pickb wide"><input type="checkbox" id="je-mask-toggle" checked><span><b>Hide selected features on mask</b><small>Selecting a brow, mouth, or dots / short / long eyes enables hiding. Review the mask; Undo restores replaced pixels.</small></span></label>
<div class="je-buttons"><button type="button" class="btn ghost" id="je-undo" disabled>Undo</button><button type="button" class="btn ghost" id="je-reset" disabled>Reset 2.0 session</button></div>
<p id="je-status" role="status" aria-live="polite">Select a skin above to begin.</p>
<details class="je-details" id="je-help"><summary>How presets and masks work</summary><div class="je-details-content">
<p>Presets paint the chosen features on the skin and generate marker pixels at their guide locations; some markers are outside the top-left corner. Eye and pupil colours can be changed above. Eyelid pixels are sampled from your skin. Rectangle and big use face rows 4–5; far-set square uses rows 3–4. Lateral eyes sample the side-head textures at row 2. Far-set square, cyclops and single-eye markers may affect slim arm textures.</p>
<p>Presets automatically update the mask and can replace its existing pixels. Undo restores the previous skin. Do not change restores the pixels from before that feature was chosen. Other selected features are preserved; their positions may adjust to avoid overlap. Mask hiding uses selected preset positions, not feature detection. Sampling approximates shading and can pick up hair or other features; use a solid colour if needed. Check and edit the mask, including eyes and eyelashes. The face and overlapping outer-layer pixels are changed; use Undo to restore them.</p>
</div></details>
<details class="je-details" id="je-pixel-tools"><summary>Advanced / Manual pixel tools</summary><div class="je-details-content je-extra-controls">
<h4>Colours</h4>
<p class="je-hint">These controls match the colours above. Changes apply to the selected preset and downloaded skin. With Do not change selected, the colour is kept for a future preset without changing the skin.</p>
<div class="je-color-action"><div class="je-color-choice"><label for="je-advanced-eye-white">Eye white</label><input id="je-advanced-eye-white" type="color" value="#ffffff"></div><div class="je-color-choice"><label for="je-advanced-eye-pupil">Pupil / eye</label><input id="je-advanced-eye-pupil" type="color" value="#383838"></div></div>
<div class="je-color-action"><div class="je-color-choice"><label for="je-advanced-brow-color">Eyebrows</label><input id="je-advanced-brow-color" type="color" value="#463124"></div><div class="je-color-choice"><label for="je-advanced-mouth-color">Mouth</label><input id="je-advanced-mouth-color" type="color" value="#c4826a"></div></div>
<p class="je-hint">Automatic masks replace the mask area. Sampling can pick up hair; review and use Undo if needed.</p>
<label><input id="je-mask-dots" type="checkbox"> Hide selected dots / short / long eyes on mask</label>
<label for="je-mask-mode">Mask fill</label><select id="je-mask-mode"><option value="sample">Sample adjacent pixels on each row</option><option value="solid">Use a solid colour</option></select>
<label for="je-mask-color">Solid colour / transparent-sample fallback</label><input id="je-mask-color" type="color" value="#c4826a">
<button type="button" class="btn ghost" id="je-copy-mask" disabled>Regenerate Universal Mask</button>

<label for="je-guide">Guide</label><select id="je-guide">${jeGuides.map(([label]) => `<option value="${jeSlug(label)}">${esc(label)}</option>`).join("")}</select>
<a class="btn ghost" id="je-guide-link" href="../guides/just-expressions/${jeSlug(jeGuides[0][0])}/" target="_blank" rel="noopener noreferrer">${ICON.book} Open selected guide</a>
<label for="je-view">Skin area</label><select id="je-view"><option value="full">Whole skin (64×64)</option><option value="face">Face (8×8)</option><option value="top-left">Top-left (8×8)</option><option value="top-right">Top-right (8×8)</option></select>
<label for="je-color">Paint colour</label><input id="je-color" type="color" value="#ffffff">
<div class="je-buttons" role="group" aria-label="Drawing tool"><button type="button" class="btn" data-je-tool="brush" aria-pressed="true">Paint</button><button type="button" class="btn ghost" data-je-tool="eraser" aria-pressed="false">Erase</button><button type="button" class="btn ghost" data-je-tool="picker" aria-pressed="false">Pick colour</button></div>
<div class="je-workspace"><h4>Skin pixels</h4><p>Click or drag to paint one pixel at a time. Use Pick colour to sample the skin. The coordinates are PNG pixels, starting at 0.</p><div class="je-canvas-wrap"><canvas id="je-canvas" width="64" height="64" aria-label="Skin pixel editor"></canvas><div class="je-grid" aria-hidden="true"></div></div><p id="je-coords" aria-live="polite">Move over the skin to see coordinates.</p><h3>Face preview</h3><canvas id="je-face" width="8" height="8" aria-label="Flat face preview"></canvas><p class="je-hint">The preview shows the flat face, not an animated in-game model. Guides open in a new tab so your edits stay here.</p></div></div></details></div></div></div>`;

// Download UI lives on the homepage; editor and mod pages link here.
const glowDownloadsSection = `<section class="text-card glow-downloads" id="glowing-eyes-downloads" aria-labelledby="glow-download-title" data-experimental-builds="${esc(JSON.stringify(glowExperimental))}" data-pinned-builds="${esc(JSON.stringify(glowRelease.artifacts))}">
  <h2 id="glow-download-title">Download Glowing Eyes</h2>
  <p><strong>Skin Eye Editor integration build ${esc(glowRelease.integrationBuild)}.</strong> The separate upstream mod is <strong>Glowing Eyes ${esc(glowRelease.modVersion)}</strong> for <strong>Minecraft Java ${esc(glowRelease.minecraftVersion)}</strong>. Official files are hosted by Modrinth, not built or hosted by Fresh Moves Fix. The unofficial experimental builds below are separate.</p>
  <p>Choose a Minecraft version and platform, then download a matching official or separately labeled experimental build. Your browser requests official releases from Modrinth; your skin and presets are not sent.</p>
  <aside class="glow-experimental" aria-labelledby="glow-experimental-title">
    <h3 id="glow-experimental-title">Unofficial experimental builds</h3>
    <p><strong>Fabric:</strong> Minecraft 1.20.5 and 1.20.6; 26.1, 26.1.1, 26.1.2, 26.2 and 26.3. <strong>NeoForge:</strong> Minecraft 26.1, 26.1.1, 26.1.2, 26.2 and 26.3. These unofficial builds passed compilation and basic metadata checks, but have not been tested in Minecraft. The ports are unfinished; back up your files. Choose a version and platform below to find each build.</p>
    <p>Choose your Minecraft version and platform below, then download the JAR directly. Install the matching loader and dependencies. Quilt and Forge builds, and NeoForge for 1.20.5/1.20.6, are not yet available from this project.</p>
    <p><a href="../downloads/glowing-eyes/glowing-eyes-experimental-source.zip" download>Download experimental source and licenses</a> (LGPL-3.0-or-later).</p>
  </aside>
  <div class="glow-version-filters" id="glow-version-filters" data-project-game-versions="${esc(JSON.stringify(allCardVersions.map(v => v.mc)))}" hidden>
    <div class="glow-menu-field"><span id="glow-game-label">Game version</span><select id="glow-game-version" aria-labelledby="glow-game-label"><option value="">Choose game version</option></select></div>
    <div class="glow-menu-field"><span id="glow-loader-label">Platform</span><select id="glow-loader" aria-labelledby="glow-loader-label"><option value="">Choose platform</option><option value="fabric">Fabric</option><option value="quilt">Quilt</option><option value="neoforge">NeoForge</option><option value="forge">Forge</option></select></div>
    <div class="glow-menu-field" id="glow-build-label" hidden><span id="glow-build-name">Matching build</span><select id="glow-build" aria-labelledby="glow-build-name"></select></div>
  </div>
  <p id="glow-versions-status" role="status" aria-live="polite">Loading the Modrinth version list…</p>
  <p id="glow-build-info" aria-live="polite" hidden></p>
  <p><a class="btn" id="glow-download-selected" hidden>Download JAR</a> <a id="glow-selected-details" rel="noopener noreferrer" hidden>Official version details</a></p>
  <button type="button" class="btn ghost" id="glow-versions-retry" hidden>Retry version list</button>
  <noscript><p>JavaScript is needed for the download menu. Official pinned 1.21.11 downloads:</p>${glowRelease.artifacts.map(a => `<p><a href="${esc(a.url)}" rel="noopener noreferrer">${esc(a.loader)} JAR</a> · <a href="${esc(a.versionPage)}" rel="noopener noreferrer">Official version page</a></p>`).join("")}</noscript>
  <div class="glow-help-card" aria-labelledby="glow-install-title">
    <h3 id="glow-install-title">Installation and requirements</h3>
    <p>Choose the JAR matching your loader and Minecraft version. Put it in your Minecraft <code>mods</code> folder. For Minecraft 1.21.11, Fabric / Quilt needs <a href="https://modrinth.com/mod/fabric-api" rel="noopener noreferrer">Fabric API</a> and Java 21 or newer.</p>
    <p>Requirements and preset formats for older releases can differ; check the official version page. These are separate third-party mods and have not been tested in-game by this project. For multiplayer, follow the upstream requirements.</p>
    <p>These links do not install the mod or change your skin or presets.</p>
    <p class="glow-help-links"><a href="${esc(glowRelease.project)}" rel="noopener noreferrer">Modrinth project</a><a href="${esc(glowRelease.source)}" rel="noopener noreferrer">Source used for format research</a></p>
  </div>
  <details class="glow-checksums"><summary>SHA-512 checksums for the pinned 1.21.11 files</summary><div class="glow-checksums-content"><p>Published by Modrinth; the files were not downloaded or independently verified in this build environment.</p>${glowRelease.artifacts.map(a => `<p><b>${esc(a.loader)}</b><br><code>${esc(a.sha512)}</code></p>`).join("")}</div></details>
</section>`;

write("editor/index.html", page({
  title: "Skin eye editor - Fresh Moves Fix",
  active: "editor",
  description: "Edit skins for Fresh Moves and Just Expressions, and prepare Glowing Eyes presets and Reactions settings.",
  depth: 1,
  body: `<div class="wrap editor-workspace-wrap"><article class="editor eye-workspace">
<h1>${ICON.eye} Skin eye editor</h1>


<div class="ed workspace-layout" id="eye-main-layout">
  <div class="ed-col">
  <section class="panel ecard">
    <h3 class="ehead"><canvas id="skinicon" class="tool-img" width="8" height="8" style="background-image:url(../icon-skin.png)" aria-hidden="true"></canvas><span><b>1. Skin</b><small>Load your skin or start from Steve, Alex or a dummy</small></span></h3>
    <label class="drop" id="drop">
      <input type="file" id="file" accept="image/png" class="vh">
      <span class="drop-ic">${ICON.up}</span>
      <span><b>Choose your skin file</b><br><small id="filename">or drop the .png here</small></span>
    </label>
    <p class="elabel">Or start from a default skin</p>
    <div class="pick">
      <button type="button" class="pickb" id="steve" data-name="Steve" data-type="2x1" data-pos="upper" data-skin="${skinData("wide/steve.png")}"><img src="../icon-skin.png" alt="" width="36" height="36"><span><b>Steve</b><small>Default skin</small></span></button>
      <button type="button" class="pickb" data-name="Alex" data-type="2x1" data-pos="upper" data-skin="${skinData("slim/alex.png")}"><img src="../icon-alex.png" alt="" width="36" height="36"><span><b>Alex</b><small>Default skin</small></span></button>
      <button type="button" class="pickb" data-name="Dummy (custom skin)" data-skin="${"data:image/png;base64," + fs.readFileSync(path.join(here, "painter-dummy.png")).toString("base64")}"><img src="../icon-painter-dummy.png" alt="" width="36" height="36"><span><b>Dummy</b><small>Custom skin</small></span></button>
    </div>
    <div id="fmf-format-controls"><p class="elabel">Format</p>
    <div class="pick">
      <label class="pickb"><input type="radio" name="fmt" id="fmtwide" value="default" checked><span><b>Steve</b><small>Wide arms</small></span></label>
      <label class="pickb"><input type="radio" name="fmt" id="fmtslim" value="slim"><span><b>Alex</b><small>Slim arms</small></span></label>
    </div>
    <p class="ehint">${ICON.info} The format is guessed from the skin when you load it. If you pick the other one, the arms in the saved file are changed to fit it (Steve = 4 pixels wide, Alex = 3).</p></div>

  </section>
  <section class="panel ecard" id="fmf-eye-controls">
    <h3 class="ehead"><span class="tool-ic">${ICON.eye}</span><span><b>2. Eyes</b><small>Shape and place of the eyes, eyebrows, eyelashes, mouth</small></span></h3>
    <div class="eye-mode-control"><label for="eye-editor-mode"><b>Resource pack / editor mode</b></label><select id="eye-editor-mode"><option value="fresh-moves">Fresh Moves 1.x</option><option value="just-expressions">Just Expressions 2.0</option><option value="mod-tools">Glowing Eyes / Reactions only</option></select><p id="eye-mode-note" role="status">Switching keeps your skin. Presets may overwrite overlapping markers.</p><div id="fmf-unlock-notice" hidden><p>1.x editing is paused to protect your current skin pixels. Enabling it can replace overlapping markers and face pixels; download a backup first.</p><button type="button" class="btn" id="fmf-unlock">Enable 1.x editing</button></div></div>
    <p id="mod-mode-note" hidden>Mods-only mode keeps your current skin unchanged. Use the separate tools below; their settings are not stored in the skin PNG.</p>
    <div class="eye-mod-shortcuts" aria-label="Extra mod tools">
      <span>Extra mod tools · separate from the skin PNG</span>
      <a href="#glow-card" data-open-mod-card="glow-card">Glowing Eyes <small>Glow preset</small></a>
      <a href="#reactions-card" data-open-mod-card="reactions-card">Reactions <small>Eye settings</small></a>
    </div>
    <div id="fmf-eye-options">
    <div class="eye-guide-links" aria-label="Eye and eyebrow guides">
      <a class="btn ghost" href="../guides/#eye-and-eyebrow-types">${ICON.book} Eye and eyebrow types</a>
      <a class="btn ghost" href="../guides/#just-expressions-guides">${ICON.book} Just Expressions 2.0 guides</a>
    </div>
    <p class="elabel">Quick choice</p>
    <p class="row"><button type="button" class="btn ghost" id="eyeboy">Boy eyes</button> <button type="button" class="btn ghost" id="eyegirl">Girl eyes</button></p>
    <div class="ehint eye-tip">${ICON.info} <div><b>Choose a starting look</b><p>Boy: smaller eyes with eyebrows. Girl: larger eyes with eyelashes. You can adjust the colours in the next card.</p></div></div>
    <div class="eye-advanced-controls">
    <p><label>Eye shape
      <select id="type"></select></label></p>
    <p><label>Position on the face
      <select id="pos"></select></label></p>
    <p><label>Eyebrows
      <select id="brow">
        <option value="keep">Do not change</option>
        <option value="none">No moving eyebrows</option>
        <option value="f2">Top (row 3 of the face, above the eyes)</option>
        <option value="f3">Upper middle (row 4, above the eyes)</option>
        <option value="f4">Lower middle (row 5, above the eyes)</option>
        <option value="f5">Bottom (row 6, above the eyes)</option>
        <option value="h2">On the hat layer, top (above the eyes)</option>
        <option value="h3">On the hat layer, upper middle (above the eyes)</option>
        <option value="h4">On the hat layer, lower middle (above the eyes)</option>
        <option value="h5">On the hat layer, bottom (above the eyes)</option>
        <option value="villager">Villager (one long eyebrow, above the eyes)</option>
      </select></label></p>
    <p class="ehint" id="brow-fit-note" role="status" aria-live="polite"></p>
    </div>
    <p><label>Mouth
      <select id="mouth">
        <option value="keep">Do not change</option>
        <option value="boy">Boy mouth (small, brown, under the eyes)</option>
        <option value="girl">Girl mouth (small, pink, under the eyes)</option>
        <option value="wide">Wide mouth (under the eyes)</option>
        <option value="beard">Mouth with beard (like Steve, under the eyes)</option>
        <option value="none">No mouth (plain skin, under the eyes)</option>
      </select></label></p>
    <p class="ehint" id="mouth-fit-note" role="status" aria-live="polite"></p>
    <label class="pickb wide" id="lashwrap"><input type="checkbox" id="lash"><span><b>Eyelashes</b><small>Only with the eye shape "2 wide, 2 tall" at the position "Bottom".</small></span></label>
    <div class="ehint eye-tip">${ICON.info} <div><b>Eyebrows and eyelashes</b><p>The previews approximate eyebrows and eyelashes. Their in-game appearance has not been tested.</p></div></div>
    <div class="ehint eye-tip">${ICON.info} <div><b>About the mouth</b><p>With pack 3.1-fix6 or newer, the mouth is intended to open when hurt, cheering or waving. In 3.1-fix7 or newer, look forward and double-tap sneak to toggle the talking animation. This is not voice-controlled and has not been tested in-game.</p><p>The mouth is below the eyes; if they are at the bottom there may not be room. The beard uses the eyebrow colour.</p></div></div>

    </div>
    ${jeEditorBody}
  </section>
  </div>
  <div class="ed-col workspace-side" id="fmf-colour-controls">
  <section class="panel ecard">
    <h3 class="ehead"><span class="tool-ic">${ICON.brush}</span><span><b>3. Colours</b><small>Eyelid, eyes, eyebrows, eyelashes and mouth</small></span></h3>
    <p class="row"><label>Eyelid <input type="hidden" id="lid" value="#9b6349"><button type="button" class="sw" data-for="lid" aria-label="Choose colour"></button></label></p>
    <p class="row">
      <label id="whitewrap">Eye white <input type="hidden" id="white" value="#ffffff"><button type="button" class="sw" data-for="white" aria-label="Choose colour"></button></label>
      <label><span id="pupilname">Pupil</span> <input type="hidden" id="pupil" value="#523d89"><button type="button" class="sw" data-for="pupil" aria-label="Choose colour"></button></label>
    </p>
    <p class="row">
      <label id="browwrap">Eyebrows <input type="hidden" id="browcol" value="#3a2616"><button type="button" class="sw" data-for="browcol" aria-label="Choose colour"></button></label>
      <label id="mouthwrap">Mouth <input type="hidden" id="mouthcol" value="#c4826a"><button type="button" class="sw" data-for="mouthcol" aria-label="Choose colour"></button></label>
      <label id="lashcolwrap">Eyelashes <input type="hidden" id="lashcol" value="#1c1c1c"><button type="button" class="sw" data-for="lashcol" aria-label="Choose colour"></button></label>
    </p>
    <label class="pickb wide"><input type="checkbox" id="custom" checked><span><b>Draw the eyes on the face</b><small>On: the old eyes are removed and the new ones are drawn in these colours. Off: the face is not changed and the eyes already drawn on your skin are used.</small></span></label>

    <div class="picker" id="picker" hidden>
      <div class="pk-head"><b id="pk-title">Colour</b><button type="button" id="pk-close" aria-label="Close">${ICON.close}</button></div>
      <canvas id="pk-sv" width="220" height="130"></canvas>
      <input type="range" id="pk-hue" min="0" max="360" value="0" aria-label="Hue">
      <div class="pk-row"><span class="pk-now" id="pk-now"></span><input type="text" id="pk-hex" maxlength="7" spellcheck="false" aria-label="Hex colour"></div>
      <small>From your skin's face</small>
      <div class="pk-sws" id="pk-skin"></div>
      <small>Basic colours</small>
      <div class="pk-sws" id="pk-basic"></div>
    </div>

  </section>
  </div>

  <div class="ed-col workspace-preview">
  <section class="panel ecard">
    <div class="eye-preview-heading">
      <h3 class="ehead"><span class="tool-ic">${ICON.box}</span><span><b>3D preview</b><small>Drag to turn, scroll to zoom</small></span></h3>
      <button type="button" class="btn" id="save" disabled>${ICON.down} Download skin</button>
    </div>
    <p class="statline"><a id="status" class="status" href="#" target="_blank" rel="noopener" title="Open the skin picture in a new tab"></a></p>
    ${backdropControls}
    <div id="wrap3d">
      <canvas id="view3d" width="420" height="520"></canvas>
      <p class="row ctl">
        <label>Emote <select id="anim">
          <option value="idle" selected>Standing</option>
          <option value="walk">Walking</option>
          <option value="run">Running</option>
          <option value="wave">Waving</option>
          <option value="cheer">Cheer</option>
          <option value="dance">Dance</option>
          <option value="jacks">Jumping jacks</option>
          <option value="clap">Clap</option>
          <option value="dab">Dab</option>
          <option value="sit">Sit</option>
          <option value="look">Look around</option>
          <option value="tpose">T-pose</option>
        </select></label>
        <button type="button" class="btn ghost" id="play3d" aria-pressed="false" title="Stop or start the movement">Pause</button>
        <label title="Simulate blinking and eye movement in the website preview"><input type="checkbox" id="eyes3d"> Simulate blinking and eye movement</label>
        <label><input type="checkbox" id="spin"> Spin</label>
        <label title="Shows or hides the second skin layer (hat, jacket, sleeves)"><input type="checkbox" id="outer3d" checked> Show the outer layer</label>
        <label title="Shows the second skin layer (hat, jacket, sleeves) as little 3D blocks, like the 3D Skin Layers mod"><input type="checkbox" id="layers3d"> 3D skin layers</label>
        <label>Zoom <input type="range" id="zoom" min="0.6" max="2.4" step="0.05" value="0.75"></label>
        <button type="button" class="btn ghost" id="fit3d">Fit full body</button>
      </p>
      <p class="ehint">${ICON.info} Drag to turn the model, scroll to zoom. The optional eye movement is a simplified website simulation, not the resource pack’s actual animation. Test the downloaded skin in-game.</p>
    </div>
    <div class="why3d" id="why3d" hidden>
      <p>${ICON.info} <span id="why3dtext"></span></p>
      <p><span id="why3dmore">You can still edit and download your skin; only the turning model is missing.</span> <a href="https://get.webgl.org" target="_blank" rel="noopener">Test 3D in this browser</a></p>
      <button type="button" class="btn" id="retry3d">Try again</button>
    </div>
    <p class="statline"><a id="msg3d" class="status" href="#" target="_blank" rel="noopener" title="Open a picture of the 3D preview in a new tab"></a></p>
  </section>
  <section class="panel ecard eye-skin-details" aria-label="Skin details">
    <div class="eye-skin-section eye-face-card">
      <h3 class="ehead"><span class="tool-ic">${ICON.smile}</span><span><b>Face</b><small>How the eyes look on the skin</small></span></h3>
      <canvas id="face" width="256" height="256"></canvas>
    </div>
    <div class="eye-skin-section eye-pixels-card">
      <h3 class="ehead"><span class="tool-ic">${ICON.grid}</span><span><b>Added pixels</b><small id="eye-pixels-caption">Top-left corner of the skin file</small></span></h3>
      <canvas id="top" width="480" height="96"></canvas>
    </div>
    <details id="flat" class="ecard eye-skin-section">
      <summary class="ehead"><span class="tool-ic">${ICON.grid}</span><span><b>Whole skin file</b><small>The flat picture that gets downloaded</small></span><span class="chev">${ICON.down}</span></summary>
      <canvas id="full" width="384" height="384"></canvas>
    </details>
  </section>
  </div>
</div>


<section class="text-card mod-eye-tools ed" aria-labelledby="mod-tools-title">
<h2 id="mod-tools-title">Reactions &amp; Glowing Eyes</h2>
<p><a href="../#glowing-eyes-downloads">Download the Glowing Eyes mod on the homepage</a></p>
<p>Use these tools alongside either skin editor mode. These mods use settings separate from your skin PNG; the tools do not add marker pixels or simulate the mods. Fresh Moves and Just Expressions can use overlapping skin pixels, so keep backups when switching. In-game rendering together is not verified.</p>
<p><b>Version check:</b> Official Glowing Eyes 2.1.3 is listed for Minecraft 1.21.11, not 26.3. A separate unofficial experimental Fabric build for 26.3 is linked below, but has not been tested in Minecraft. Use matching mod and loader versions.</p>
<div class="mod-card-list">
<details class="mod-tool-card" id="reactions-card"><summary><span class="mod-card-icon" aria-hidden="true">${ICON.eye}</span><span><b>Reactions</b><small>Eye placement &amp; settings</small></span><span class="mod-card-badge">CONFIG</span></summary><div class="mod-card-body">
<p>Choose a layer and click the top-left pixel of each eye. Use the matching face squares, layers and eye size in Reactions Settings in Minecraft, or import and update an existing Reactions configuration below.</p>
<p class="mod-controls"><label>Skin layer <select id="rx-layer"><option value="base">Base (layer 1)</option><option value="outer">Outer (layer 2)</option></select></label> <label>Place <select id="rx-target"><option value="left">Left Eye</option><option value="right">Right Eye</option></select></label> <label>Width <select id="rx-width"><option>1</option><option selected>2</option><option>3</option></select></label> <label>Height <select id="rx-height"><option selected>1</option><option>2</option><option>3</option></select></label></p>
<div id="rx-grid" class="mod-pixel-grid" aria-label="Reactions face placement"></div><p class="mod-grid-legend">Green: left eye · Blue: right eye · Both outlines: overlap</p><p id="rx-result" role="status"></p>
<p><label>Import your existing <code>config/reactions.json</code> <input type="file" id="rx-import" accept="application/json,.json"></label> <button type="button" class="btn ghost" id="rx-reset-import">Remove imported file</button></p>
<p id="rx-status" role="status">Import an existing configuration to enable export and preserve your other settings.</p><button type="button" class="btn" id="rx-export" disabled>Download updated reactions.json</button>
<p>First back up your existing <code>config/reactions.json</code>. Import it to load its eye settings, then choose positions. Close Minecraft before replacing it with the download. This updates only eye position, size and layer settings, not the PNG; other settings are retained. You can also use the in-game settings instead.</p>
<p>Reactions 0.9.2 for Minecraft 26.3: Fabric or NeoForge, Java 25; Fabric needs Fabric API. Open Reactions Settings via its keybinding in Minecraft Controls. Eye layers can be set separately in the mod. Multiplayer sharing may require its server relay. <a href="https://modrinth.com/mod/playereactions" rel="noopener">Reactions on Modrinth</a></p>
</div></details>
<details class="mod-tool-card" id="glow-card"><summary><span class="mod-card-icon" aria-hidden="true">${ICON.eye}</span><span><b>Glowing Eyes</b><small>Create or edit a glow preset</small></span><span class="mod-card-badge">PRESET</span></summary><div class="mod-card-body">
<p>Pick a skin part, colour and tool, then click pixels to draw a separate glow map. Choose Copy skin pixel to use that pixel’s colour. Selected pixels appear in their glow colour. It is not baked into the downloaded PNG and this is not an in-game glow preview. Your map stays here when you change skins; clear it if needed.</p>
<p class="mod-controls"><label>Skin part <select id="gl-part"><option value="8,8">Head front</option><option value="40,8">Head overlay front</option><option value="0,8">Head left</option><option value="16,8">Head back</option><option value="24,8">Head right</option><option value="8,0">Head top</option><option value="16,0">Head bottom</option><option value="32,8">Head overlay right</option><option value="48,8">Head overlay left</option><option value="56,8">Head overlay back</option><option value="40,0">Head overlay top</option><option value="48,0">Head overlay bottom</option><option value="0,0">Fresh Moves texture 1</option><option value="24,0">Fresh Moves texture 2</option><option value="32,0">Fresh Moves texture 3</option><option value="56,0">Fresh Moves texture 4</option></select></label> <label>Tool <select id="gl-tool"><option value="paint">Draw</option><option value="erase">Erase</option><option value="copy">Copy skin pixel</option><option value="pick">Pick skin colour</option></select></label> <label>Glow colour <input id="gl-color" type="color" value="#ff3333" aria-label="Glow colour" data-backdrop-custom></label></p>
<div id="gl-grid" class="mod-pixel-grid" aria-label="Glowing Eyes preset pixels"></div><p id="gl-count" role="status"></p><p id="gl-feedback" role="status"></p>
<p><button class="btn ghost" type="button" id="gl-undo">Undo glow edit</button> <button class="btn ghost" type="button" id="gl-clear">Clear glow map</button></p>
<p><label>Preset name <input id="gl-name" maxlength="80" value="My glow"></label></p>
<p><label>Optional: import your existing <code>presets.json</code> to keep its presets <input type="file" id="gl-import" accept="application/json,.json"></label></p>
<button type="button" class="btn ghost" id="gl-reset-import">Remove imported file</button>
<p><label>Imported preset <select id="gl-existing" disabled><option value="">Import a file first</option></select></label> <button type="button" class="btn ghost" id="gl-load-existing" disabled>Load as a new draft</button></p>
<p>Loading replaces the current glow map (Undo restores it). Export appends the draft as a new preset; the imported preset remains unchanged. Pixels outside the head parts shown here are preserved but cannot be edited here.</p>
<p id="gl-status" role="status">No file imported: export contains only this new preset.</p><button class="btn" type="button" id="gl-export">Download presets.json</button>
<p><b>Install safely:</b> back up your Minecraft directory’s existing <code>presets.json</code> first. Import it above to append your preset; otherwise the download contains only the new one. Close Minecraft before replacing the file, then start Minecraft, open <code>/eyes</code> or press H, and apply the preset. The mod must be installed; other players need it, and multiplayer sync requires server support. Glowing Eyes 2.1.3 is published for Minecraft 1.21.11, Fabric/Quilt (Fabric API required) and NeoForge. <a href="https://modrinth.com/mod/glowing-eyes" rel="noopener">Glowing Eyes on Modrinth</a></p>
</div></details>
</div></section>


<section class="text-card" id="glowing-eyes-downloads">
  <h2>Glowing Eyes downloads moved</h2>
  <p>The download filters are now on the homepage. <a href="../#glowing-eyes-downloads">Open Glowing Eyes downloads</a>.</p>
</section>

<section class="text-card" id="fmf-testing">
<h2 id="test">${ICON.info} How to test it in the game</h2>
<p>A player confirmed that blinking and moving eyes worked in their game. Results may differ with other skins, eye shapes or versions. Use Minecraft Java Edition; the website preview cannot test the pack for you. Keep a copy of your original skin.</p>
<ol class="steps">
  <li><strong>Make and save your skin.</strong> In card 2 choose the eye shape and position matching your face. If you want a mouth, pick one from the Mouth list. In the 3D preview card, press <b>Download skin</b>.</li>
  <li><strong>Use the skin.</strong> In the Minecraft Launcher open Skins, choose New skin and Browse, then select your downloaded PNG. Choose Wide or Slim to match your skin and select Save &amp; Use.</li>
  <li><strong>Install the mods.</strong> Use a mod loader supported by your Minecraft version, plus matching versions of <a href="https://modrinth.com/mod/entity-model-features" rel="noopener">Entity Model Features (EMF)</a> and <a href="https://modrinth.com/mod/entitytexturefeatures" rel="noopener">Entity Texture Features (ETF)</a>. Put the mod JARs in the <code>mods</code> folder. For Fabric, also install a matching <a href="https://modrinth.com/mod/fabric-api" rel="noopener">Fabric API</a> and launch the Fabric profile. Fabric does not show a Mods button unless you add Mod Menu.</li>
  <li><strong>Install one pack.</strong> <a href="../#download">Download Fresh Moves Fix</a>, put the ZIP in <code>resourcepacks</code> without unzipping it, then enable it in Options → Resource Packs. Choose either the normal pack or Eyes Only, not both. Eyes Only does not have body emotes.</li>
  <li><strong>Check the eyes.</strong> Open a world and press F5 twice to face the camera. Wait for a blink and move around to check the eye animation. Simple eye types only blink.</li>
  <li><strong>Try the mouth (optional).</strong> With a supported mouth skin, try getting hurt. To try the talking switch in pack 3.1-fix7 or newer, look forward and tap sneak twice quickly; repeat to stop. This is not linked to voice chat. Mouth animations and their placement are not tested in-game.</li>
</ol>
<h3>If something is wrong</h3>
<ul>
  <li><strong>Body moves, eyes do not:</strong> check that the downloaded skin is active on your account and that the selected eye shape and position match its face. Reload resources with F3 + T and try again.</li>
  <li><strong>Nothing moves:</strong> check the game version, loader and mod versions, and that the pack is enabled. The Eyes Only pack intentionally leaves body movement unchanged.</li>
  <li><strong>Black eyes:</strong> follow the <a href="../guides/fix-black-eyes/">Fix Black Eyes guide</a>.</li>
  <li><strong>Mouth missing or misplaced:</strong> make sure you selected a mouth in the editor and saved the new skin. The moving mouth only supports face row 7; some eye positions leave no room or place it lower. Its in-game position is untested.</li>
</ul>
</section>

<section class="editor-info-card" id="fmf-info">
<h2>${ICON.info} How it works</h2>
<p>Choose the eye shape and position that match your skin. The editor adds marker pixels to the skin file; the pack reads those pixels to animate the eyes. The green outline in <b>Added pixels</b> shows the eye marker area. Other marker pixels can be elsewhere in the skin.</p>
<ul>
<li><b>2 wide</b> (1, 2 or 3 tall): the eyes sit one pixel in from each side of the face; the pupils move and the eyes blink.</li>
<li><b>Derp</b>: like 2 wide, 1 tall, with cross-eyed pupils.</li>
<li><b>3 wide (enderman)</b>: the eyes touch the sides of the face.</li>
<li><b>Simple</b> (1 wide): no moving pupil; the eyes only blink.</li>
</ul>
<p><b>Eyebrows and mouth:</b> the editor can draw them on the face and add marker pixels for the pack. For a supported mouth in face row 7, the two pixels at x 60–61, y 32 give the open mouth colour. The website preview does not prove the in-game animation works.</p>
<p><b>Keep the face on the first skin layer.</b> The pack animates the first layer only. Eyes or eyebrows painted on the outer layer (the hat layer) stay still in front of the moving eyes, so the editor removes solid outer-layer pixels over the eyes; see-through glass is kept. Do not erase the face of your skin: players without the pack and the mods still see your normal face.</p>
<p>${ICON.ext} Video by Laynce that shows the eye types, eyebrows and eyelashes of the original Fresh Moves pack: <a href="https://www.youtube.com/watch?v=uDccyv7FROs" target="_blank" rel="noopener">The Animation Update</a> (YouTube, not made by us).</p>
<p>The positions of 2 wide 1 tall and 2 wide 2 tall come from the example skins in the pack. The other shapes were worked out from the pack's model file and are less certain; the derp layout is the least certain. Eyebrows and eyelashes were also worked out from the model file and are not tested in the game. Fox eyes are not in the editor (the guide marks them as unfinished); see the <a href="../guides/">guides</a>.</p>
</section>
</article></div>
<script src="../skinview3d.bundle.js"></script>
<script src="../player.js?v=${ver("player.js")}"></script>
<script src="../mod-eye-tools.js?v=${ver("mod-eye-tools.js")}"></script><script src="../eye-detect.js?v=${ver("eye-detect.js")}"></script><script src="../je-thumbnails.js?v=${ver("je-thumbnails.js")}"></script><script src="../just-expressions-editor.js?v=${ver("just-expressions-editor.js")}"></script><script src="../editor.js?v=${ver("editor.js")}"></script>
<script src="../ui.js?v=${ver("ui.js")}"></script>
<script src="../backdrop.js?v=${ver("backdrop.js")}"></script>`,
}));

// Dedicated pages for the third-party mods, using the existing editor lock.
write("glowingeyes/index.html", page({
  title: "Glowing Eyes mod downloads - Fresh Moves Fix", active: "creations", depth: 1,
  description: "Find official Glowing Eyes releases and unofficial experimental builds by Minecraft version and loader.",
  body: `<main class="wrap mod-page" id="main">
    <p><a href="../creations/">${ICON.left} Back to Projects</a></p>
    <h1>Glowing Eyes</h1>
    <p>Glowing Eyes is a separate mod by its original creator. Find downloads on the homepage or use the eye editor to make a separate glow preset.</p>
    <p><a class="btn ghost" href="../editor/#glow-card">${ICON.eye} Open glow preset tool</a></p>
    <section class="text-card" id="glowing-eyes-downloads"><h2>Mod downloads</h2><p>Official releases and experimental builds are now on the homepage.</p><p><a class="btn" href="../#glowing-eyes-downloads">${ICON.down} Open Glowing Eyes downloads</a></p></section>
  </main>`,
}));

write("Reactions/index.html", page({
  title: "Reactions mod - Fresh Moves Fix", active: "creations", depth: 1,
  description: "Find the Reactions Minecraft mod and open the eye placement and settings tool.",
  body: `<main class="wrap mod-page" id="main">
    <p><a href="../creations/">${ICON.left} Back to Projects</a></p>
    <h1>Reactions</h1>
    <section class="text-card"><h2>Reactions mod and eye settings</h2>
      <p>Reactions is a separate Minecraft mod by its original creator. Download it from its official Modrinth page and choose the version that matches your Minecraft version and mod loader.</p>
      <p><a class="btn" href="https://modrinth.com/mod/playereactions" rel="noopener noreferrer">${ICON.down} Get Reactions on Modrinth ${ICON.ext}</a></p>
      <p>Use our eye placement tool to choose eye positions or update an existing Reactions configuration. The tool does not change your skin PNG. Back up your configuration before replacing it.</p>
      <p><a class="btn ghost" href="../editor/#reactions-card">${ICON.eye} Open Reactions eye settings tool</a></p>
    </section>
  </main>`,
}));

// ---------- settings ----------
// ---- Minecraft title: the real Blockbench web app, shown inside the page ----
const BB = "https://web.blockbench.net/?plugins=minecraft_title_generator";
write("title/index.html", page({
  title: "Minecraft title - Fresh Moves Fix",
  active: "title",
  description: "Type a text and download a Minecraft-style block-letter title picture, right in your browser.",
  depth: 1,
  body: `<div class="wrap twide"><article class="editor">
<h1>${ICON.tag} Minecraft title</h1>
<p>Type your text and get a block-letter title picture, in the style of the "Fresh Moves Fix" title. Everything happens in your browser. It works without 3D graphics (WebGL).</p>
<div class="ed paint ted">
  <div class="ed-col">
  <section class="panel ecard">
    <h3 class="ehead"><img class="tool-img" src="../icon-title.png" alt="" width="44" height="44"><span><b>1. Title</b><small>Text, texture, overlay, style and settings</small></span></h3>
    <div class="ttabs" role="tablist">
      <button type="button" role="tab" data-ttab="text">Text</button>
      <button type="button" role="tab" data-ttab="texture">Texture</button>
      <button type="button" role="tab" data-ttab="overlay">Overlay</button>
      <button type="button" role="tab" data-ttab="style">Style</button>
      <button type="button" role="tab" data-ttab="settings">Settings</button>
    </div>
    <div id="tp-text">
    <p class="prow tline"><label>Line 1 <input type="text" id="tt1" class="ttext" maxlength="24" value="MINECRAFT" spellcheck="false"></label> <input type="color" id="tc1" value="#ffffff" aria-label="Colour of line 1"> <label>Type <select id="tk1"><option value="top" selected>Top</option><option value="bottom">Bottom</option><option value="small">Small</option></select></label></p>
    <p class="prow tline"><label>Line 2 <input type="text" id="tt2" class="ttext" maxlength="24" value="HEROBRINE" spellcheck="false"></label> <input type="color" id="tc2" value="#63ff54" aria-label="Colour of line 2"> <label>Type <select id="tk2"><option value="top">Top</option><option value="bottom" selected>Bottom</option><option value="small">Small</option></select></label></p>
    <p class="prow tline"><label>Line 3 <input type="text" id="tt3" class="ttext" maxlength="24" value="JAVA EDITION" spellcheck="false"></label> <input type="color" id="tc3" value="#ffd24a" aria-label="Colour of line 3"> <label>Type <select id="tk3"><option value="top">Top</option><option value="bottom">Bottom</option><option value="small" selected>Small</option></select></label></p>
    <p class="ehint">${ICON.info} <span>Type: <b>Top</b> is the big "Minecraft" text, <b>Bottom</b> is the smaller update text under it, <b>Small</b> is the little edition text. Letters A to Z, numbers and ! ? . - : work. Leave a line empty to skip it.</span></p>
    <p class="elabel">Ready-made</p>
    <p class="prow">
      <button type="button" class="btn ghost" data-title="MINECRAFT|#ffffff|top;HEROBRINE|#63ff54|bottom;JAVA EDITION|#ffd24a|small">Minecraft Herobrine</button>
      <button type="button" class="btn ghost" data-title="FRESH MOVES|#ffffff|top;FIX|#63ff54|top">Fresh Moves Fix</button>
      <button type="button" class="btn ghost" data-title="MY SERVER|#ffd24a|top;SEASON 2|#ffffff|bottom">My Server</button>
    </p>
    </div>
    <div id="tp-texture" hidden>
      <p class="prow"><label>Texture <select id="ttex"><option value="plain" selected>Plain colour</option><option value="stone">Stone</option><option value="bricks">Bricks</option><option value="planks">Planks</option><option value="stripes">Stripes</option><option value="dots">Dots</option><option value="grass">Grass block</option><option value="ore">Diamond ore</option><option value="gold">Gold</option><option value="lava">Lava</option></select></label></p>
      <p class="ehint">${ICON.info} <span>The texture is a pattern drawn on the letters. Plain colour, Stone, Bricks, Planks, Stripes and Dots keep the colour of each line. Grass block, Diamond ore, Gold and Lava bring their own colours. The patterns are our own drawings, not Minecraft's block pictures.</span></p>
    </div>
    <div id="tp-overlay" hidden>
      <p class="prow"><label>Overlay <select id="tover"><option value="none" selected>None</option><option value="down">Fade in towards the bottom</option><option value="up">Fade in towards the top</option><option value="all">Over the whole letter</option></select></label></p>
      <p class="prow" id="tovrow"><span>Colour</span> <input type="color" id="tovc" value="#000000" aria-label="Overlay colour"> <label>Strength <input type="range" id="tovs" min="0" max="100" value="60"></label></p>
      <p class="ehint">${ICON.info} <span>An overlay lays a second colour over the letters, for example black fading in at the bottom, or orange at the top for a sunset look.</span></p>
    </div>
    <div id="tp-style" hidden>
      <p class="prow"><label><input type="checkbox" id="tout" checked> Outline</label></p>
      <p class="prow" id="toutrow"><span>Outline colour</span> <input type="color" id="toutc" value="#14100e" aria-label="Outline colour"> <label>Thickness <select id="toutw"><option value="thin">Thin</option><option value="normal" selected>Normal</option><option value="thick">Thick</option></select></label></p>
      <p class="prow"><label>3D depth <select id="tdepth"><option value="none">Flat</option><option value="normal" selected>Normal</option><option value="deep">Deep</option></select></label>
        <label>Letter spacing <select id="tspace"><option value="tight">Tight</option><option value="normal" selected>Normal</option><option value="wide">Wide</option></select></label></p>
      <p class="prow"><label>Space between lines <input type="range" id="tlines" min="-8" max="24" value="3"></label></p>
    </div>
    <div id="tp-settings" hidden>
      <p class="prow"><label>Size <select id="tsize"><option value="2">Small</option><option value="4" selected>Normal</option><option value="8">Big</option></select></label>
        <label>Lines <select id="talign"><option value="left">Left</option><option value="center" selected>Centre</option><option value="right">Right</option></select></label></p>
      <p class="prow"><label><input type="checkbox" id="tbg"> Background colour</label> <span id="tbgrow"><input type="color" id="tbgc" value="#1d3c2d" aria-label="Background colour"></span></p>
      <p class="prow"><button type="button" class="btn ghost" id="treset">Reset texture, overlay, style and settings</button></p>
    </div>
  </section>
  <section class="panel ecard">
    <h3 class="ehead"><span class="tool-ic">${ICON.down}</span><span><b>2. Save</b><small>A .png picture</small></span></h3>
    <p class="prow"><button type="button" class="btn" id="tsave">${ICON.down} Download title (.png)</button></p>
    <p><small id="tinfo"></small></p>
  </section>
  </div>
  <div class="ed-col">
  <section class="panel ecard">
    <h3 class="ehead"><span class="tool-ic">${ICON.eye}</span><span><b>Preview</b><small>Changes while you type</small></span></h3>
    <div class="ttabs"><button type="button" data-tview="flat">Flat picture</button><button type="button" data-tview="3d">3D view</button></div>
    <div class="tprev" id="tflat"><canvas id="tcanvas" width="16" height="16"></canvas></div>
    <div id="t3dwrap" hidden>
      <div class="tprev t3d"><canvas id="t3d" width="840" height="460"></canvas></div>
      <p class="ehint">${ICON.info} <span>Drag the empty space to turn the title. Drag the red (X), green (Y) or blue (Z) arrow to move it (or only the letter selected in the Outliner). Click a ball of the X, Y, Z cross in the corner to look from that side; the darker balls are the opposite sides. From behind, the text reads mirrored.</span></p>
    </div>
  </section>
  <section class="panel ecard">
    <h3 class="ehead"><span class="tool-ic">${ICON.box}</span><span><b>Transform</b><small>Turn and zoom the 3D view</small></span></h3>
    <p><small>Moving: <b id="tselname">the whole title</b></small></p>
    <p class="prow"><span>Position</span> <label>X <input type="number" id="tpx" class="tlsecs" value="0" step="1"></label> <label>Y <input type="number" id="tpy" class="tlsecs" value="0" step="1"></label> <label>Z <input type="number" id="tpz" class="tlsecs" value="0" step="1"></label> <button type="button" class="btn ghost" id="tcentre">Centre</button></p>
    <p class="prow"><label>Rotation X <input type="range" id="trx" min="-90" max="90" value="12"> <span id="trxv" class="tnum"></span></label></p>
    <p class="prow"><label>Rotation Y <input type="range" id="try" min="-180" max="180" value="-28"> <span id="tryv" class="tnum"></span></label></p>
    <p class="prow"><label>Rotation Z <input type="range" id="trz" min="-180" max="180" value="0"> <span id="trzv" class="tnum"></span></label></p>
    <p class="prow"><label>Zoom <input type="range" id="tzoom" min="40" max="160" value="100"></label></p>
    <p class="prow"><label>Angles <select id="tangle"><option value="12,-28,0" selected>Initial angle</option><option value="90,0,0">Top</option><option value="-90,0,0">Bottom</option><option value="0,0,0">South (front)</option><option value="0,180,0">North (back)</option><option value="0,90,0">East</option><option value="0,-90,0">West</option><option value="26.57,-45,0">Isometric right (2:1)</option><option value="26.57,45,0">Isometric left (2:1)</option><option value="30,-45,0">True isometric right (30°)</option><option value="30,45,0">True isometric left (30°)</option><option value="-24,0,0">Minecraft Title</option></select></label></p>
    <p><small>Size (wide x tall x deep): <span id="tsize3"></span></small></p>
  </section>
  <section class="panel ecard">
    <h3 class="ehead"><span class="tool-ic">${ICON.grid}</span><span><b>Outliner</b><small>Click a letter to select it</small></span></h3>
    <div class="toutl" id="toutl"></div>
    <p class="prow"><button type="button" class="btn ghost" id="thide" disabled>Hide the selected letter</button> <button type="button" class="btn ghost" id="tselnone" disabled>Select the whole title</button></p>
    <p class="ehint">${ICON.info} <span>A selected letter gets a blue frame in the 3D view. The arrows and the Position boxes then move only that letter. Moving single letters shows in the 3D view and in the render, not in the flat picture.</span></p>
  </section>
  <section class="panel ecard">
    <h3 class="ehead"><span class="tool-ic">${ICON.down}</span><span><b>Render</b><small>The 3D view as a clean picture</small></span></h3>
    <p class="prow"><label>Mode <select id="trmode"><option value="normal" selected>Normal</option><option value="square">Square</option><option value="custom">Custom</option><option value="minecraft">Minecraft (1024 x 256)</option></select></label>
      <label id="trsizerow">Size <select id="trsize"><option value="640">SD (640)</option><option value="1280">HD (1280)</option><option value="1024" selected>1K (1024)</option><option value="2048">2K (2048)</option><option value="4096">4K (4096)</option></select></label></p>
    <p class="prow" id="trcustom"><label>Resolution <input type="number" id="trw" class="tlsecs" min="16" max="4096" value="1920"></label> <label>x <input type="number" id="trh" class="tlsecs" min="16" max="4096" value="1080"></label></p>
    <p class="prow"><label><input type="checkbox" id="trbg"> Background colour</label> <span id="trbgc-wrap"><input type="color" id="trbgc" value="#1d3c2d" aria-label="Render background colour"></span> <label><input type="checkbox" id="traa" checked> Antialiasing</label> <label>Padding <input type="number" id="trpad" class="tlsecs" min="0" max="400" value="0"></label></p>
    <div class="tprev"><canvas id="trender" width="16" height="16"></canvas></div>
    <p><small id="trinfo"></small></p>
    <p class="prow"><button type="button" class="btn" id="trsave">${ICON.down} Save render (.png)</button> <button type="button" class="btn ghost" id="trcopy">Copy render</button></p>
    <p><small id="trmsg"></small></p>
  </section>
  </div>
</div>
<section class="text-card">
<h2>${ICON.box} Blockbench</h2>
<p>This is the real <b>Blockbench</b> web app, shown inside this page. Press <b>New</b>, then <b>Minecraft Title</b> to make a title, or <b>Minecraft Skin</b> to paint a skin.</p>
<p><a class="btn" rel="noopener" target="_blank" href="${BB}">${ICON.right} Open Blockbench in a new tab</a>
<a class="btn ghost" rel="noopener" target="_blank" href="${REPO}/blob/main/model.bbmodel">${ICON.down} Our title model (.bbmodel)</a></p>
<p><small>The "Fresh Moves Fix" title on the home page was made this way. Open the model file in Blockbench with File &rarr; Open Model.</small></p>
<div class="note">If the box below stays empty, or "Minecraft Title" is missing from the New list, use the button above. In Blockbench you can also add it by hand: File &rarr; Plugins &rarr; Available &rarr; "Minecraft Title Generator" &rarr; Install. Blockbench is made by JannisX11 and the Title Generator plugin by Ewan Howell; they are not part of Fresh Moves Fix.</div>
</section>
</article></div>
<script src="../title.js?v=${ver("title.js")}"></script>
<script src="../ui.js?v=${ver("ui.js")}"></script>
<div class="wrap"><div class="bb-help" id="bbhelp" hidden>
  <h2>${ICON.info} Blockbench cannot start in this browser</h2>
  <p>Blockbench needs 3D graphics (WebGL), and your browser has it switched off right now. That is why it says "Error creating WebGL context". This is a browser setting on your computer, not a fault of this website, so it has to be switched on there:</p>
  <ol class="steps">
    <li><strong>Restart the browser.</strong> Close every window of it, then open it again.</li>
    <li><strong>Turn on graphics acceleration.</strong> In Chrome: Settings, System, switch on "Use graphics acceleration when available", then press Relaunch. (Edge: Settings, System and performance. Firefox: Settings, General, Performance.)</li>
    <li><strong>Still off in Chrome?</strong> Type <code>chrome://flags/#ignore-gpu-blocklist</code> in the address bar, set it to Enabled, and press Relaunch.</li>
    <li><strong>Update the graphics driver</strong> of your computer, or try another browser (Firefox, Edge).</li>
  </ol>
  <p>Check with <a href="https://get.webgl.org" target="_blank" rel="noopener">get.webgl.org</a>: when you see a spinning cube there, Blockbench will work.</p>
  <p><button type="button" class="btn" id="bbretry">Check again</button> <button type="button" class="btn ghost" id="bbshow">Show Blockbench anyway</button></p>
  <p><small>The <a href="../editor/">Skin eye editor</a> works without 3D graphics: it has its own simple 3D preview.</small></p>
</div></div>
<div class="bb-frame" id="bbframe"><iframe data-src="${BB}" title="Blockbench" allow="clipboard-read; clipboard-write; fullscreen" allowfullscreen></iframe></div>
<script>(function(){
  var help=document.getElementById("bbhelp"), box=document.getElementById("bbframe"), fr=box.querySelector("iframe");
  function hasGL(){ try{ var c=document.createElement("canvas"); var g=c.getContext("webgl2")||c.getContext("webgl"); if(!g) return false; var x=g.getExtension("WEBGL_lose_context"); if(x) x.loseContext(); return true; }catch(e){ return false; } }
  function show(force){ var ok=force||hasGL(); help.hidden=ok&&!force; box.hidden=!ok; if(ok&&!fr.getAttribute("src")) fr.setAttribute("src", fr.getAttribute("data-src")); if(ok&&!force) help.hidden=true; }
  document.getElementById("bbretry").addEventListener("click", function(){ show(false); });
  document.getElementById("bbshow").addEventListener("click", function(){ show(true); });
  show(false);
})()</script>`,
}));

const themeCard = (id, name, pb, pp, pl, pt) => `<label><span class="pv" style="--pb:${pb};--pp:${pp};--pl:${pl};--pt:${pt}"><i><b></b><u></u></i></span><span class="nm"><input type="radio" name="theme" value="${id}"> ${name}</span></label>`;
// ---- Skin Painter 3D (our own; drawn on a 2D canvas, so it also works where WebGL is off) ----
write("paint/index.html", page({
  title: "Skin Painter 3D - Fresh Moves Fix",
  active: "",
  description: "Paint a Minecraft skin on a 3D model or on the flat skin file, right in your browser.",
  depth: 1,
  body: `<div class="wrap editor-workspace-wrap"><article class="editor painter-page">
<div class="painter-intro">
<span class="home-eyebrow">CREATE IN YOUR BROWSER</span>
<h1>${ICON.brush} Skin Painter 3D</h1>
<p>Paint your Minecraft skin pixel by pixel, on the 3D model or on the flat skin file. Everything happens in your browser; the skin is not uploaded anywhere. It works without 3D graphics (WebGL).</p>
</div>

<div class="painter-workspace-bar"><div class="painter-workspace-title"><b>Skin Painter</b><small>64 × 64 skin editor</small></div><div class="painter-view-switch" role="group" aria-label="Painter views"><button type="button" data-pview="3d" aria-pressed="true">${ICON.box} 3D</button><button type="button" data-pview="2d" aria-pressed="false">${ICON.grid} 2D</button></div><button type="button" class="btn" id="psave-top">${ICON.down} Save skin</button><button type="button" class="btn ghost" id="pfile-top" title="Choose or drop a PNG skin file here">${ICON.up} Choose skin file</button><div class="painter-history"><p class="prow"><button type="button" class="btn ghost" id="pundo" title="Ctrl+Z">Undo</button> <button type="button" class="btn ghost" id="predo" title="Ctrl+Y">Redo</button></p></div><a class="btn ghost" href="#painter-file">${ICON.up} Skin file</a></div>
<div class="ed paint workspace-layout">
  <div class="ed-col painter-tools-column">
  <section class="panel ecard painter-tools-card">
    <h3 class="ehead"><img class="tool-img" src="../icon-paint-pixel.svg" alt="" width="44" height="44"><span><b>Tools</b><small>Pick a tool, pick a colour, then click the model</small></span></h3>
    <div class="ptools" id="ptools" role="group" aria-label="Painting tools">
      <button type="button" data-tool="pen" title="Pen (B)">${svg('<path d="M4 18l2-4L16 4l4 4L10 18l-4 2H4zM14 6l4 4M6 14l4 4"/>')}<span>Pen</span></button>
      <button type="button" data-tool="line" title="Draw a straight line on one face">${svg('<path d="M4 20L20 4"/>')}<span>Line</span></button>
      <button type="button" data-tool="gradient" title="Draw a gradient from the primary to the secondary colour on one face">${svg('<path d="M4 4h16v16H4zM8 4v16M12 4v16M16 4v16"/>')}<span>Gradient</span></button>
      <button type="button" data-tool="recolor" title="Replace matching pixels on one face">${svg('<circle cx="12" cy="12" r="8"/><path d="M12 4v16"/>')}<span>Recolour</span></button>
      <button type="button" data-tool="random" title="Paint a random colour on each pixel">${svg('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>')}<span>Random</span></button>
      <button type="button" data-tool="select" title="Select a rectangular area in 2D view">${svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>')}<span>Select (2D)</span></button>
      <button type="button" data-tool="stamp" title="Copy the selected area in 2D view">${svg('<path d="M8 12V9a4 4 0 1 1 8 0v3l3 3v3H5v-3zM5 21h14"/>')}<span>Stamp (2D)</span></button>
      <button type="button" data-tool="hand" title="Rotate the 3D model without painting">${ICON.hand}<span>Rotate</span></button>
      <button type="button" data-tool="erase" title="Eraser (E)">${svg('<path d="M3 15l9-10 8 7-7 8H8zM8 20h13M8 10l8 7"/>')}<span>Eraser</span></button>
      <button type="button" data-tool="fill" title="Fill one side of a body part (G)">${svg('<path d="M4 10l7-7 8 8-7 7zM7 7l8 8M3 20h11M19 15v2h2v2h-3v-2z"/>')}<span>Fill</span></button>
      <button type="button" data-tool="pick" title="Take a colour from the skin (I)">${svg('<path d="M14 4l2-2 6 6-2 2-2-1-8 8-5 1 1-5 8-8zM13 6l5 5M4 20h2"/>')}<span>Take colour</span></button>
      <button type="button" data-tool="light" title="Make pixels lighter (L)">${svg('<path d="M9 3h6v3h3v3h3v6h-3v3h-3v3H9v-3H6v-3H3V9h3V6h3zM12 8v8M8 12h8"/>')}<span>Lighter</span></button>
      <button type="button" data-tool="dark" title="Make pixels darker (D)">${svg('<path d="M9 3h6v3h3v3h3v6h-3v3h-3v3H9v-3H6v-3H3V9h3V6h3zM8 12h8"/>')}<span>Darker</span></button>
      <button type="button" data-tool="tone" title="Paints the colour a little lighter or darker on every pixel, so it looks less flat (T)">${svg('<path d="M3 4h5v5H3zM10 4h5v5h-5zM17 4h4v5h-4zM3 11h5v5H3zM10 11h5v5h-5zM17 11h4v5h-4zM3 18h5v3H3zM10 18h5v3h-5zM17 18h4v3h-4z"/>')}<span>Auto tone</span></button>
    </div>


  </section>
  </div>
  <div class="ed-col workspace-side">
  <section class="panel ecard painter-colour-card">
    <h3 class="ehead"><span class="tool-ic">${ICON.brush}</span><span><b>Colour &amp; layers</b><small>Choose your colours and paint layer</small></span></h3>
    <p class="elabel">Colour</p>
    <p class="prow painter-main-colour"><span class="pnow" id="pnow"></span> <input type="color" id="pcolor" data-inline-picker value="#3b82c4" aria-label="Colour"> <input type="text" id="phex" class="phex" value="#3b82c4" maxlength="7" spellcheck="false" aria-label="Colour code"></p>
    <p class="prow"><label>Secondary colour <input type="color" id="pcolor2" value="#ffffff" aria-label="Secondary colour"></label> <button type="button" class="btn ghost" id="pswap-colours">Swap colours</button></p>
    <p class="elabel">My palette</p><div class="psws" id="pcustompalette" aria-label="Saved colours"></div><p class="prow"><button type="button" class="btn ghost" id="padd-colour">Add current colour</button> <button type="button" class="btn ghost" id="premove-colour">Remove current colour</button></p>
    <p class="elabel">Recent</p>
    <div class="psws" id="precent"></div>
    <p class="elabel">Skin palette</p>
    <div class="psws" id="pskinpalette" aria-label="Colours from the current skin"></div>
    <details class="painter-basic-palette"><summary>More colours</summary>
    <div class="psws" id="ppalette"><button type="button" class="psw" style="background:#000000" title="#000000" data-c="#000000"></button><button type="button" class="psw" style="background:#3f3f3f" title="#3f3f3f" data-c="#3f3f3f"></button><button type="button" class="psw" style="background:#7f7f7f" title="#7f7f7f" data-c="#7f7f7f"></button><button type="button" class="psw" style="background:#bfbfbf" title="#bfbfbf" data-c="#bfbfbf"></button><button type="button" class="psw" style="background:#ffffff" title="#ffffff" data-c="#ffffff"></button><button type="button" class="psw" style="background:#5a3a1e" title="#5a3a1e" data-c="#5a3a1e"></button><button type="button" class="psw" style="background:#8b5a2b" title="#8b5a2b" data-c="#8b5a2b"></button><button type="button" class="psw" style="background:#c68642" title="#c68642" data-c="#c68642"></button><button type="button" class="psw" style="background:#e0ac69" title="#e0ac69" data-c="#e0ac69"></button><button type="button" class="psw" style="background:#f1c27d" title="#f1c27d" data-c="#f1c27d"></button><button type="button" class="psw" style="background:#ffdbac" title="#ffdbac" data-c="#ffdbac"></button><button type="button" class="psw" style="background:#e5534b" title="#e5534b" data-c="#e5534b"></button><button type="button" class="psw" style="background:#ff8c1a" title="#ff8c1a" data-c="#ff8c1a"></button><button type="button" class="psw" style="background:#ffd21a" title="#ffd21a" data-c="#ffd21a"></button><button type="button" class="psw" style="background:#7bc043" title="#7bc043" data-c="#7bc043"></button><button type="button" class="psw" style="background:#2e8b57" title="#2e8b57" data-c="#2e8b57"></button><button type="button" class="psw" style="background:#1fb5a8" title="#1fb5a8" data-c="#1fb5a8"></button><button type="button" class="psw" style="background:#3b82c4" title="#3b82c4" data-c="#3b82c4"></button><button type="button" class="psw" style="background:#2b4fa8" title="#2b4fa8" data-c="#2b4fa8"></button><button type="button" class="psw" style="background:#7a4fd0" title="#7a4fd0" data-c="#7a4fd0"></button><button type="button" class="psw" style="background:#d05fb5" title="#d05fb5" data-c="#d05fb5"></button><button type="button" class="psw" style="background:#ff9ecb" title="#ff9ecb" data-c="#ff9ecb"></button></div>
    </details>
    <p class="elabel">Shades</p>
    <div class="psws" id="pshades" aria-label="Shades of the selected colour"></div>
    <p class="prow"><input type="range" id="palpha" min="5" max="100" step="5" value="100" aria-label="Opacity"> <span class="tnum" id="palphav">100%</span></p>
    <p class="elabel">Paint on</p>
    <div class="painter-layer-choice" role="group" aria-label="Paint layer"><label><input type="radio" name="player" value="0" checked><span>Base</span></label><label><input type="radio" name="player" value="1"><span>Overlay</span></label></div>
    <input type="checkbox" id="pshow" checked hidden tabindex="-1" aria-hidden="true">
    <details class="painter-layer-actions"><summary>Layer actions</summary><p>These actions affect the whole selected layer and can be undone.</p><p class="prow"><button type="button" class="btn ghost" id="pcopy-layer">Copy selected layer to other layer</button><button type="button" class="btn ghost" id="pclear-layer">Clear selected layer</button></p></details>
    <div class="painter-layers">
      <h4>Part visibility</h4>
      <p><small>Show or hide each part in the 3D preview. Hidden parts are dimmed in 2D but are not erased from your skin.</small></p>
      <table><thead><tr><th scope="col">Part</th><th scope="col"><label class="layer-master">Base <input type="checkbox" data-layer-all="0" aria-label="Show all base layer parts" checked></label></th><th scope="col"><label class="layer-master">Outer <input type="checkbox" data-layer-all="1" aria-label="Show all outer layer parts" checked></label></th><th scope="col">Show</th></tr></thead><tbody>
      ${[["head","Head"],["body","Body"],["la","Left arm"],["ra","Right arm"],["ll","Left leg"],["rl","Right leg"]].map(([id,name]) => `<tr><th scope="row">${name}</th><td><label class="layer-eye"><input type="checkbox" data-part="${id}" data-layer="0" aria-label="Show ${name} base layer" checked>${ICON.eye}</label></td><td><label class="layer-eye outer"><input type="checkbox" data-part="${id}" data-layer="1" aria-label="Show ${name} outer layer" checked>${ICON.eye}</label></td><td><input type="checkbox" data-show-part="${id}" aria-label="Show ${name}" checked></td></tr>`).join("")}
      </tbody></table>
    </div>
  </section>
  <section class="panel ecard" id="painter-file">
    <h3 class="ehead"><img class="tool-img" src="../icon-skin.png" alt="" width="44" height="44"><span><b>Skin file</b><small>Load a skin, or start from one of these</small></span></h3>
    <input type="file" id="pfile" accept="image/png" class="vh" tabindex="-1" aria-hidden="true">
    <div class="pick" id="pstart">
      <button type="button" class="pickb" data-name="Steve" data-slim="0" data-skin="${skinData("wide/steve.png")}"><img src="../icon-skin.png" alt="" width="36" height="36"><span><b>Steve</b><small>Default skin</small></span></button>
      <button type="button" class="pickb" data-name="Alex" data-slim="1" data-skin="${skinData("slim/alex.png")}"><img src="../icon-alex.png" alt="" width="36" height="36"><span><b>Alex</b><small>Default skin</small></span></button>
      <button type="button" class="pickb" data-name="Dummy" data-skin="${"data:image/png;base64," + fs.readFileSync(path.join(here, "painter-dummy.png")).toString("base64")}"><img src="../icon-painter-dummy.png" alt="" width="36" height="36"><span><b>Dummy</b><small>Custom skin</small></span></button>
    </div>
    <p class="prow"><label for="pusername">Minecraft username</label> <input id="pusername" type="text" maxlength="16" autocomplete="off" placeholder="Java username"> <button type="button" class="btn ghost" id="pusername-load">Load skin</button></p>
    <p><small>Username lookup sends the name to mc-heads.net. Your current painting is not uploaded.</small></p>
    <p class="elabel">Format</p>
    <div class="pick">
      <label class="pickb"><input type="radio" name="pfmt" id="pfmtwide" value="wide" checked><span><b>Steve</b><small>Wide arms</small></span></label>
      <label class="pickb"><input type="radio" name="pfmt" id="pfmtslim" value="slim"><span><b>Alex</b><small>Slim arms</small></span></label>
    </div>
    <p><small id="pmsg" role="status"></small></p>
  </section>
  </div>
  <div class="ed-col workspace-preview">
  <section class="panel ecard">
    <h3 class="ehead"><span><b id="painter-view-title">3D model</b><small id="painter-view-help">Click the model to paint; right click paints with the second colour. Drag next to the model to turn it. Mouse wheel = zoom.</small></span></h3>
    <div class="painter-brush-controls"><p class="prow"><span>Size</span> <span class="pviews psize"><button type="button" data-psize="1" class="on" aria-pressed="true">1</button><button type="button" data-psize="2" aria-pressed="false">2</button><button type="button" data-psize="3" aria-pressed="false">3</button><button type="button" data-psize="4" aria-pressed="false">4</button></span>
      <label title="Paints the left and the right half of the player at the same time"><input type="checkbox" id="psym"> Symmetry</label>
      <label><input type="checkbox" id="pgrid" checked> Pixel grid</label><button type="button" class="btn ghost" id="pclear">Empty skin</button> <button type="button" class="btn ghost" id="pfit">Fit model</button></p></div>
    ${backdropControls}
    <canvas id="p3d" class="p3d" width="460" height="560"></canvas>
    <div id="p2d-view" hidden><p class="painter-flat-hint">Paint the flat skin file. Select a rectangle, then use Stamp to copy it. Blue outlines are the base layer; orange outlines are the outer layer.</p><p class="prow"><label for="p2d-zoom">2D zoom</label> <input id="p2d-zoom" type="range" min="100" max="500" step="25" value="100"> <output id="p2d-zoom-value" for="p2d-zoom">100%</output></p><div class="painter-flat-viewport"><canvas id="p2d" class="p2d" width="512" height="512"></canvas></div><div class="painter-live-preview"><b>Live 3D preview</b><canvas id="p2d-preview" width="180" height="220" role="img" aria-label="Live 3D skin preview"></canvas></div></div>
    <div id="p3d-controls">
    <div class="pbar" role="group" aria-label="3D model buttons">
      <button type="button" id="pbsneak" data-tip="Sneak" aria-label="Sneak" aria-pressed="false">${svg('<circle cx="9" cy="5" r="2.2"/><path d="M3 21v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 3 1"/><path d="M18 11v9"/><path d="M14.5 17l3.5 3.5 3.5-3.5"/>')}</button>
      <button type="button" id="pblayer" data-tip="Hide outer layer" aria-label="Hide outer layer" aria-pressed="true">${svg('<rect x="3" y="8" width="13" height="13" rx="2"/><path d="M8 8V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-3"/>')}</button>
      <button type="button" id="pbfly" data-tip="Start Flying" aria-label="Start Flying" aria-pressed="false">${svg('<path d="M11 4C7 4 5 7 5 11c0 4 2 7 4 9 1.5-2 2-5 2-8z"/><path d="M13 4c4 0 6 3 6 7 0 4-2 7-4 9-1.5-2-2-5-2-8z"/>')}</button>
      <button type="button" id="pbplay" data-tip="Play" aria-label="Play" aria-pressed="false"><span class="pb-play">${svg('<path d="M7 4.5v15l12-7.5z"/>')}</span><span class="pb-pause">${svg('<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>')}</span></button>
    </div>
    <div class="row ctl">
      <label>Zoom <input type="range" id="pzoom" min="0.5" max="3" step="0.01" value="0.9"></label>
      <label>Pose <select id="ppose"><option value="stand">Standing</option><option value="apart">Arms and legs apart</option></select></label>
    </div>
    <p class="prow painter-cape-controls"><label>Cape <select id="pcape"><option value="none">No cape</option><option value="red">Red and gold</option><option value="leaf">Leaf</option><option value="blossom">Blossom</option><option value="ice">Ice</option><option value="sunset">Sunset</option><option value="checker">Checker</option><option value="night">Night sky</option><option value="star">Gold cross</option><option value="green">Fresh green</option><option value="gem">Blue gem</option><option value="flowers">Pink flowers</option><option value="smile">Green smile</option><option value="file">Your own cape file...</option></select></label>
      <input type="file" id="pcapefile" accept="image/png" hidden> <button type="button" class="btn ghost" id="pcapesave" disabled>Save cape (.png)</button></p>
    </div>
  </section>
  </div>
</div>

<section class="editor-info-card painter-help">
<h2>${ICON.info} How to use it</h2>
<ol class="steps">
<li>Load your skin, or start from Steve, Alex or a Dummy.</li>
<li>Pick a colour and click the model to paint. Hold the mouse button and move to draw a line.</li>
<li>To reach hidden sides (under the arms, between the legs) choose the pose "Arms and legs apart" or untick a body part under "Show".</li>
<li>To paint a hat, jacket or sleeves, choose "Outer layer" under "Paint on".</li>
<li>Press "Save skin". Then, if you want blinking eyes, load that file in the <a href="../editor/">Skin eye editor</a>.</li>
</ol>
<p><small>Keys: B pen, E eraser, G fill, I take colour, L lighter, D darker, Ctrl+Z undo, Ctrl+Y redo.</small></p>
</section>
</article></div>
<script src="../paint.js?v=${ver("paint.js")}"></script>
<script src="../ui.js?v=${ver("ui.js")}"></script>
<script src="../backdrop.js?v=${ver("backdrop.js")}"></script>`,
}));
// ---- shared parts of the "3D Model" and "Animation" pages (studio.js) ----
const MOVE_OPTS = [["idle", "Standing"], ["walk", "Walking"], ["run", "Running"], ["wave", "Waving"], ["cheer", "Cheer"], ["dance", "Dance"], ["jacks", "Jumping jacks"], ["clap", "Clap"], ["dab", "Dab"], ["sit", "Sit"], ["look", "Look around"], ["tpose", "T-pose"]]
  .map(([v, n]) => `<option value="${v}">${n}</option>`).join("");
const fileData = (f) => "data:image/png;base64," + fs.readFileSync(path.join(here, f)).toString("base64");
const studioSkin = `<section class="panel ecard">
    <h3 class="ehead"><img class="tool-img" src="../icon-skin.png" alt="" width="44" height="44"><span><b>1. Skin</b><small>Load your skin, or start from one of these</small></span></h3>
    <label class="drop" id="sdrop">
      <input type="file" id="sfile" accept="image/png" class="vh">
      <span class="drop-ic">${ICON.up}</span>
      <span><b>Choose your skin file</b><br><small>or drop the .png here</small></span>
    </label>
    <div class="pick" id="sstart">
      <button type="button" class="pickb" data-name="Steve" data-slim="0" data-skin="${skinData("wide/steve.png")}"><img src="../icon-skin.png" alt="" width="36" height="36"><span><b>Steve</b><small>Default skin</small></span></button>
      <button type="button" class="pickb" data-name="Alex" data-slim="1" data-skin="${skinData("slim/alex.png")}"><img src="../icon-alex.png" alt="" width="36" height="36"><span><b>Alex</b><small>Default skin</small></span></button>
      <button type="button" class="pickb" data-name="Dummy (custom skin)" data-skin="${fileData("painter-dummy.png")}"><img src="../icon-painter-dummy.png" alt="" width="36" height="36"><span><b>Dummy</b><small>Custom skin</small></span></button>
      <button type="button" class="pickb" id="smine" hidden><img src="../icon-paint-pixel.svg" alt="" width="36" height="36"><span><b>My painting</b><small>From the Skin Painter 3D</small></span></button>
    </div>
    <p class="prow"><label>Format <select id="sformat"><option value="wide">Wide arms (Steve)</option><option value="slim">Slim arms (Alex)</option></select></label></p>
    <p class="prow"><a class="btn ghost" href="../paint/">${ICON.brush} Paint a skin</a> <a class="btn ghost" href="../editor/">${ICON.eye} Add moving eyes</a></p>
  </section>`;
const studioView = (extra) => `<section class="panel ecard">
    <h3 class="ehead"><span><b>3D preview</b><small>Drag to turn it. Mouse wheel = zoom.</small></span></h3>
    <canvas id="s3d" class="p3d" width="460" height="560"></canvas>
    ${extra}
    <div class="row ctl">
      <button type="button" class="btn ghost" id="splay" aria-pressed="false">Pause</button>
      <label><input type="checkbox" id="sspin"> Spin</label>
      <label><input type="checkbox" id="souter" checked> Show the outer layer</label>
      <label><input type="checkbox" id="slayers"> 3D skin layers</label>
      <label>Zoom <input type="range" id="szoom" min="0.6" max="2.4" step="0.05" value="0.9"></label>
    </div>
    <p><small id="smsg" role="status"></small></p>
  </section>`;
const studioScripts = `<script src="../player.js?v=${ver("player.js")}"></script>
<script src="../studio.js?v=${ver("studio.js")}"></script>
<script src="../ui.js?v=${ver("ui.js")}"></script>`;

// ---- Minecraft 3D Model: its own page (skin -> animated .gltf file) ----
write("model/index.html", page({
  title: "Minecraft 3D Model - Fresh Moves Fix",
  active: "",
  description: "Turn your Minecraft skin into an animated 3D model file (.gltf) for Blender, Blockbench and 3D viewers.",
  depth: 1,
  body: `<div class="wrap"><article class="editor">
<h1>${ICON.box} Minecraft 3D Model</h1>
<p>Turn your skin into a 3D model of the player, with a movement, and download it as one file. Everything happens in your browser; nothing is uploaded. It works without 3D graphics (WebGL).</p>
<div class="ed paint">
  <div class="ed-col">
  ${studioSkin}
  <section class="panel ecard">
    <h3 class="ehead"><img class="tool-img" src="../icon-model-pixel.svg" alt="" width="44" height="44"><span><b>2. Movement and download</b><small>The model moves like this, again and again</small></span></h3>
    <p class="prow"><label>Movement <select id="smove">${MOVE_OPTS}</select></label></p>
    <p class="prow"><button type="button" class="btn" id="sgltf">${ICON.down} Download 3D model (.gltf)</button></p>
    <p><small>One .gltf file with the player, your skin (both layers) and the chosen movement inside.</small></p>
  </section>
  </div>
  <div class="ed-col">
  ${studioView("")}
  </div>
</div>
<section class="text-card">
<h2>${ICON.info} How to open the file</h2>
<ol class="steps">
  <li><strong>Blender:</strong> File, Import, glTF 2.0, pick the file. Press Space to play the movement.</li>
  <li><strong>Blockbench:</strong> File, Import, "Import glTF" (or drag the file into the window).</li>
  <li><strong>Windows:</strong> double-click the file; it opens in "3D Viewer" if that app is installed.</li>
</ol>
<p><small>The game itself does not use this file. It is for pictures, videos and 3D programs.</small></p>
</section>
</article></div>
${studioScripts}`,
}));

// ---- Minecraft animation in Blender (a guide page: Blender is a desktop program and cannot run inside a web page) ----
write("animation/index.html", page({
  title: "Minecraft Animation - Fresh Moves Fix",
  active: "",
  description: "Make a Minecraft animation with your own skin right in the browser and save it as a video. Plus a guide for Blender.",
  depth: 1,
  body: `<div class="wrap"><article class="editor">
<h1>${ICON.play} Minecraft Animation</h1>
<p>Make a short animation with your own skin: put movements in a row, press play, and save it as a video. Everything happens in your browser; nothing is uploaded. It works without 3D graphics (WebGL).</p>
<div class="ed paint">
  <div class="ed-col">
  ${studioSkin}
  <section class="panel ecard">
    <h3 class="ehead"><img class="tool-img" src="../icon-anim-pixel.svg" alt="" width="44" height="44"><span><b>2. Movements</b><small>They play one after the other, from top to bottom</small></span></h3>
    <div class="tl" id="tl"></div>
    <p class="prow"><label>Add <select id="tlmove">${MOVE_OPTS}</select></label> <label>for <input type="number" id="tlsecs" class="tlsecs" min="0.5" max="30" step="0.5" value="3"> seconds</label> <button type="button" class="btn ghost" id="tladd">Add</button></p>
    <p class="prow"><small>Whole animation: <b id="tltotal"></b></small> <label><input type="checkbox" id="tlloop" checked> Repeat</label></p>
  </section>
  <section class="panel ecard">
    <h3 class="ehead"><span><b>3. Save</b><small>As a video or as one picture</small></span></h3>
    <p class="prow"><label><input type="checkbox" id="sbgon" checked> Background colour</label> <input type="color" id="sbg" value="#7fb8ff" aria-label="Background colour"></p>
    <p class="prow"><button type="button" class="btn" id="svideo">Save video</button> <button type="button" class="btn ghost" id="spng">Save picture (.png)</button></p>
    <p><small>The video is recorded while the animation plays once, so it takes as long as the animation. It is a .webm file; it plays in browsers and in VLC, and you can upload it to YouTube.</small></p>
  </section>
  </div>
  <div class="ed-col">
  ${studioView(`<div class="tlbarwrap"><div class="tlbar" id="tlbar"></div></div>
    <p class="prow"><button type="button" class="btn ghost" id="tlstart">From the start</button> <small id="tltime"></small></p>`)}
  </div>
</div>

<section class="text-card">
<h2>${ICON.info} Bigger animations: Blender</h2>
<p><b>Blender</b> is a free 3D program for your computer. With the free <b>MCprep</b> add-on it gets ready-made Minecraft characters that you can pose, animate and turn into a video. Blender cannot run inside a web page, so this page is a guide: you download it and follow the steps.</p>
<p><a class="btn" rel="noopener" target="_blank" href="https://www.blender.org/download/">${ICON.down} Download Blender</a>
<a class="btn ghost" rel="noopener" target="_blank" href="https://github.com/Moo-Ack-Productions/MCprep">${ICON.right} MCprep add-on</a>
<a class="btn ghost" href="../editor/">${ICON.eye} Make your skin</a></p>
<div class="note"><strong>Good to know.</strong> Blender needs working 3D graphics on your computer (a graphics driver that is up to date). MCprep's page lists which Blender versions it supports; if the newest Blender is not on that list yet, install a Blender version that is.</div>

<h2>${ICON.info} Step by step</h2>
<ol class="steps">
  <li><strong>Install Blender.</strong> Download it from blender.org and install it like any other program.</li>
  <li><strong>Download MCprep.</strong> Open the MCprep page and download the add-on. Keep it as a .zip file; do not unzip it.</li>
  <li><strong>Add MCprep to Blender.</strong> In Blender: Edit, Preferences, Add-ons, "Install from file" (in newer versions it is in the small arrow menu at the top right), choose the .zip, then tick the box next to MCprep.</li>
  <li><strong>Open the MCprep panel.</strong> In the 3D view press N. A side bar opens; click the "MCprep" tab.</li>
  <li><strong>Add a player.</strong> In "Spawner", choose a player rig and press Spawn. A Minecraft character appears.</li>
  <li><strong>Put your skin on it.</strong> Select the character, open "Skin Swapper", choose "Skin from file" and pick your skin .png (for example the one you made in the <a href="../editor/">Skin eye editor</a>).</li>
  <li><strong>Make a first pose.</strong> Click the rig and press Ctrl+Tab to switch to Pose Mode. Click a control (an arm, the head), press R and move the mouse to turn it. With the mouse over the 3D view press I to save the pose as a keyframe.</li>
  <li><strong>Make it move.</strong> Drag the blue marker in the timeline at the bottom to a later frame, change the pose, press I again. Press Space to play: Blender fills in the movement between your poses.</li>
  <li><strong>Make the video.</strong> In the Output settings choose a folder and the file format "FFmpeg video", then Render, Render Animation.</li>
</ol>

<h2>${ICON.star} Tips</h2>
<ul>
  <li><strong>Start small.</strong> A wave or a few steps of walking, 2 to 3 seconds long, is a good first animation.</li>
  <li><strong>24 frames are one second</strong> with Blender's normal settings. A pose every 6 to 12 frames looks natural.</li>
  <li><strong>The eye pixels do not matter here.</strong> The extra pixels the Skin eye editor adds are for the resource pack in the game. In Blender the eyes are moved with the rig's own controls, if the rig has them.</li>
  <li><strong>Blockbench models.</strong> A model made in Blockbench can be brought into Blender: in Blockbench use File, Export, glTF, then in Blender File, Import, glTF.</li>
  <li><strong>Save often</strong> (Ctrl+S), and keep the rig's file and your skin in the same project folder.</li>
</ul>

<h2>${ICON.info} What this page is not</h2>
<p>This resource pack animates the player <em>inside the game</em>. Blender animations are separate <em>videos</em>; the two do not share files. MCprep is made by its own team (GPL-3.0 licence) and Blender by the Blender Foundation; they are not part of Fresh Moves Fix. Button and menu names can differ a little between Blender versions.</p>
</section>
</article></div>
${studioScripts}`,
}));

write("settings/index.html", page({
  title: "Settings - Fresh Moves Fix",
  active: "settings",
  depth: 1,
  body: `<div class="wrap"><article>
<h1>${ICON.gear} Settings</h1>
<div class="set">
  <div class="menu"><small>DISPLAY</small>
    <button type="button" class="tab on" data-tab="appearance">${ICON.brush} Appearance</button>
    <button type="button" class="tab" data-tab="language">${ICON.globe} Language</button>
    <small>SOUND</small>
    <button type="button" class="tab" data-tab="music">${ICON.music} Music</button></div>
  <div class="box" id="tab-music" hidden>
    <h2 class="shead"><span class="tool-ic">${ICON.music}</span><span><b>Music</b><small>Background song for the website</small></span></h2>
    <p>Original instrumental music generated in your browser. Playback starts only when you press play. Track, volume and mute are saved on this device.</p>
    <p class="elabel">Song</p>
    <div class="mtiles two">
      <label class="mtile"><input type="radio" name="song" value="calm" data-music-song checked><span><b>Calm</b><small>Soft and friendly</small></span></label>
      <label class="mtile"><input type="radio" name="song" value="minecraft" data-music-song><span><b>Minecraft</b><small>Soft piano, 6:00</small></span></label>
      <label class="mtile"><input type="radio" name="song" value="fresh" data-music-song><span><b>Fresh Moves Fix</b><small>Original upbeat theme, 2:40</small></span></label>
      <label class="mtile"><input type="radio" name="song" value="night" data-music-song><span><b>Night Sky</b><small>Original peaceful instrumental, 3:12</small></span></label>
      <label class="mtile"><input type="radio" name="song" value="end" data-music-song><span><b>The End</b><small>Original sad instrumental, 4:00</small></span></label>
      <label class="mtile"><input type="radio" name="song" value="left" data-music-song><span><b>Player Left</b><small>Original sad instrumental, 3:20</small></span></label>
      <label class="mtile"><input type="radio" name="song" value="horizon" data-music-song><span><b>Quiet Horizons</b><small>Original gentle piano and ambient pads, 3:36</small></span></label>
      <label class="mtile"><input type="radio" name="song" value="fading" data-music-song><span><b>Fading Lights</b><small>Original sad piano instrumental, 3:48</small></span></label>
      <label class="mtile"><input type="radio" name="song" value="cherry" data-music-song><span><b>Cherry Night</b><small>Original ambient synth loop, 70 BPM</small></span></label>
      <label class="mtile"><input type="radio" name="song" value="parkour" data-music-song><span><b>Pixel Adventure</b><small>Original chiptune loop, 128 BPM</small></span></label>
    </div>
    <p class="elabel">Player</p>
    <div class="mtiles">
      <label class="mtile"><input type="checkbox" data-music-check><span><b>Play music</b><small data-music-state role="status" aria-live="polite">Music: off</small></span><i data-music-time>0:00 / 3:34</i></label>
      <label class="mtile"><input type="checkbox" id="music-button-visibility" checked><span><b>Show music button</b><small>Show the music control in the top bar</small></span></label><p id="music-button-status" role="status" aria-live="polite" hidden></p>
      <label class="mtile"><span><b>Song position</b></span><input type="range" min="0" max="214" value="0" step="1" data-music-seek aria-label="Song position"></label>
      <label class="mtile"><span class="mt-ic">${ICON.music}</span><span><b>Volume</b></span><input type="range" min="0" max="100" value="35" data-music-volume><span data-music-volume-value>35%</span></label>
      <button type="button" class="btn ghost" data-music-mute aria-pressed="false">Mute music</button>
    </div>
    <p class="shint">${ICON.info} Music continues as you browse the site. The top-bar button can be hidden here.</p>
  </div>
  <div class="box" id="tab-language" hidden>
    <h2 class="shead"><span class="tool-ic">${ICON.globe}</span><span><b>Language</b><small>Language of menus and buttons</small></span></h2>
    <div class="note">Only menus, buttons and the editor are translated. Guides and longer texts stay in English. The translations are machine-made and may contain mistakes.</div>
    <p>Choose your preferred language for the site.</p>
    <div class="langs" id="langs"></div>
  </div>
  <div class="box" id="tab-appearance">
    <h2 class="shead"><span class="tool-ic">${ICON.brush}</span><span><b>Color theme</b><small>Light, dark, OLED, glass or Night Sky</small></span></h2>
    <p>Select your preferred color theme for this website. It is saved in this browser only.</p>
    <div class="themes">
      ${themeCard("system", "Sync with system", "linear-gradient(90deg,#f4f6f5 50%,#121212 50%)", "#18201c", "#2a3630", "#9aa8a0")}
      ${themeCard("light", "Light", "#f4f6f5", "#ffffff", "#d5dcd8", "#17201b")}
      ${themeCard("dark", "Dark", "#121212", "#202020", "#383838", "#b0b0b0")}
      ${themeCard("oled", "OLED", "#000000", "#0d0f0e", "#222826", "#98a39d")}
      ${themeCard("glass", "Glass", "radial-gradient(circle at 20% 20%,#2fae78 0,transparent 55%),radial-gradient(circle at 85% 80%,#3b6fd0 0,transparent 55%),#0a1210", "rgba(255,255,255,.16)", "rgba(255,255,255,.34)", "#eef6f1")}
      ${themeCard("minecraft", "Minecraft", "#354a32", "#252e22", "#819776", "#f2f1d9")}
      ${themeCard("nightsky", "Night Sky", "radial-gradient(circle at 78% 25%, #f0f2fa 0 9%, transparent 10%), #1a173f", "#252249", "#4b4a76", "#eef0ff")}
    </div>
    <div class="fmf-blur-setting">
      <label for="settings-glass-blur"><span><b>Glass cards</b><small>Turn translucent cards and blur on or off for any theme.</small></span><input type="checkbox" id="settings-glass-blur"></label>
    </div>
    <p class="saved" id="theme-saved" role="status" hidden>${ICON.check || ""}<span></span></p>
    <h3>Animation</h3>
    <label class="background-toggle"><input type="checkbox" data-fmf-guide-video> <span><b>Guide video playback</b><small>Enable the native controls on videos in guides.</small></span></label>
    <h3>Animated background</h3>
    <label class="background-toggle"><input type="checkbox" id="background-toggle"> <span><b>Show animated background</b><small>Turn off the night sky and moving clouds on all themes. Saved in this browser.</small></span></label>
    <p class="saved" id="background-saved" role="status" hidden></p>
    <h3>Page scrollbar</h3>
    <label class="background-toggle"><input type="checkbox" id="scrollbar-toggle"> <span><b>Show page scrollbar</b><small>When hidden, you can still scroll with the mouse wheel, keyboard or touch. Saved in this browser.</small></span></label>
    <p class="saved" id="scrollbar-saved" role="status" hidden></p>
    <h3>Reset preferences</h3>
    <p>Reset appearance, language, animation and music settings on this device. Your account, saved projects and skin data are not deleted.</p>
    <button type="button" class="btn ghost" id="reset-site-preferences">Reset preferences</button><p id="reset-site-status" role="status" hidden></p>
  </div>
</div>
</article></div>
<script>(function(){
  var resetButton=document.getElementById("reset-site-preferences"), resetStatus=document.getElementById("reset-site-status");
  resetButton.addEventListener("click",function(){
    if(!window.confirm("Reset appearance, language, animation and music preferences on this device? Your account and saved projects will not be deleted.")) return;
    try {
      ["fmf-theme","fmf-glass-blur","fmf-background","fmf-scrollbar","fmf-extra-size","fmf-extra-contrast","fmf-extra-motion","fmf-banner-motion","fmf-guide-video","fmf-show-music-button","fmf-music","fmf-music-muted","fmf-volume","fmf-song","fmf-lang"].forEach(function(key){localStorage.removeItem(key)});
      ["fmf-theme","fmf-background","fmf-scrollbar"].forEach(function(key){document.cookie=key+"=; path=/; max-age=0; SameSite=Lax"});
      location.reload();
    } catch(e) { resetStatus.textContent="Could not reset preferences in this browser."; resetStatus.hidden=false; }
  });
  var musicButtonControl=document.getElementById("music-button-visibility"), musicButtonStatus=document.getElementById("music-button-status");
  musicButtonControl.checked=document.documentElement.getAttribute("data-music-button")!=="off";
  musicButtonControl.addEventListener("change",function(){
    var value=musicButtonControl.checked?"on":"off", saved=false;
    document.documentElement.setAttribute("data-music-button",value);
    try{localStorage.setItem("fmf-show-music-button",value);saved=localStorage.getItem("fmf-show-music-button")===value}catch(e){}
    musicButtonStatus.textContent=saved?"Music button setting saved in this browser.":"Music button changed for this page, but your browser could not save it.";
    musicButtonStatus.hidden=false;
  });
  var key="fmf-theme", cur=""; try{cur=localStorage.getItem(key)||""}catch(e){}
  if(!cur){ try{ var m=document.cookie.match(/(?:^|; )fmf-theme=([a-z]+)/); if(m) cur=m[1]; }catch(e){} } // second place the choice is kept
  if(["system","light","dark","oled","glass","minecraft","nightsky","livesky"].indexOf(cur)<0) cur="dark"; // new visitors start with Dark
  function keep(v){ try{ document.cookie=key+"="+v+"; path=/; max-age=31536000"+(location.protocol==="https:"?"; SameSite=None; Secure":"; SameSite=Lax"); return document.cookie.indexOf(key+"="+v)>=0; }catch(e){ return false; } }
  function apply(t){ var r=t; if(t==="system") r=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"; document.documentElement.setAttribute("data-theme",r); applyBlur(); }
  var blurControl=document.getElementById("settings-glass-blur");
  function applyBlur(){ var on=document.documentElement.classList.contains("fmf-glass-blur"); if(blurControl) blurControl.checked=on; }
  if(blurControl) blurControl.addEventListener("change",function(){try{localStorage.setItem("fmf-glass-blur",blurControl.checked?"1":"0")}catch(e){} document.documentElement.classList.toggle("fmf-glass-blur",blurControl.checked);});
  var note=document.getElementById("theme-saved");
  function told(el, ok){ if(!note) return; var name=(el.closest("label").textContent||"").trim();
    note.querySelector("span").textContent = ok ? "Saved: " + name + ". It stays when you close the page." : "Could not save: this browser blocks saving. The theme lasts until you close the page.";
    note.classList.toggle("bad", !ok); note.hidden=false; note.classList.remove("flash"); void note.offsetWidth; note.classList.add("flash"); }
  function markThemeCards(){ document.querySelectorAll('input[name="theme"]').forEach(function(el){ el.closest("label").classList.toggle("selected", el.checked); }); }
  document.querySelectorAll('input[name="theme"]').forEach(function(el){
    el.checked = el.value===cur;
    el.addEventListener("change",function(){ cur=el.value; var ok=true; try{localStorage.setItem(key,cur); ok=localStorage.getItem(key)===cur}catch(e){ok=false} if(keep(cur)) ok=true; apply(cur); markThemeCards(); told(el, ok); });
  });
  markThemeCards();
  var background=document.getElementById("background-toggle"), bgNote=document.getElementById("background-saved"), bgKey="fmf-background";
  background.checked=document.documentElement.getAttribute("data-background")!=="off";
  background.addEventListener("change",function(){
    var value=background.checked?"on":"off", saved=false;
    document.documentElement.setAttribute("data-background",value);
    try{localStorage.setItem(bgKey,value);saved=localStorage.getItem(bgKey)===value}catch(e){}
    try{document.cookie=bgKey+"="+value+"; path=/; max-age=31536000"+(location.protocol==="https:"?"; SameSite=None; Secure":"; SameSite=Lax");if(document.cookie.indexOf(bgKey+"="+value)>=0)saved=true}catch(e){}
    bgNote.textContent=saved?"Animated background " + value + ". Saved in this browser.":"Animated background " + value + ". Your browser could not save this setting.";
    bgNote.classList.toggle("bad",!saved); bgNote.hidden=false;
  });
  var scroll=document.getElementById("scrollbar-toggle"), scrollNote=document.getElementById("scrollbar-saved"), scrollKey="fmf-scrollbar";
  scroll.checked=document.documentElement.getAttribute("data-scrollbar")!=="off";
  scroll.addEventListener("change",function(){
    var value=scroll.checked?"on":"off", saved=false;
    document.documentElement.setAttribute("data-scrollbar",value);
    try{localStorage.setItem(scrollKey,value);saved=localStorage.getItem(scrollKey)===value}catch(e){}
    try{document.cookie=scrollKey+"="+value+"; path=/; max-age=31536000"+(location.protocol==="https:"?"; SameSite=None; Secure":"; SameSite=Lax");if(document.cookie.indexOf(scrollKey+"="+value)>=0)saved=true}catch(e){}
    scrollNote.textContent=saved?"Page scrollbar " + value + ". Saved in this browser.":"Page scrollbar " + value + ". Your browser could not save this setting.";
    scrollNote.classList.toggle("bad",!saved); scrollNote.hidden=false;
  });
})()</script>
<script>(function(){function go(){
  var tabs=document.querySelectorAll(".tab");
  function show(id){ tabs.forEach(function(t){ var on=t.getAttribute("data-tab")===id; t.classList.toggle("on",on); document.getElementById("tab-"+t.getAttribute("data-tab")).hidden=!on; }); }
  tabs.forEach(function(t){ t.addEventListener("click",function(){ var id=t.getAttribute("data-tab"); show(id); try{history.replaceState(null,"","#"+id)}catch(e){} }); });
  function showHash(){
    if (!document.getElementById("tab-appearance")) return;
    var id=location.hash.slice(1);
    show(id==="language" || id==="music" ? id : "appearance");
  }
  if(window.__fmfSettingsHash) window.removeEventListener("hashchange",window.__fmfSettingsHash);
  window.__fmfSettingsHash=showHash;
  window.addEventListener("hashchange",showHash);
  showHash();
  var FLAG={en:"us",ar:"eg",de:"de",es:"es",fr:"fr",it:"it",pt:"br",ru:"ru",pl:"pl",uk:"ua",tr:"tr",zh:"cn",ja:"jp"};
  var box=document.getElementById("langs"), api=window.fmfI18n; if(!api || !box) return;
  box.textContent="";
  api.langs.forEach(function(l){
    var lab=document.createElement("label"); lab.className="lang";
    var code=document.createElement("span"); code.className="code"; code.textContent=l[0].toUpperCase();
    var fl=document.createElement("img"); fl.className="flag"; fl.alt=""; fl.width=28; fl.height=21; fl.src="../flags/"+FLAG[l[0]]+".svg"; fl.onerror=function(){ fl.replaceWith(code.cloneNode(true)); };
    var text=document.createElement("span"); text.className="lang-text";
    var name=document.createElement("b"); name.textContent=l[1]; name.setAttribute("translate","no"); name.setAttribute("dir","auto");
    var en=document.createElement("small"); en.textContent=l[1]===l[2]?"":l[2]; en.setAttribute("translate","no");
    var inp=document.createElement("input"); inp.type="radio"; inp.name="lang"; inp.value=l[0];
    inp.addEventListener("change",function(){ if(inp.checked) api.set(l[0]); syncLanguage(); });
    text.appendChild(name); if(en.textContent) text.appendChild(en);
    lab.appendChild(FLAG[l[0]]?fl:code.cloneNode(true)); lab.appendChild(text); lab.appendChild(code); lab.appendChild(inp); box.appendChild(lab);
  });
  function syncLanguage(){
    if(!box.isConnected){document.removeEventListener("fmf-lang",syncLanguage);return;}
    box.querySelectorAll(".lang").forEach(function(label){var input=label.querySelector("input"), on=input.value===api.get(); input.checked=on; label.classList.toggle("on",on);});
  }
  if(window.__fmfLanguageSync) document.removeEventListener("fmf-lang",window.__fmfLanguageSync);
  window.__fmfLanguageSync=syncLanguage; document.addEventListener("fmf-lang",syncLanguage); syncLanguage();
}
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",go); else go();})()</script>`,
}));

// Original browser-based Java cape texture and elytra resource pack builder.
write("cape/index.html", page({
  title: "Cape Editor - Fresh Moves Fix", active: "", depth: 1,
  description: "Paint a cape texture and create a Java elytra resource pack in your browser.",
  body: `<div class="wrap cape-page"><article>
<header class="cape-heading"><h1>${ICON.brush} Cape Editor</h1><p>Paint a Java cape texture and create an optional elytra pack, right in your browser.</p></header>
<div class="note"><strong>Java cape limitation:</strong> a resource pack cannot give you a wearable custom cape. Download the PNG for a compatible cape mod. The optional ZIP changes the elytra texture only; other players will not see your resource pack.</div>
<div class="cape-workspace">
  <aside class="cape-toolbar" aria-label="Painting tools">
    <button type="button" class="cape-tool active" data-cape-tool="pen" aria-label="Brush" title="Brush">${ICON.brush}<span>Brush</span></button>
    <button type="button" class="cape-tool" data-cape-tool="erase" aria-label="Eraser" title="Eraser">✎<span>Erase</span></button>
    <button type="button" class="cape-tool" data-cape-tool="fill" title="Fill bucket">▧<span>Fill</span></button>
    <button type="button" class="cape-tool" data-cape-tool="pick" title="Pick colour">⊕<span>Pick</span></button>
    <button type="button" class="cape-tool" data-cape-tool="line" title="Line">╱<span>Line</span></button>
    <button type="button" class="cape-tool" data-cape-tool="gradient" title="Gradient">▨<span>Gradient</span></button>
    <button type="button" class="cape-tool" data-cape-tool="pan" title="Pan canvas">✥<span>Pan</span></button>
    <hr><button type="button" id="cape-undo" aria-label="Undo" title="Undo">↶<span>Undo</span></button>
    <button type="button" id="cape-redo" aria-label="Redo" title="Redo">↷<span>Redo</span></button>
    <button type="button" id="cape-clear" aria-label="Clear texture" title="Clear texture">×<span>Clear</span></button>
    <select id="cape-tool" aria-label="Tool" hidden><option value="pen">Pen</option><option value="erase">Eraser</option><option value="fill">Fill</option><option value="pick">Pick</option><option value="line">Line</option><option value="gradient">Gradient</option><option value="pan">Pan</option></select>
  </aside>
  <section class="cape-stage" aria-label="Texture editor">
    <div class="cape-stage-bar"><div class="cape-preview-tabs" role="tablist" aria-label="Editor view"><button type="button" role="tab" data-cape-view="2d" aria-selected="false">2D Editor</button><button type="button" role="tab" data-cape-view="cape" aria-selected="true">3D Cape</button><button type="button" role="tab" data-cape-view="elytra" aria-selected="false">3D Elytra</button></div><span>64 × 32 pixels</span></div>
    <div class="cape-stage-center"><section class="cape-preview" aria-label="3D cape preview"><div class="cape-preview-header"><span class="cape-preview-heading"><span class="tool-ic">${ICON.box}</span><span><b id="cape-preview-title">3D cape preview</b><small>Drag to turn, scroll or pinch to zoom</small></span></span><button type="button" class="btn small ghost" id="cape-preview-reset">Reset view</button></div>${backdropControls}<div id="cape-preview-view" class="cape-preview-view" data-default-skin="${skinData("wide/steve.png")}"></div><p id="cape-preview-error" class="cape-preview-error" role="status" hidden></p><div class="cape-preview-controls"><label>View <select id="cape-preview-side"><option value="outside">Outside</option><option value="inside">Inside</option></select></label><label><input type="checkbox" id="cape-preview-dummy" checked> Show player</label><label><input type="checkbox" id="cape-preview-auto"> Auto-rotate</label></div><div class="cape-player-options"><label id="cape-pose-wrap" hidden>Pose <select id="cape-pose"><option value="idle">Idle</option><option value="flying">Flying</option></select></label><label>Player skin PNG <input id="cape-skin-file" type="file" accept="image/png"></label><label>Username <input id="cape-username" type="text" maxlength="16" placeholder="Minecraft username" autocomplete="off"></label><button type="button" class="btn small ghost" id="cape-skin-load">Load skin</button><button type="button" class="btn small ghost" id="cape-skin-reset">Use Steve</button><small>Steve is the default. Username lookup uses mc-heads.net; the skin is only used in the preview.</small><p id="cape-skin-status" role="status" aria-live="polite"></p></div><p class="cape-preview-help">Drag to rotate · Scroll or pinch to zoom. Outline shows transparent wing areas.</p></section><div class="cape-grid-area"><div class="cape-grid-title"><b>Texture layout</b><small>64 × 32 · Paint directly on the grid</small></div><div class="cape-grid-viewport" id="cape-grid-viewport"><div class="cape-canvas-wrap"><canvas id="cape-canvas" width="640" height="320" aria-label="Cape texture drawing area, 64 by 32 pixels"></canvas></div></div><div class="cape-guide-legend" id="cape-legend" aria-label="Texture guide colours"><span class="guide-outside">Cape outside</span><span class="guide-inside">Cape inside</span><span class="guide-wing">Elytra faces</span><span class="guide-edge">Edges</span><small>Guides are not exported</small></div></div></div>
    <div class="cape-stage-options"><label><input type="checkbox" id="cape-grid" checked> Pixel grid</label><label><input type="checkbox" id="cape-template" checked> Texture guide</label><label><input type="checkbox" id="cape-mirror"> Symmetry</label><label>Zoom <input type="range" id="cape-grid-zoom" min="100" max="400" step="25" value="100"> <span id="cape-grid-zoom-value">100%</span></label></div>
  </section>
  <aside class="cape-inspector">
    <section><h2>Colour</h2><input id="cape-color" type="color" value="#35c980" data-inline-picker aria-label="Brush colour"><p class="cape-caption">Recent</p><div id="cape-recent" class="cape-recent" aria-label="Recent colours"></div></section>
    <section><h2>Brush</h2><label for="cape-size">Size</label><select id="cape-size"><option value="1">1 pixel</option><option value="2">2 pixels</option><option value="3">3 pixels</option><option value="4">4 pixels</option></select><label class="cape-gradient-colour">Gradient end <input id="cape-gradient-color" type="color" value="#122f59" aria-label="Gradient end colour"></label></section>
    <section><h2>Import / export</h2><label class="cape-upload">Import cape PNG (64 × 32)<input id="cape-file" type="file" accept="image/png"></label><button class="btn" id="cape-png" type="button">Download cape PNG</button><p id="cape-status" role="status" aria-live="polite"></p></section>
  </aside>
</div>
<div class="cape-extra">
<section class="cape-settings card"><h2>Pack settings</h2><div class="cape-fields"><label>Pack name <input type="text" id="cape-name" value="My Elytra Pack" maxlength="60"></label><label>Description <input type="text" id="cape-description" value="Custom elytra texture" maxlength="120"></label></div><p>The name is used for your saved project and ZIP filename. The description appears in Minecraft's resource pack list.</p></section>
<section class="cape-settings card"><h2>Saved projects</h2><p>Save the texture and settings in this browser. Clearing browser data deletes projects; download a PNG or ZIP as a backup.</p><label>Projects <select id="cape-projects" aria-label="Saved projects"><option value="">No saved projects</option></select></label><div class="cape-project-actions"><button type="button" class="btn small" id="cape-save-project">Save / update</button> <button type="button" class="btn small ghost" id="cape-load-project" disabled>Load selected</button> <button type="button" class="btn small ghost" id="cape-delete-project" disabled>Delete selected</button></div><p id="cape-project-status" role="status" aria-live="polite"></p></section>
<section class="cape-settings card"><h2>Java elytra pack</h2><p>Choose your Minecraft Java version and put the ZIP in <code>resourcepacks</code>. Wings use the texture differently from the cape; the result may need editing and has not been tested in-game.</p><label>Minecraft version <select id="cape-version">${versions.map((v) => `<option value="${v.format}" data-mc="${v.mc}"${v.mc === versions[versions.length - 1].mc ? " selected" : ""}>${v.mc}</option>`).join("")}</select></label><p><button class="btn" id="cape-zip" type="button">Download elytra pack ZIP</button></p></section>
</div>
</article></div>
<script src="../jszip.min.js"></script><script src="../cape-preview.bundle.js?v=${ver("cape-preview.js")}"></script><script src="../cape.js?v=${ver("cape.js")}"></script><script src="../ui.js?v=${ver("ui.js")}"></script><script src="../backdrop.js?v=${ver("backdrop.js")}"></script>`,
}));

// ---------- original lightweight thumbnail maker ----------
write("render/index.html", page({
  title: "Minecraft Render - Fresh Moves Fix", active: "creations", depth: 1,
  description: "Create a Minecraft skin thumbnail without WebGL.",
  body: `<div class="wrap render-page"><header class="tool-page-intro"><h1>Minecraft Render</h1><p>Create an original skin render and thumbnail. The software 3D preview works without WebGL.</p></header>
  <div class="render-layout"><section class="card render-controls"><h2>Make your thumbnail</h2>
  <label>Upload skin PNG <input id="render-skin" type="file" accept="image/png,.png"></label><p id="render-status" role="status" aria-live="polite">Using the default skin.</p>
  <label>Arm size <select id="render-model"><option value="classic">Classic (4 pixels)</option><option value="slim">Slim (3 pixels)</option></select></label>
  <label>View <select id="render-view"><option value="3d">3D model</option><option value="2d">2D fallback</option></select></label>
  <label>Pose <select id="render-pose"><option value="standing">Standing</option><option value="wave">Wave</option><option value="running">Running</option><option value="custom">Custom</option></select></label>
  <div class="render-sliders"><label>Right arm <input id="render-ra" type="range" min="-180" max="180" value="0"></label><label>Left arm <input id="render-la" type="range" min="-180" max="180" value="0"></label><label>Right leg <input id="render-rl" type="range" min="-90" max="90" value="0"></label><label>Left leg <input id="render-ll" type="range" min="-90" max="90" value="0"></label><label>Head tilt <input id="render-head" type="range" min="-60" max="60" value="0"></label></div>
  <label>Camera angle <input id="render-yaw" type="range" min="-180" max="180" value="25"></label><label>Camera height <input id="render-pitch" type="range" min="-45" max="45" value="10"></label>
  <label><input id="render-outer" type="checkbox" checked> Show outer skin layer</label>
  <label>Title <input id="render-title" type="text" maxlength="60" placeholder="Your title"></label>
  <label>Background <input id="render-color" type="color" value="#486d92"></label>
  <button class="btn" id="render-download" type="button">Download PNG</button>
  <p>Uploads stay in your browser. Supports 64×64 and classic 64×32 PNG skins. Output: 1280×720. Custom limb and camera controls apply to 3D view.</p></section>
  <section class="card render-preview"><h2>Preview</h2><canvas id="render-canvas" width="1280" height="720" aria-label="Thumbnail preview"></canvas></section></div></div>
  <script src="../render.js?v=${ver("render.js")}"></script>`,
}));

const avatarViews = [["head-angle","Angled head"],["head-front","Front head"],["head-side","Side head"],["body-front","Front body"],["body-angle","Angled body"],["body-side","Side body"],["body-wave","Wave"],["body-step","Step"],["body-tilt","Arms out"]];

const scenePalette = (id, colors) => `<div class="pfp-scene-swatches" role="group" aria-label="${id === 'pfp-gradient-edge' ? 'Gradient edge' : id === 'pfp-light-color' ? 'Light' : 'Floor'} colour presets">${colors.map(c => `<button type="button" data-scene-color="${c}" data-scene-target="${id}" style="--scene-color:${c}" aria-label="${c}" aria-pressed="false"></button>`).join("")}</div>`;

// ---------- profile picture maker ----------
write("pfp/index.html", page({
  title: "Minecraft PFP Maker - Fresh Moves Fix", active: "creations", depth: 1,
  description: "Make a Minecraft 3D skin profile picture without WebGL.",
  body: `<div class="wrap render-page pfp-page"><header class="tool-page-intro"><h1>Minecraft PFP Maker</h1><p>Make a 3D avatar from your skin. No WebGL or account needed.</p></header>
  <div class="render-layout">  <div class="pfp-workspace"><section class="card render-preview pfp-interactive-preview"><h2>Preview</h2><p class="pfp-preview-help">Choose Move or Rotate, then drag the skin. Shift-drag rotates in 3D, right-drag turns the head, and scrolling zooms.</p><div class="pfp-mouse-modes" role="group" aria-label="Mouse drag mode"><button id="pfp-mode-move" type="button" aria-pressed="true">Move</button><button id="pfp-mode-rotate" type="button" aria-pressed="false">Rotate</button><button id="pfp-reset-view" type="button">Reset view</button></div><canvas id="pfp-canvas" width="512" height="512" aria-label="Profile picture preview"></canvas>
  <div class="pfp-quick-bar" role="group" aria-label="Quick preview controls"><span class="pfp-quick-label">Background</span>
    <button type="button" class="pfp-swatch" data-pfp-color="#ff5157" style="--swatch:#ff5157" aria-label="Red background" aria-pressed="false"></button>
    <button type="button" class="pfp-swatch" data-pfp-color="#27c96d" style="--swatch:#27c96d" aria-label="Green background" aria-pressed="false"></button>
    <button type="button" class="pfp-swatch" data-pfp-color="#436be5" style="--swatch:#436be5" aria-label="Blue background" aria-pressed="false"></button>
    <button type="button" class="pfp-swatch" data-pfp-color="#929aa4" style="--swatch:#929aa4" aria-label="Gray background" aria-pressed="false"></button>
    <button type="button" class="pfp-swatch" data-pfp-color="#486d92" style="--swatch:#486d92" aria-label="Slate blue background" aria-pressed="true"></button>
    <button type="button" class="pfp-swatch" data-pfp-color="#ec9958" style="--swatch:#ec9958" aria-label="Orange background" aria-pressed="false"></button>
    <button type="button" class="pfp-swatch" data-pfp-color="#a47ad4" style="--swatch:#a47ad4" aria-label="Purple background" aria-pressed="false"></button>
    <button type="button" class="pfp-swatch" data-pfp-color="#161b29" style="--swatch:#161b29" aria-label="Dark background" aria-pressed="false"></button>
    <button type="button" id="pfp-quick-3d" aria-pressed="true" title="Switch between 3D and 2D">3D</button>
  <div class="pfp-pose-share"><h3>Share custom pose</h3><p>Copy these settings to share or paste pose JSON to load it. Some external limb and head poses can be imported approximately; your skin is not included.</p><label for="pfp-pose-data">Pose settings</label><textarea id="pfp-pose-data" rows="3" spellcheck="false" placeholder="Copy a pose or paste settings here"></textarea><div class="pfp-pose-actions"><button type="button" class="btn" id="pfp-pose-copy">Copy pose</button><button type="button" class="btn" id="pfp-pose-load">Load pose</button></div><p id="pfp-pose-share-status" role="status" aria-live="polite"></p></div>
  </div></section>
  <section class="card pfp-avatar-card"><h2>Avatar views</h2><label class="pfp-avatar-toggle"><span><b>Show avatar views</b><small>Hide the cards when you don’t need them.</small></span><input id="avatar-show" type="checkbox" checked></label><p>Nine transparent head and body pictures, updated automatically.</p>
  <p id="avatar-status" role="status" aria-live="polite">Loading views…</p><div class="avatar-results" id="avatar-results" hidden><div class="avatar-grid">${avatarViews.map(([id,label]) => `<article class="card avatar-view"><h3>${label}</h3><canvas id="avatar-${id}" width="256" height="256" aria-label="${label} preview"></canvas><button class="btn" id="download-${id}" type="button">Download PNG</button></article>`).join("")}</div></div></section>
  </div>
  <section class="card render-controls"><h2>Customize</h2><p class="pfp-customize-intro">Make your profile picture your own.</p><div class="pfp-control-grid"><div class="pfp-control-group"><h3>Your skin</h3>
  <label class="pfp-upload"><span><b>Upload skin PNG</b><small>Choose a skin from your device</small></span><input id="pfp-skin" type="file" accept="image/png,.png"></label><button type="button" class="btn ghost pfp-dummy-button" id="pfp-use-dummy">Use Dummy skin</button><p id="pfp-status" role="status" aria-live="polite">Loading the example skin.</p>
  <div class="avatar-settings-card"><label class="avatar-size-setting"><span><b>Output size</b><small>Choose the PNG resolution</small></span><select id="avatar-quality"><option value="128">Low · 128 px</option><option value="256" selected>Medium · 256 px</option><option value="512">High · 512 px</option></select></label><label class="avatar-shading-setting"><span><b>Face shading</b><small>Adds light and dark sides to the model</small></span><input id="avatar-shading" type="checkbox" checked></label></div>
  </div>  <div class="pfp-control-group"><h3>Choose a preset</h3><div class="pfp-presets" aria-label="Profile picture presets">
    <button type="button" data-pfp-preset="headshot" aria-pressed="true"><b>Headshot</b><small>3D portrait</small></button>
    <button type="button" data-pfp-preset="head" aria-pressed="false"><b>Head</b><small>3D close-up</small></button>
    <button type="button" data-pfp-preset="full" aria-pressed="false"><b>Full body</b><small>3D standing</small></button>
    <button type="button" data-pfp-preset="wave" aria-pressed="false"><b>Wave</b><small>3D pose</small></button>
    <button type="button" data-pfp-preset="flat" aria-pressed="false"><b>Pixel face</b><small>2D classic</small></button>
  </div><select id="pfp-preset" hidden aria-label="Selected preset"><option value="headshot">3D headshot</option><option value="head">3D head</option><option value="full">3D full body</option><option value="wave">3D wave</option><option value="flat">2D face</option></select>
  <h3>Arm size</h3><div class="pfp-presets" role="group" aria-label="Arm size"><button type="button" data-pfp-target="pfp-model" data-value="classic" aria-pressed="true"><b>Classic</b><small>4 pixels</small></button><button type="button" data-pfp-target="pfp-model" data-value="slim" aria-pressed="false"><b>Slim</b><small>3 pixels</small></button></div>
  <select id="pfp-model" hidden aria-label="Selected arm size"><option value="classic">Classic</option><option value="slim">Slim</option></select>
  </div><div class="pfp-control-group"><h3>Head &amp; camera</h3><label>Head look left / right <input id="pfp-head-yaw" type="range" min="-60" max="60" value="0"></label>
  <label>Head look up / down <input id="pfp-head-pitch" type="range" min="-45" max="45" value="0"><small>Left is up, right is down. Applies to 3D presets.</small></label>
  <label>Camera angle <input id="pfp-yaw" type="range" min="-180" max="180" value="25"></label>
  <label>Camera height <input id="pfp-pitch" type="range" min="-180" max="180" value="10"></label>
  <label>Skin position left / right <input id="pfp-position-x" type="range" min="-256" max="256" value="0"></label><label>Skin position up / down <input id="pfp-position-y" type="range" min="-256" max="256" value="0"></label>
  <label>Right arm pose <input id="pfp-arm-right" type="range" min="-150" max="150" value="0"><small>Adjusts 3D poses; Wave starts raised.</small></label>
  <label>Left arm pose <input id="pfp-arm-left" type="range" min="-150" max="150" value="0"></label>
  <details class="pfp-advanced-pose"><summary>More 3D pose controls</summary><p>Rotate each part independently. X tilts forward/back, Y turns, and Z tilts sideways. Applies to the interactive 3D preview.</p>
  ${[["model-roll","Model tilt"],["head-roll","Head tilt"],["body-x","Body X"],["body-y","Body Y"],["body-z","Body Z"],["ra-x","Right arm X"],["ra-y","Right arm Y"],["la-x","Left arm X"],["la-y","Left arm Y"],["rl-x","Right leg X"],["rl-y","Right leg Y"],["rl-z","Right leg Z"],["ll-x","Left leg X"],["ll-y","Left leg Y"],["ll-z","Left leg Z"]].map(([id,label]) => `<label>${label} <input id="pfp-${id}" type="range" min="-90" max="90" value="0"></label>`).join("")}
  <button type="button" class="btn" id="pfp-reset-pose">Reset pose</button></details>
  </div><div class="pfp-control-group pfp-background-card"><h3>Background</h3><p class="pfp-background-intro">Choose a backdrop for your picture.</p><div class="pfp-presets pfp-background-options" role="group" aria-label="Background"><button type="button" data-pfp-target="pfp-background" data-value="color" aria-pressed="true"><b>Color</b><small>Solid background</small></button><button type="button" data-pfp-target="pfp-background" data-value="gradient" aria-pressed="false"><b>Gradient</b><small>Two colours</small></button><button type="button" data-pfp-target="pfp-background" data-value="transparent" aria-pressed="false"><b>Transparent</b><small>No background</small></button><button type="button" data-pfp-target="pfp-background" data-value="day" aria-pressed="false"><b>Day sky</b><small>Sun</small></button><button type="button" data-pfp-target="pfp-background" data-value="night" aria-pressed="false"><b>Night sky</b><small>Moon and stars</small></button></div>
  <select id="pfp-background" hidden aria-label="Selected background"><option value="color">Color</option><option value="gradient">Gradient</option><option value="transparent">Transparent</option><option value="day">Day sky</option><option value="night">Night sky</option><option value="image">Uploaded image</option></select>
  <div class="pfp-scene-colour-card"><label for="pfp-gradient-edge">Gradient edge colour<small>Choosing a colour turns on Gradient.</small></label><div class="ed pfp-scene-picker"><input id="pfp-gradient-edge" type="color" value="#d5e6f0" aria-label="Custom gradient edge colour"></div>${scenePalette("pfp-gradient-edge",["#243f5a","#365e87","#4d82b0","#83b2d5","#d5e6f0","#ffffff"])}</div>
  <label class="pfp-background-upload"><span class="pfp-upload-icon" aria-hidden="true">↑</span><span class="pfp-upload-copy"><b>Upload background</b><small>PNG, JPEG or WebP · up to 10 MB</small><span class="pfp-upload-action">Choose an image</span></span><input id="pfp-bg-upload" type="file" accept="image/png,image/jpeg,image/webp"></label><p id="pfp-bg-status" role="status" aria-live="polite">No background image selected.</p>
  <label class="pfp-layer"><span><b>Blur background</b><small>Softens an uploaded image or sky details; the avatar stays sharp. Off by default.</small></span><input id="pfp-blur" type="checkbox"></label><p id="pfp-blur-status" role="status" hidden></p>
  </div><div class="pfp-control-group pfp-scene-card"><h3>Scene</h3><p>Adjust the 3D lighting and add an optional floor. Background choices are in the Background card.</p>
  <div class="pfp-colour-panel"><h3>Background colour</h3><p>Choose a colour for the PFP background.</p>
    <div class="ed pfp-colour-picker"><input type="color" id="pfp-color" data-inline-picker value="#486d92" aria-label="Background colour"></div>
    <label class="pfp-code-card"><span><b>Background colour code</b><small>Enter a six-digit hex colour</small></span><span class="pfp-code-field"><span id="pfp-code-swatch" aria-hidden="true"></span><input type="text" id="pfp-bg-hex" value="#486d92" maxlength="7" spellcheck="false" aria-label="Background colour code"></span></label>
  </div>

  <div id="pfp-light-pad" class="pfp-light-pad" aria-hidden="true"><span class="pfp-light-marker" id="pfp-light-marker"></span></div><p>Drag the dot to position the light, or use the sliders below.</p>
  <div class="pfp-scene-colour-card"><label for="pfp-light-color">Light colour<small>Choosing a colour turns on directional light.</small></label><div class="ed pfp-scene-picker"><input id="pfp-light-color" type="color" value="#ffffff" aria-label="Custom light colour"></div>${scenePalette("pfp-light-color",["#ffffff","#ffe5ad","#ffb49b","#b8d9ff","#d7b9ff","#c6ffd8"])}</div>
  <label>Light direction <input id="pfp-light-direction" type="range" min="-180" max="180" value="45"><small>Turns the light around the model.</small></label>
  <label>Light height <input id="pfp-light-height" type="range" min="0" max="90" value="45"></label>
  <label>Directional light strength <input id="pfp-light-strength" type="range" min="0" max="100" value="0"><small>Off by default; applies to 3D skin faces.</small></label>
  <label class="pfp-layer"><span><b>Show floor</b><small>Simple flat backdrop beneath the model.</small></span><input id="pfp-floor" type="checkbox"></label>
  <div class="pfp-scene-colour-card"><label for="pfp-floor-color">Floor colour<small>Choosing a colour shows the floor.</small></label><div class="ed pfp-scene-picker"><input id="pfp-floor-color" type="color" value="#526b5b" aria-label="Custom floor colour"></div>${scenePalette("pfp-floor-color",["#526b5b","#779270","#b79c79","#85716e","#4c6179","#262e3b"])}</div><p>This lightweight floor does not cast shadows.</p>
  </div><div class="pfp-control-group"><h3>Shape &amp; export</h3><h3>Shape</h3><div class="pfp-presets" role="group" aria-label="Shape"><button type="button" data-pfp-target="pfp-shape" data-value="square" aria-pressed="true"><b>Square</b></button><button type="button" data-pfp-target="pfp-shape" data-value="circle" aria-pressed="false"><b>Circle</b></button></div>
  <select id="pfp-shape" hidden aria-label="Selected shape"><option value="square">Square</option><option value="circle">Circle</option></select>
  <h3>Lighting &amp; finish</h3>
  <label>Skin brightness <input id="pfp-light" type="range" min="50" max="150" value="100"><small>Applies to 3D skin rendering.</small></label>
  <label>Side shading <input id="pfp-shading" type="range" min="0" max="100" value="100"><small>Controls 3D face shading.</small></label>
  <label>Contrast <input id="pfp-contrast" type="range" min="50" max="150" value="100"><small>Applies to the finished picture.</small></label>
  <label>Colour intensity <input id="pfp-saturation" type="range" min="0" max="200" value="100"></label>
  <label>Zoom <input id="pfp-size" type="range" min="20" max="140" value="80"></label>
  <label class="pfp-layer"><span><b>Show outer skin layer</b><small>Include hats and clothing</small></span><input id="pfp-outer" type="checkbox" checked></label>
  <button class="btn" id="pfp-download" type="button" disabled>Download PNG</button>
  <p>Supports 64×64 and classic 64×32 PNG skins. Your skin stays in your browser. Output: 512×512.</p></div></div></section></div>
</div>
  <script src="../ui.js?v=${ver("ui.js")}"></script><script src="../pfp-3d.js?v=${ver("pfp-3d.js")}"></script><script src="../pfp.js?v=${ver("pfp.js")}"></script>`,
}));

// ---------- highlight painter ----------
write("highlights/index.html", page({
  title: "Minecraft Highlight Editor - Fresh Moves Fix", active: "creations", depth: 1,
  description: "Paint highlights on your Minecraft renders locally.",
  body: `<div class="wrap render-page highlight-page"><header class="tool-page-intro"><h1>Minecraft Highlight Editor</h1><p>Paint highlights on a rendered avatar. Your image stays on your device.</p></header><div class="render-layout">
  <section class="card render-controls"><h2>Highlight tools</h2><p>Download a transparent PNG from the <a href="../pose/">Pose Maker</a> or <a href="../pfp/">PFP Maker</a>, then upload it here. Transparent PNGs work best.</p>
  <label>Upload image <input id="hl-file" type="file" accept="image/png,image/jpeg,image/webp"><small>PNG, JPEG or WebP up to 10 MB.</small></label><p id="hl-status" role="status" aria-live="polite">No image selected.</p>
  <label>Highlight colour <input id="hl-color" type="color" value="#ffffff"></label><label>Brush size <input id="hl-size" type="range" min="2" max="80" value="12"></label><label>Opacity <input id="hl-opacity" type="range" min="5" max="100" value="45"></label>
  <button id="hl-undo" class="btn" type="button" disabled>Undo stroke</button> <button id="hl-clear" class="btn" type="button" disabled>Clear highlights</button> <button id="hl-download" class="btn" type="button" disabled>Download PNG</button>
  <p>Draw on the image with your mouse or touch. Highlights stay inside the image’s visible pixels. Output: 512×512.</p><p><a href="https://www.youtube.com/watch?v=_Z2VFokwlbI" target="_blank" rel="noopener noreferrer">Watch the original highlights tutorial by DNStream</a></p></section>
  <section class="card render-preview"><h2>Paint highlights</h2><canvas id="hl-canvas" width="512" height="512" aria-label="Highlight painting canvas"></canvas></section></div></div><script src="../highlights.js?v=${ver("highlights.js")}"></script>`,
}));

// ---------- channel banner editor ----------
write("banner-studio/index.html", page({
  title: "YouTube Banner Studio - Fresh Moves Fix", active: "creations", depth: 1,
  description: "Make a channel banner with text, backgrounds and Minecraft artwork.",
  body: `<div class="wrap creator-page banner-studio"><header class="creator-intro"><h1>YouTube Banner Studio</h1><p>Make an original channel banner using your own artwork. No account or WebGL required.</p></header>
  <div class="creator-layout"><section class="card creator-controls"><h2>Customize banner</h2><p>Make a render in the <a href="../pose/">Pose Maker</a>, then upload its transparent PNG below.</p>
  <h3>Background</h3><div class="creator-colors"><label>Start colour <input id="banner-color1" type="color" value="#17345b"></label><label>End colour <input id="banner-color2" type="color" value="#27a971"></label></div>
  <label>Background image <input id="banner-background" type="file" accept="image/png,image/jpeg,image/webp"><small>Optional; fills the whole banner. PNG, JPEG or WebP up to 10 MB.</small></label><p id="banner-background-status" role="status" aria-live="polite">Using gradient background.</p><button id="banner-background-remove" type="button" class="btn">Remove background image</button>
  <h3>Channel text</h3><label>Channel name <input id="banner-title" type="text" maxlength="40" value="YOUR CHANNEL"></label><label>Subtitle <input id="banner-subtitle" type="text" maxlength="60" value="Minecraft adventures"></label><label>Text colour <input id="banner-text-color" type="color" value="#ffffff"></label><label>Text horizontal position <input id="banner-text-x" type="range" min="600" max="1960" value="1000"></label><label>Title size <input id="banner-text-size" type="range" min="56" max="160" value="108"></label>
  <h3>Artwork</h3><label>Upload render <input id="banner-art" type="file" accept="image/png,image/jpeg,image/webp"><small>Transparent PNG recommended. Files stay on your device.</small></label><p id="banner-art-status" role="status" aria-live="polite">No artwork selected.</p><button id="banner-art-remove" type="button" class="btn">Remove artwork</button>
  <label>Artwork horizontal position <input id="banner-art-x" type="range" min="0" max="2560" value="1700"></label><label>Artwork vertical position <input id="banner-art-y" type="range" min="0" max="1440" value="720"></label><label>Artwork size <input id="banner-art-size" type="range" min="100" max="1400" value="700"></label><label class="creator-check"><input id="banner-glow" type="checkbox"> Glow around artwork</label><label>Glow colour <input id="banner-glow-color" type="color" value="#ffffff"></label>
  <label class="creator-check"><input id="banner-guide" type="checkbox" checked> Show safe-area guide</label><button id="banner-download" class="btn" type="button">Download banner PNG</button><p>Output 2560×1440. The guide is not exported. Important text should stay inside it.</p></section>
  <section class="card creator-preview"><h2>Preview</h2><p>Keep important details inside the dashed area for smaller screens.</p><div class="creator-canvas-wrap"><canvas id="banner-canvas" width="2560" height="1440" aria-label="YouTube banner preview"></canvas><div id="banner-safe" class="creator-safe" aria-hidden="true"></div></div><p><a href="https://www.youtube.com/watch?v=WiMgrCItWgo" target="_blank" rel="noopener noreferrer">Watch the original tutorial by DNStream</a></p></section></div></div><script src="../banner-studio.js?v=${ver("banner-studio.js")}"></script>`,
}));

// ---------- profile picture compositor ----------
write("pfp-studio/index.html", page({
  title: "PFP Finishing Studio - Fresh Moves Fix", active: "creations", depth: 1,
  description: "Create a Minecraft profile picture with a gradient, overlay and shadow.",
  body: `<div class="wrap render-page pfp-studio-page"><header class="tool-page-intro"><h1>PFP Finishing Studio</h1><p>Finish a Minecraft profile picture with a gradient and simple effects. No account or WebGL required.</p></header>
  <div class="render-layout"><section class="card render-controls"><h2>Customize</h2><p>First, download a transparent PNG from the <a href="../pose/">Pose Maker</a> or <a href="../pfp/">PFP Maker</a>, then upload it here.</p>
  <label>Upload avatar image <input id="studio-pfp-file" type="file" accept="image/png,image/jpeg,image/webp"><small>PNG, JPEG or WebP up to 10 MB. Transparent PNG works best.</small></label><p id="studio-pfp-status" role="status" aria-live="polite">No image selected. Files stay on your device.</p><button id="studio-pfp-remove" class="btn" type="button">Remove image</button>
  <h3>Background</h3><label>Start colour <input id="studio-pfp-bg1" type="color" value="#154f90"></label><label>End colour <input id="studio-pfp-bg2" type="color" value="#31c77c"></label><label class="studio-pfp-check"><input id="studio-pfp-transparent" type="checkbox"> Transparent background</label>
  <label>Shape <select id="studio-pfp-shape"><option value="square">Square</option><option value="circle">Circle</option></select></label><label>Avatar size <input id="studio-pfp-size" type="range" min="40" max="120" value="100"></label>
  <h3>Effects</h3><label>Overlay colour <input id="studio-pfp-overlay" type="color" value="#64b5ff"></label><label>Overlay strength <input id="studio-pfp-overlay-opacity" type="range" min="0" max="80" value="0"><small>Optional gradient tint, off by default.</small></label><label class="studio-pfp-check"><input id="studio-pfp-shadow" type="checkbox"> Drop shadow</label><label>Shadow colour <input id="studio-pfp-shadow-color" type="color" value="#17243d"></label>
  <button id="studio-pfp-download" class="btn" type="button">Download PNG</button><p>Output: 512×512. Images are processed locally.</p></section>
  <section class="card render-preview"><h2>Preview</h2><canvas id="studio-pfp-canvas" width="512" height="512" aria-label="Profile picture finishing preview"></canvas></section></div></div><script src="../pfp-studio.js?v=${ver("pfp-studio.js")}"></script>`,
}));

// ---------- lightweight skin pose maker ----------
write("pose/index.html", page({
  title: "Minecraft Pose Maker - Fresh Moves Fix", active: "creations", depth: 1,
  description: "Pose and bend a Minecraft skin in your browser without WebGL.",
  body: `<div class="wrap render-page pose-page"><header class="tool-page-intro"><h1>Minecraft Pose Maker</h1><p>Pose your skin and bend its arms and legs. Your PNG stays on your device.</p></header>
  <div class="render-layout"><section class="card render-controls"><h2>Pose controls</h2>
  <label>Upload skin PNG <input id="pose-file" type="file" accept="image/png,.png"></label><p id="pose-status" role="status" aria-live="polite">Loading example skin.</p>
  <label>Arm size <select id="pose-model"><option value="classic">Classic</option><option value="slim">Slim</option></select></label>
  <label><input id="pose-outer" type="checkbox" checked> Show outer skin layer</label>
  <h3>Camera &amp; head</h3><label>Camera angle <input id="pose-yaw" type="range" min="-180" max="180" value="25"></label><label>Camera height <input id="pose-pitch" type="range" min="-45" max="45" value="10"></label><label>Head direction <input id="pose-head" type="range" min="-60" max="60" value="0"></label>
  <h3>Arms</h3><label>Right arm rotation <input id="pose-ra" type="range" min="-150" max="150" value="0"></label><label>Right elbow bend <input id="pose-ra-bend" type="range" min="-80" max="80" value="0"></label><label>Left arm rotation <input id="pose-la" type="range" min="-150" max="150" value="0"></label><label>Left elbow bend <input id="pose-la-bend" type="range" min="-80" max="80" value="0"></label>
  <h3>Legs</h3><label>Right leg rotation <input id="pose-rl" type="range" min="-90" max="90" value="0"></label><label>Right knee bend <input id="pose-rl-bend" type="range" min="-80" max="80" value="0"></label><label>Left leg rotation <input id="pose-ll" type="range" min="-90" max="90" value="0"></label><label>Left knee bend <input id="pose-ll-bend" type="range" min="-80" max="80" value="0"></label>
  <button id="pose-reset" class="btn" type="button">Reset pose</button> <button id="pose-download" class="btn" type="button" disabled>Download PNG</button><p>Bends are a simple lightweight approximation, not a Blockbench rig. Output has a transparent background.</p></section>
  <section class="card render-preview"><h2>Preview</h2><p>Use the sliders to move the model.</p><canvas id="pose-canvas" width="512" height="512" aria-label="Posed skin preview"></canvas></section></div></div><script src="../pfp-3d.js?v=${ver("pfp-3d.js")}"></script><script src="../pose.js?v=${ver("pose.js")}"></script>`,
}));

// ---------- creator studio ----------
write("creator/index.html", page({
  title: "Minecraft Creator Studio - Fresh Moves Fix", active: "creations", depth: 1,
  description: "Make a Minecraft-style channel banner and explore creator tools.",
  body: `<div class="wrap creator-page"><header class="creator-intro"><h1>Minecraft Creator Studio</h1><p>Create a channel banner, make a profile picture, and explore pose and highlight tutorials.</p></header>
  <div class="creator-layout"><section class="card creator-controls"><h2>Banner maker</h2><p>Make a simple 2560×1440 banner locally. Place important content inside the guide.</p>
    <label>Channel name <input id="creator-title" type="text" maxlength="40" value="YOUR CHANNEL"></label>
    <label>Subtitle <input id="creator-subtitle" type="text" maxlength="60" value="Minecraft adventures"></label>
    <div class="creator-colors"><label>Background start <input id="creator-color-a" type="color" value="#17345b"></label><label>Background end <input id="creator-color-b" type="color" value="#27a971"></label><label>Text colour <input id="creator-text-color" type="color" value="#ffffff"></label></div>
    <label>Upload artwork <input id="creator-image" type="file" accept="image/png,image/jpeg,image/webp"><small>PNG, JPEG or WebP, up to 10 MB. Transparent PNG recommended.</small></label>
    <p id="creator-status" role="status" aria-live="polite">No image selected. Your files stay on your device.</p><button type="button" id="creator-remove" class="btn">Remove artwork</button>
    <label class="creator-check"><input type="checkbox" id="creator-highlight"> Glow around artwork</label><label>Glow colour <input type="color" id="creator-highlight-color" value="#ffffff"></label>
    <button type="button" class="btn" id="creator-download">Download banner PNG</button>
  </section><section class="card creator-preview"><h2>Banner preview</h2><p>The dashed guide shows the approximate central safe area; it will not appear in the download.</p><div class="creator-canvas-wrap"><canvas id="creator-canvas" width="2560" height="1440" aria-label="Banner preview"></canvas><div class="creator-safe" aria-hidden="true"></div></div></section></div>
  <section class="card creator-links"><h2>More creator tools</h2><p>Make a transparent PFP or render, then upload it as banner artwork.</p><div class="creator-tool-links"><a class="btn" href="../highlights/">Highlight editor</a><a class="btn" href="../banner-studio/">Banner studio</a><a class="btn" href="../pfp/">PFP maker</a><a class="btn" href="../pfp-studio/">PFP finishing studio</a><a class="btn" href="../pose/">Pose &amp; bend skin</a></div><p>The pose tool includes simple arm and leg bends. Custom moving eyes from the tutorial are not yet available.</p></section>
  <section class="card creator-links"><h2>Video tutorials</h2><p>External videos for inspiration. They demonstrate other apps and techniques.</p><ul><li><a href="https://www.youtube.com/watch?v=mzI5Ta3tyu8" target="_blank" rel="noopener noreferrer">Bend Minecraft arms and legs — DNStream</a></li><li><a href="https://www.youtube.com/watch?v=or0ZFFpV578" target="_blank" rel="noopener noreferrer">Make Minecraft profile pictures — Klyzo</a></li><li><a href="https://www.youtube.com/watch?v=WiMgrCItWgo" target="_blank" rel="noopener noreferrer">Make Minecraft YouTube banners — DNStream</a></li><li><a href="https://www.youtube.com/watch?v=_Z2VFokwlbI" target="_blank" rel="noopener noreferrer">Add Minecraft highlights — DNStream</a></li></ul></section></div><script src="../creator.js?v=${ver("creator.js")}"></script>`,
}));

// Old links continue into the unified editor, with the 2.0 mode selected.
write("just-expressions-editor/index.html", page({
  title: "Just Expressions skin eye editor - Fresh Moves Fix", active: "editor", depth: 1,
  body: `<div class="wrap"><p>The Just Expressions tools have moved into the Skin eye editor.</p><p><a class="btn" href="../editor/?mode=just-expressions">Open the unified editor</a></p></div><script>location.replace('../editor/?mode=just-expressions' + location.hash);</script>`,
}));

// ---------- projects ----------
// Pixel-inspired iron badges are decorative; the adjacent card title names the project.
const projectGlyphs = {
  // Layered, offset pixel shapes give this eye an isometric, iron-like depth.
  pack: '<g data-eye-3d="true" stroke="none"><path fill="#405b59" d="M15 22l6-6 7-3h14l8 4 5 6v5l-5 6-8 4H27l-7-3-5-5z"/><path fill="#9aafac" d="M12 24l6-6 7-3h14l8 4 5 6-5 2-5-5-7-3H23l-6 3-3 4z"/><path fill="#5c7774" d="M52 25l3-3v6l-5 6-8 4-3-3 8-4z"/><path fill="#dbe8e5" d="M10 27l7-7 7-3h14l8 4 5 6-5 6-8 4H24l-7-3z"/><path fill="#b4c9c3" d="M17 32l7 2h14l8-3 5-4-5 6-8 4H24z"/><path fill="#326e5b" d="M27 21h9v11h-9z"/><path fill="#1b3833" d="M30 22h6v9h-6z"/><path fill="#c8fff0" d="M28 22h3v3h-3z"/></g>',
  paint: '<path d="M39 11l7 7-15 15-7-7zM24 26l7 7-5 5h-7v-7z"/><path d="M18 34l-3 5h9"/>',
  editor: '<path d="M13 26h3v-4h5v-3h22v3h5v4h3v3h-3v4h-5v3H21v-3h-5v-4h-3z"/><path d="M28 22h8v10h-8zM10 18v-5h5m34 5v-5h-5"/>',
  pfp: '<path d="M17 13h30v26H17zM22 36v-3h4v-3h12v3h4v3M27 20h10v8H27z"/>',
  creator: '<path d="M14 16h36v22H14zM19 21h26v12H19zM28 24l7 3-7 3z"/><path d="M21 12h4m5 0h4m5 0h4"/>',
  title: '<path d="M17 15h30v7H36v17h-8V22H17z"/>',
  animation: '<path d="M14 14h36v25H14zM18 18h5v4h-5zm23 0h5v4h-5zm-23 13h5v4h-5zm23 0h5v4h-5zM28 21l10 6-10 6z"/>',
  skins: '<path d="M23 14l-8 5 4 8 4-2v14h18V25l4 2 4-8-8-5-5 4h-8zM28 14v4h8v-4"/>',
  glow: '<path d="M13 26h3v-4h5v-3h22v3h5v4h3v3h-3v4h-5v3H21v-3h-5v-4h-3zM28 22h8v10h-8z"/><path d="M14 11v5m-3-2h6m30-3v5m-3-2h6"/>',
  reactions: '<path d="M17 15h30v24H17zM22 23h5v4h-5zm15 0h5v4h-5zM24 32h4v3h8v-3h4"/><path d="M21 11h6m10 0h6"/>',
};
function projectIronIcon(name) {
  return `<svg class="project-iron-icon" data-project-icon="${name}" viewBox="0 0 64 64" width="84" height="84" aria-hidden="true" focusable="false" shape-rendering="crispEdges"><rect x="1" y="1" width="62" height="62" rx="6" fill="#172722" stroke="#4c6a5d" stroke-width="2"/><path fill="#31443e" d="M5 50h54v8H5z"/><g fill="none" stroke="#d4e4df" stroke-width="2.5" stroke-linecap="square" stroke-linejoin="miter">${projectGlyphs[name]}</g><path fill="#1b292b" d="M13 45h38l5 5-2 6H10l-2-6z"/><path fill="#71858a" d="M12 49h40l-2 5H10z"/><path fill="#d6e4e3" d="M15 46h34l3 3H12z"/><path fill="#83e0ae" d="M18 46h8v2h-8z"/></svg>`;
}
write("creations/index.html", page({
  title: "Projects - Fresh Moves Fix", active: "creations", depth: 1,
  description: "Explore Fresh Moves Fix projects and creative tools.",
  body: `<div class="wrap projects-page">
<header class="projects-heading"><div class="projects-heading-copy"><span class="projects-heading-label">${ICON.box} FRESH MOVES FIX</span><h1>Projects</h1><p>Explore our projects and creative tools for Minecraft.</p></div><div class="projects-heading-art" aria-hidden="true"><span class="projects-heading-art-icon">${ICON.box}</span><span class="projects-heading-pixel pixel-one"></span><span class="projects-heading-pixel pixel-two"></span><span class="projects-heading-pixel pixel-three"></span></div></header>
<p id="project-lock-status" role="status" aria-live="polite"></p>
<div class="project-visibility-controls" id="project-visibility-controls" hidden>
  <label for="show-locked-projects"><input type="checkbox" id="show-locked-projects" aria-controls="projects-grid project-mods-grid" checked> <span>Show locked projects</span></label>
  <small>This only changes what you see; it does not unlock projects.</small>
</div>
<p id="project-visibility-status" role="status" aria-live="polite"></p>
<div class="projects-grid" id="projects-grid">
  <a class="project-card" data-project-card="pack" href="../#download">${projectIronIcon("pack")}<h2>Fresh Moves Fix</h2><p>Player animations and animated eyes for Minecraft Java.</p><span class="project-link-label">View downloads ${ICON.right}</span></a>
  <a class="project-card" data-project-card="paint" href="../paint/">${projectIronIcon("paint")}<h2>Skin Painter 3D</h2><p>Paint a skin pixel by pixel in your browser.</p><span class="project-link-label">Open painter ${ICON.right}</span></a>
  <a class="project-card" data-project-card="editor" href="../editor/">${projectIronIcon("editor")}<h2>Skin eye editor</h2><p>Add animated eye markers to your skin.</p><span class="project-link-label">Open editor ${ICON.right}</span></a>
  <a class="project-card" data-project-card="pfp" href="../pfp/">${projectIronIcon("pfp")}<h2>Minecraft PFP Maker</h2><p>Create a 3D profile picture from your skin.</p><span class="project-link-label">Open PFP maker ${ICON.right}</span></a>
  <a class="project-card" data-project-card="creator" href="../creator/">${projectIronIcon("creator")}<h2>Minecraft Creator Studio</h2><p>Make a channel banner and explore creator tools.</p><span class="project-link-label">Open creator studio ${ICON.right}</span></a>
  <a class="project-card" data-project-card="title" href="../title/">${projectIronIcon("title")}<h2>Minecraft Title</h2><p>Make and download a block-letter title picture.</p><span class="project-link-label">Open title maker ${ICON.right}</span></a>
  <a class="project-card" data-project-card="animation" href="../animation/">${projectIronIcon("animation")}<h2>Minecraft Animation</h2><p>Arrange movements and save an animation as a video.</p><span class="project-link-label">Open animation tool ${ICON.right}</span></a>
</div>
<section class="project-mods" aria-labelledby="project-mods-title">
  <header class="project-mods-heading">
    <div class="project-mods-heading-title"><span class="project-mods-heading-icon" aria-hidden="true">${ICON.box}</span><h2 id="project-mods-title">Minecraft mods</h2></div>
    <p>Explore our experimental mod and tools for Glowing Eyes and Reactions, which are separate projects by their original creators.</p>
  </header>
  <div class="projects-grid" id="project-mods-grid">
    <a class="project-card" data-project-card="minecraft-skins" href="../minecraft-skins/">${projectIronIcon("skins")}<h2>Minecraft Skins</h2><p>An experimental, separate client-only Fabric mod for local skins.</p><span class="project-link-label">Alpha downloads ${ICON.right}</span></a>
    <a class="project-card" data-project-card="editor" href="../glowingeyes/">${projectIronIcon("glow")}<h2>Glowing Eyes</h2><p>Official mod downloads and unofficial experimental builds. Minecraft testing is still needed.</p><span class="project-link-label">See mod downloads ${ICON.right}</span></a>
    <a class="project-card" data-project-card="editor" href="../Reactions/">${projectIronIcon("reactions")}<h2>Reactions</h2><p>Use the eye placement guide and find the original Reactions mod.</p><span class="project-link-label">Open mod tools ${ICON.right}</span></a>
  </div>
</section>
</div><script src="../project-locks.bundle.js?v=${ver("project-locks.js")}"></script>`,
}));

// ---------- home ----------
const versionLinks = versions.map(({mc, format}, index) => {
  const newest = index === versions.length - 1;
  return `<a class="ver" download href="${dl(`Fresh-Moves-Fix-mc${mc}.zip`)}" aria-label="Download release ZIP for Minecraft ${esc(mc)}, format ${format}" title="Download Fresh-Moves-Fix-mc${mc}.zip">
    <span class="tool-head"><img class="ver-ic" src="pack.png" alt="" width="40" height="40" loading="lazy"><span><b>${esc(mc)}</b><small>Minecraft</small></span></span>
    <span class="tags"><i>format ${format}</i><i class="dl">${ICON.down} .zip</i></span>${newest ? '<i class="ver-new">Newest</i>' : ""}
  </a>`;
}).join("\n");
const glassesVersionCards = versions.map(({mc, format}, index) => {
  const newest = index === versions.length - 1;
  return `<a class="ver glasses-version-card" download href="${glassesVersionLinks.get(mc)}" aria-label="Download glasses-fix test ZIP for Minecraft ${esc(mc)}, format ${format}">
    <span class="tool-head"><img class="ver-ic" src="pack.png" alt="" width="40" height="40" loading="lazy"><span><b>${esc(mc)}</b><small>Glasses-fix test</small></span></span>
    <span class="tags"><i>format ${format}</i><i class="dl">${ICON.down} test .zip</i></span>${newest ? '<i class="ver-new">Newest</i>' : ""}
  </a>`;
}).join("\n");

// Separate Just Expressions + Fresh Moves packs from the supplied archive.
const justExpressionsCommit = "8a22b6101194d15fc591b7a09eb7a623b4afa396";
const uploadedArchive = fs.readFileSync(path.join(here, "downloads/just-expressions/just-expressions-fresh-moves-glasses.zip"));
if (createHash("sha256").update(uploadedArchive).digest("hex") !== "9a4db5c282343ebbff5b52aeea4c3189ebd1979ac13e8a0757a9f9943cff1e89") throw new Error("Just Expressions source archive checksum mismatch");
const uploadedPacks = await JSZip.loadAsync(uploadedArchive, {checkCRC32: true});
const justExpressionsOut = path.join(out, "downloads/just-expressions");
fs.mkdirSync(justExpressionsOut, {recursive:true});
const justExpressionsCards = (await Promise.all(allCardVersions.map(async ({mc, format}) => {
  if (!justExpressionsVersions.some(v => v.mc === mc)) {
    return `<div class="ver locked just-expressions-unavailable" aria-label="Minecraft ${mc}: Just Expressions test ZIP not included in the supplied archive">
      <span class="tool-head"><span class="tool-ic" aria-hidden="true">${ICON.eye}</span><span><b>${mc}</b><small>Just Expressions test</small></span></span>
      <span class="tags"><i>format ${format}</i><i class="coming-soon">No ZIP in archive</i></span>
    </div>`;
  }
  const file = `JustExpressions-FreshMoves-glasses-${mc}.zip`;
  const entry = uploadedPacks.file(file);
  if (!entry) throw new Error(`Missing Just Expressions pack: ${file}`);
  const data = await entry.async("nodebuffer");
  const pack = await JSZip.loadAsync(data, {checkCRC32: true});
  const meta = pack.file("pack.mcmeta");
  if (!meta || JSON.parse(await meta.async("string")).pack?.pack_format !== format) throw new Error(`Incorrect pack format: ${file}`);
  fs.writeFileSync(path.join(justExpressionsOut, file), data);
  const href = `downloads/just-expressions/${file}?v=${createHash("sha256").update(data).digest("hex").slice(0, 12)}`;
  return `<a class="ver just-expressions-pack-card" href="${href}" download aria-label="Download Just Expressions and Fresh Moves glasses test ZIP for Minecraft ${mc}, format ${format}">
    <span class="tool-head"><span class="tool-ic" aria-hidden="true">${ICON.eye}</span><span><b>${mc}</b><small>Just Expressions test</small></span></span>
    <span class="tags"><i>format ${format}</i><i class="dl">${ICON.down} ZIP</i></span>
  </a>`;
}))).join("\n");

const skinVersionLinks = skinRelease.versions.map((version) => {
  const mc = esc(version);
  const filename = `minecraft-skins-fabric-${version}.jar`;
  const href = `${REPO}/releases/download/${encodeURIComponent(skinRelease.tag)}/${encodeURIComponent(filename)}`;
  return `<a class="ver" href="${href}" aria-label="Download experimental Minecraft Skins for Minecraft ${mc}, Fabric">
    <span class="tool-head"><img class="ver-ic" src="../icon-skin.png" alt="" width="40" height="40" loading="lazy"><span><b>${mc}</b><small>Minecraft build</small></span></span>
    <span class="tags"><i>Fabric</i><i class="dl">${ICON.down} Alpha .jar</i></span>
  </a>`;
}).join("\n");

// Minecraft Skins downloads are guarded separately so locking them never hides the homepage.
write("minecraft-skins/index.html", page({
  title: "Minecraft Skins downloads - Fresh Moves Fix", active: "creations", depth: 1,
  description: "Experimental Minecraft Skins client-only Fabric mod downloads.",
  body: `<main class="wrap home-page">
<section id="minecraft-skins-download" class="home-section">
  <div class="text-card">
  <h2>${ICON.down} Download Minecraft Skins — Fabric</h2>
  <p><strong>Experimental alpha:</strong> These original Fabric JARs passed build and metadata checks but have not been tested in Minecraft. Choose the exact game version, and install matching Fabric Loader and Fabric API. This is a separate client-only mod, not the Fresh Moves Fix resource pack. Local skins are visible only to you and do not change your account skin.</p>
  <p><a href="${REPO}/releases/tag/${encodeURIComponent(skinRelease.tag)}">Release notes and checksums</a> · <a href="${REPO}/blob/${skinRelease.build_commit}/minecraft-skins-fabric/README.md">Usage and commands</a> · Java 17 for 1.20–1.20.4, Java 21 for 1.20.5–1.21.11, Java 25 for 26.x.</p>
  </div>
  <div class="versions">${skinVersionLinks}</div>
</section>

</main>`,
}));

// Keep the existing standalone watch page for the former banner background video.
write("watch/banner/index.html", page({
  title: "Fresh Moves Fix banner background animation",
  active: "home", depth: 2,
  description: "Watch the short, silent animated background previously used in the Fresh Moves Fix website banner.",
  body: `<main class="wrap watch-page" id="main">
    <header class="watch-heading"><span class="home-eyebrow">FRESH MOVES FIX VIDEO</span><h1>Banner background animation</h1><p>Watch the short, silent background animation previously used in the Fresh Moves Fix website banner.</p></header>
    <video class="watch-video" controls playsinline preload="metadata" width="960" height="360" poster="../../fresh-moves-banner-poster.png" src="../../fresh-moves-banner.mp4" data-music-ignore aria-label="Fresh Moves Fix banner background animation">Your browser cannot play this video. <a href="../../fresh-moves-banner.mp4">Download the silent MP4</a>.</video>
    <p class="watch-caption">An eight-second silent loop of moving squares. The former banner’s character and text were separate layers and are not part of this video.</p>
    <p><a class="btn ghost" href="../../">${ICON.home} Back to Fresh Moves Fix</a></p>
  </main>`,
}));

// "Page not found" page. Vercel shows 404.html for every address that does not exist,
// at any depth, so all its links are made to start from the top of the site (<base href="/">).
write("404.html", page({
  title: "Page not found - Fresh Moves Fix",
  active: "",
  description: "This page does not exist.",
  depth: 0,
  body: `<div class="wrap"><main class="nf"><article class="card nf-card" aria-labelledby="nf-title">
  <span class="nf-eyebrow">${ICON.info} PAGE NOT FOUND</span>
  <p class="nf-code" aria-hidden="true">404</p>
  <h1 id="nf-title">Lost your way?</h1>
  <p class="nf-description">We couldn’t find that page. The link may be wrong or the page may have moved.</p>
  <div class="nf-go"><a class="btn" href="./">${ICON.home} Back to home</a> <a class="btn ghost" href="editor/">${ICON.eye} Eye editor</a> <a class="btn ghost" href="guides/">${ICON.book} Guides</a> <a class="btn ghost" href="./#download">${ICON.down} Download</a></div>
  <p class="nf-help">Looking for something else? Explore our <a href="creations/">Projects</a>.</p>
</article></main></div>`,
}).replace("<head>", '<head>\n<base href="/">'));

write("index.html", page({
  title: "Fresh Moves Fix - player animations for Minecraft",
  active: "home",
  description: "A fork of the Fresh Moves resource pack: smoother player animations and animated eyes, with builds for Minecraft 1.20 to 26.3.",
  body: `<main id="main" class="wrap home-page">
<div class="hero home-hero">
  <div class="hero-art"><img src="pack.png" alt="Fresh Moves Fix pack icon" width="180" height="180"><span class="hero-art-caption">JAVA EDITION</span></div>
  <div class="txt">
    <span class="hero-kicker"><span aria-hidden="true"></span> MINECRAFT JAVA RESOURCE PACK</span>
    <h1 class="mc-title"><img src="title.png?2" width="1708" height="228" alt="Fresh Moves Fix"></h1>
    <p class="hero-lead">Bring more life to your Minecraft player.</p>
    <p>Smoother player animations and animated eyes, with builds for Minecraft ${versions[0].mc} to ${versions[versions.length - 1].mc}. A fork of Fresh Moves with small fixes.</p>
    <div class="hero-actions">
      <a class="btn" href="#download">${ICON.down} Choose a download</a>
      <a class="btn ghost" href="editor/">${ICON.eye} Open skin eye editor</a>
    </div>
    <div class="hero-meta"><a class="btn ghost" href="${REPO}/releases/tag/v${encodeURIComponent(version)}" aria-label="${esc(version)} — view release">${ICON.tag} ${esc(version)}</a><a class="btn ghost" href="guides/">${ICON.book} Eye guides</a></div>
  </div>
</div>

<div class="owner-profiles" aria-label="Owner profiles">
  <aside class="owner-profile" aria-label="lie_kg owner profile">
    <img id="owner-fallback" class="owner-profile-image" src="lie-kg-profile.png?v=${ver("lie-kg-profile.png")}" alt="Custom Minecraft skin for lie_kg" width="160" height="320">
    <canvas id="owner-model" class="owner-profile-model" width="240" height="240" role="img" aria-label="lie_kg's custom Minecraft skin in a pose" data-skin="lie-kg-skin.png?v=${ver("lie-kg-skin.png")}" hidden></canvas>
    <span class="home-eyebrow">OWNER PROFILE</span>
    <h2>lie_kg</h2>
    <p>Owner of Fresh Moves Fix</p>
  </aside>
  <aside class="owner-profile" aria-label="dudualt co-owner profile">
    <img id="dudualt-fallback" class="owner-profile-image owner-steve-fallback" src="pack.png" alt="Fresh Moves Fix pack icon" width="120" height="120">
    <canvas id="dudualt-model" class="owner-profile-model" width="240" height="240" role="img" aria-label="Minecraft skin for dudualt in a pose" hidden data-skin="${skinData("wide/steve.png")}"></canvas>
    <span class="home-eyebrow">CO-OWNER PROFILE</span>
    <h2>dudualt</h2>
    <p>Co-Owner</p>
  </aside>
</div>

<section class="home-section">
  <div class="note"><strong>Beta.</strong> Blinking and moving eyes have worked in a player’s game; other features and versions still need testing. On Minecraft 1.21.4 and newer the cape and elytra may not be animated.</div>
  <div class="home-heading"><div><span class="home-eyebrow">THE PACK</span><h2>${ICON.star} What it does</h2></div><p>Little details, more personality.</p></div>
  <div class="cards">
    <a class="card feat" href="#download"><h3>${ICON.run} Player animations</h3><p>Reworked walking, sprinting, sneaking, swimming, crawling and sleeping, in the style of Fresh Animations.</p><span class="more">Download ${ICON.right}</span></a>
    <a class="card feat" href="guides/"><h3>${ICON.eye} Animated eyes</h3><p>Eyes blink and look around when your skin has the marker pixels described in the guides.</p><span class="more">Eye guides ${ICON.right}</span></a>
    <a class="card feat" rel="noopener" href="${REPO}#changes-from-the-original-pack"><h3>${ICON.wrench} Changes in this fork</h3><p>Eyes stay closed while sleeping and after death, and the second skin layer no longer moves twice on 1.21.2+.</p><span class="more">Changes ${ICON.ext}</span></a>
    <a class="card feat" href="guides/skin-eye-editor/"><h3>${ICON.book} Skin Eye Editor guide</h3><p>Learn how to detect eyes, adjust the face and preview your skin.</p><span class="more">Read guide ${ICON.right}</span></a>
    <a class="card feat" href="editor/"><h3>${ICON.hand} Seven emotes</h3><p>Stand still, look straight up and tap sneak. Each tap is the next emote: wave, cheer, clap, dab, dance, jumping jacks, T-pose. Look away or walk to stop. All but the wave are new in 3.1-fix5 and not tested in the game.</p><span class="more">3D preview ${ICON.right}</span></a>
    <a class="card feat" href="editor/"><h3>${ICON.hand} Sit emote</h3><p>Stand still, sneak and look straight down, and you sit on the ground. New in 3.1-fix5, not tested in the game.</p><span class="more">3D preview ${ICON.right}</span></a>
  </div>
</section>
<section class="home-section" id="requirements">
  <div class="home-heading"><div><span class="home-eyebrow">BEFORE YOU PLAY</span><h2>${ICON.wrench} Requirements</h2></div><p>Get the right mods for your version.</p></div>
  <div class="text-card">
  <p>You need the <strong>latest</strong> versions of these two client-side mods (Fabric, Forge and NeoForge):</p>
  <p>
    <a class="btn ghost" rel="noopener" href="https://modrinth.com/mod/entity-model-features">${ICON.ext} Entity Model Features (EMF)</a>
    <a class="btn ghost" rel="noopener" href="https://modrinth.com/mod/entitytexturefeatures">${ICON.ext} Entity Texture Features (ETF)</a>
  </p>
  <p>On Fabric, also install a matching <a rel="noopener" href="https://modrinth.com/mod/fabric-api">Fabric API</a>. The mods and loader must match your Minecraft version; Fabric API is only for Fabric.</p>
  <p>Helpful, not required: <a rel="noopener" href="https://modrinth.com/mod/modmenu">Mod Menu</a> and <a rel="noopener" href="https://modrinth.com/mod/cloth-config">Cloth Config</a>, to open the settings of the mods in the game. Custom Skin Loader and Alpha Skins from old guides are no longer needed.</p>
  <p>On Minecraft 1.21.9 and newer armour only follows the animations with a recent EMF (3.0.5 or newer; 3.0.12 fixes armour lag).</p>
  <p>On Minecraft 26.1, 26.1.1 and 26.1.2 use EMF 3.3.2 or newer (older versions do not start or crash there). On 26.3 use EMF 3.3.6 or newer. EMF for 26.x exists for Fabric and NeoForge.</p>
  </div>
</section>

<section id="download" class="home-section">
  <div class="home-heading"><div><span class="home-eyebrow">READY TO PLAY?</span><h2>${ICON.down} Download</h2></div><p>Choose the pack and version that fit your game.</p></div>
  <div class="text-card glasses-test-download" id="glasses-test-download">
    <h3>Glasses fix — test build</h3>
    <p>This universal Fresh Moves Fix pack includes the eyebrow layer adjustment for glasses. It has passed model and build checks, but <strong>has not been tested in Minecraft</strong>. Back up your files and use this instead of, not alongside, another copy of the pack.</p>
    <p><a class="btn" href="${glassesTestPath}?v=${glassesTestVer}" download>${ICON.down} Download universal glasses test ZIP</a> <a class="btn ghost" href="guides/fix-glasses-over-eyebrows/">Read the glasses guide</a></p>
    <p>Or choose the test ZIP for your exact Minecraft version below.</p>
  </div>
  <div class="versions" id="glasses-version-cards" aria-label="Glasses-fix test downloads by Minecraft version">
${glassesVersionCards}
  </div>
  <section class="just-expressions-packs" aria-labelledby="just-expressions-packs-title">
    <div class="text-card">
      <h3 id="just-expressions-packs-title">Just Expressions + Fresh Moves — glasses-fix tests</h3>
      <p>These are separate glasses-fix test packs from the Blockbench project, not Fresh Moves Fix builds. Each card downloads its matching ZIP from the supplied <a href="https://github.com/BT-Studio-dev/Fresh-Moves-Fix/blob/3b2c0f736a8638ccc7968139cd7a6918163faee2/just-expressions-fresh-moves-glasses%20(1).zip" rel="noopener noreferrer">18-pack archive</a>. They have not been tested in Minecraft by this project; verify that compatible mods and your exact game version are supported before use. Use only one conflicting resource pack at a time.</p>
      <p>Choose the exact version listed and place the downloaded ZIP in your resourcepacks folder. Versions marked “No ZIP in archive” do not have a matching file in the supplied archive. The source pack instructions require EMF and ETF, with ETF’s “Allow skin transparency” set to “All skins”; check that compatible mod versions exist for your game.</p>
      <p>Just Expressions by <a href="https://github.com/IthanMendoza/Just-Expressions" rel="noopener noreferrer">IthanMendoza</a> · Fresh Moves by <a href="https://github.com/IthanMendoza/Fresh-Moves" rel="noopener noreferrer">IthanMendoza</a> · <a href="https://github.com/BT-Studio-dev/blockbench-windows-7-64-bit/tree/${justExpressionsCommit}/fresh-moves-glasses" rel="noopener noreferrer">Test pack source</a></p>
    </div>
    <div class="versions" id="just-expressions-packs-cards" aria-label="Just Expressions and Fresh Moves test downloads by Minecraft version">
${justExpressionsCards}
    </div>
  </section>
  <h3>Previous release downloads</h3>
  <p>The cards below download the published v${esc(version)} release files from GitHub. They do not include the glasses-fix test adjustment above. Choose the universal pack or a card matching your Minecraft version.</p>
  <a class="card eyes-download-card full-download-card" href="${dl("Fresh-Moves-Fix.zip")}">
    <span class="eyes-download-icon" aria-hidden="true">${ICON.box}</span>
    <span class="eyes-download-copy"><b>Fresh Moves Fix</b><small>Player animations, animated eyes and emotes</small><span class="eyes-download-meta">Java resource pack · All supported versions · ZIP</span></span>
    <span class="eyes-download-action">${ICON.down} Download</span>
  </a>
  <a class="card eyes-download-card" href="${dl("Fresh-Moves-Fix-Eyes-Only.zip")}">
    <span class="eyes-download-icon" aria-hidden="true">${ICON.eye}</span>
    <span class="eyes-download-copy"><b>Eyes Only</b><small>Animated eyes without body animations or emotes</small><span class="eyes-download-meta">Java resource pack · All supported versions · ZIP</span></span>
    <span class="eyes-download-action">${ICON.down} Download</span>
  </a>
  <div class="text-card download-info">
  <p><strong>Eyes only</strong> is the same pack without the body animations: the eyes blink and look around, and walking, running and the arms stay as in normal Minecraft. It has no emotes. Use one of the two packs, not both. New and not tested in the game.</p>
  <p class="reltime" id="reltime"${releaseTime ? "" : " hidden"}>${ICON.tag} <span>Release <b>v${version}</b> · updated <time datetime="${releaseTime}">${releaseTime ? releaseTime.replace("T", " ").replace(/:\d\dZ$/, " UTC") : ""}</time></span></p>
  <script>(function(){
    var p=document.getElementById("reltime"); if(!p) return; var t=p.querySelector("time");
    function show(iso){ var d=new Date(iso); if(isNaN(d)) return; t.setAttribute("datetime",iso);
      var txt; try{ txt=d.toLocaleString(document.documentElement.lang||undefined,{dateStyle:"medium",timeStyle:"short"}); }catch(e){ txt=d.toLocaleString(); }
      t.textContent=txt; t.title=iso.replace("T"," ").replace("Z"," UTC"); p.hidden=false; }
    if(t.getAttribute("datetime")) show(t.getAttribute("datetime"));
    try{ fetch("https://api.github.com/repos/BT-Studio-dev/Fresh-Moves-Fix/releases/tags/v${version}").then(function(r){return r.ok?r.json():null}).then(function(j){
      if(!j) return; var a=(j.assets||[]).map(function(x){return x.updated_at}).sort().pop()||j.published_at; if(a) show(a); }).catch(function(){}); }catch(e){}
  })()</script>
  <p>One zip for every supported version. Or pick the zip labelled for your Minecraft version:</p>
  </div>
  <div class="versions" id="released-version-cards" aria-label="Published release downloads by Minecraft version">
${versionLinks}
  </div>
  <a class="card go release-all" href="${REPO}/releases" target="_blank" rel="noopener noreferrer">
    <span>${ICON.tag} <b>All releases on GitHub</b><small>Browse every version, release note and download</small></span>
    <i aria-hidden="true">${ICON.ext}</i>
  </a>
</section>

<div class="home-section">
${glowDownloadsSection}
</div>

<section id="minecraft-skins-download" class="home-section">
  <div class="text-card">
    <h2>${ICON.down} Download Minecraft Skins — Fabric</h2>
    <p>Experimental, separate client-only Fabric mod for local skins. Local skins are visible only to you and do not change your account skin.</p>
    <a class="btn" href="minecraft-skins/">${ICON.down} View Minecraft Skins downloads</a>
  </div>
</section>

<section>
  <div class="text-card">
  <h2>${ICON.list} How to install</h2>
  <ol class="steps">
    <li>Install a mod loader for your Minecraft Java version, such as Fabric.</li>
    <li>Download matching versions of <a href="https://modrinth.com/mod/entity-model-features" rel="noopener">Entity Model Features (EMF)</a> and <a href="https://modrinth.com/mod/entitytexturefeatures" rel="noopener">Entity Texture Features (ETF)</a>. For Fabric, also download <a href="https://modrinth.com/mod/fabric-api" rel="noopener">Fabric API</a>. Choose the files for your Minecraft version and loader.</li>
    <li>Put the mod <strong>JAR</strong> files in your <code>mods</code> folder. Start Minecraft with the matching loader profile.</li>
    <li>Put the downloaded Fresh Moves Fix <strong>ZIP</strong> (do not unzip it) in your <code>resourcepacks</code> folder. Choose either the normal pack or Eyes Only, not both.</li>
    <li>In Minecraft go to Options → Resource Packs, move the pack to the right and click Done.</li>
  </ol>
  </div>
  <div class="install-cards" aria-label="Installation downloads and help">
    <a class="card install-link" href="https://modrinth.com/mod/entity-model-features" rel="noopener noreferrer"><span class="install-icon">${ICON.box}</span><span><b>Entity Model Features</b><small>Download EMF for your loader</small></span><span aria-hidden="true">${ICON.ext}</span></a>
    <a class="card install-link" href="https://modrinth.com/mod/entitytexturefeatures" rel="noopener noreferrer"><span class="install-icon">${ICON.grid}</span><span><b>Entity Texture Features</b><small>Download ETF for your loader</small></span><span aria-hidden="true">${ICON.ext}</span></a>
    <a class="card install-link" href="https://modrinth.com/mod/fabric-api" rel="noopener noreferrer"><span class="install-icon">${ICON.code}</span><span><b>Fabric API</b><small>Required when using Fabric</small></span><span aria-hidden="true">${ICON.ext}</span></a>
    <a class="card install-link" href="guides/fix-black-eyes/"><span class="install-icon">${ICON.eye}</span><span><b>Fix Black Eyes</b><small>Open the troubleshooting guide</small></span><span aria-hidden="true">${ICON.right}</span></a>
  </div>
</section>
</main>
<script src="player.js?v=${ver("player.js")}"></script>
<script src="owner-profiles.bundle.js?v=${ver("owner-profiles.js")}"></script>
<script src="glowing-eyes-downloads.js?v=${ver("glowing-eyes-downloads.js")}"></script>
`,
}));

// Build from the pages actually written, so guide additions stay in sync.
fs.writeFileSync(path.join(out, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
fs.writeFileSync(path.join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n${sitemapUrls.sort().map(url => {
  const video = url === SITE + "watch/banner/" ? `<video:video><video:thumbnail_loc>${SITE}fresh-moves-banner-poster.png</video:thumbnail_loc><video:title>Fresh Moves Fix banner background animation</video:title><video:description>Short silent animated background previously used in the Fresh Moves Fix website banner.</video:description><video:content_loc>${SITE}fresh-moves-banner.mp4</video:content_loc><video:duration>8</video:duration></video:video>` : "";
  return `  <url><loc>${esc(url)}</loc>${video}</url>`;
}).join("\n")}\n</urlset>\n`);

console.log(`Built website: ${docs.length} guides, ${versions.length} Minecraft versions, release v${version}`);
