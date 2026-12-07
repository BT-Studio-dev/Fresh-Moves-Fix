const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('../website/node_modules/jsdom');
const html = fs.readFileSync('website/public/creations/index.html', 'utf8');
const code = fs.readFileSync('website/project-locks.js', 'utf8').replace("import { createClient } from '@supabase/supabase-js';", '');
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const allIds = ['pack','paint','editor','pfp','creator','title','animation','minecraft-skins'];
const rows = lockedIds => allIds.map(project => ({ project, locked: lockedIds.includes(project) }));
function setup(request, preference, blockedStorage = false, roleLookup = id => Promise.resolve({data: {role: id}, error: null})) {
  const dom = new JSDOM(html, { url: 'https://example.test/creations/', runScripts: 'outside-only' });
  const w = dom.window; let auth, unsubscribed = false;
  if (preference) w.localStorage.setItem('fmf-show-locked-projects', preference);
  if (blockedStorage) Object.defineProperty(w, 'localStorage', { get() { throw new Error('storage blocked'); } });
  w.createClient = () => ({
    from(table) { if(table === 'project_card_locks') return { select: request }; return { select() { return { eq(key, id) { return { maybeSingle() { return roleLookup(id); } }; } }; } }; },
    auth: {onAuthStateChange(cb) { auth = cb; return {data: {subscription: {unsubscribe() {unsubscribed = true;}}}}; }}
  });
  assert(w.document.getElementById('project-visibility-controls').hidden, 'control hidden without JavaScript');
  w.eval(code);
  return { dom, w, d:w.document, control:w.document.getElementById('show-locked-projects'), auth:(role) => auth(role ? 'SIGNED_IN' : 'SIGNED_OUT', role ? {user:{id:role}} : null), get unsubscribed(){return unsubscribed;} };
}
function change(env, checked) { env.control.checked = checked; env.control.dispatchEvent(new env.w.Event('change', { bubbles: true })); }
async function signIn(env, role) { env.auth(role); await tick(); await tick(); }
(async () => {
  let resolve;
  const loading = setup(() => new Promise(r => { resolve = r; }), 'off');
  assert(loading.d.getElementById('project-visibility-controls').hidden);
  assert([...loading.d.querySelectorAll('.project-card')].every(card => !card.hidden));
  await signIn(loading, 'owner');
  assert(!loading.d.getElementById('project-visibility-controls').hidden);
  assert(!loading.control.checked);
  assert.match(loading.d.getElementById('project-visibility-status').textContent, /Checking/);
  resolve({ data: rows(['pfp', 'title']), error: null }); await tick();
  const pfp=loading.d.querySelector('[data-project-card="pfp"]'), title=loading.d.querySelector('[data-project-card="title"]'), pack=loading.d.querySelector('[data-project-card="pack"]');
  assert(pfp.hidden && title.hidden && !pack.hidden); assert(!pfp.hasAttribute('href')); assert.equal(pfp.getAttribute('aria-disabled'),'true');
  assert.match(loading.d.getElementById('project-visibility-status').textContent,/2 locked projects are hidden/);
  change(loading,true); assert(!pfp.hidden && !title.hidden && !pfp.hasAttribute('href')); assert.equal(loading.w.localStorage.getItem('fmf-show-locked-projects'),'on');
  change(loading,false); assert(pfp.hidden && !pack.hidden); assert.equal(loading.w.localStorage.getItem('fmf-show-locked-projects'),'off');
  loading.auth(null); assert(loading.d.getElementById('project-visibility-controls').hidden); assert(!pfp.hidden && !pfp.hasAttribute('href'), 'sign-out shows locked cards but does not unlock them');
  await signIn(loading,'co-owner'); assert(loading.d.getElementById('project-visibility-controls').hidden && !pfp.hidden, 'non-owner sees no switch and no saved owner filter');
  await signIn(loading,'owner'); assert(pfp.hidden && !loading.d.getElementById('project-visibility-controls').hidden);
  loading.d.getElementById('project-visibility-controls').remove(); loading.d.dispatchEvent(new loading.w.Event('fmf-nav')); assert(loading.unsubscribed, 'navigation unsubscribes stale auth listener'); loading.dom.window.close();
  const all=setup(()=>Promise.resolve({data:rows(allIds),error:null}),'off'); await signIn(all,'owner');
  assert([...all.d.querySelectorAll('.project-card')].every(card=>card.hidden)); assert.match(all.d.getElementById('project-visibility-status').textContent,/All projects are locked/);
  change(all,true); assert([...all.d.querySelectorAll('.project-card')].every(card=>!card.hidden && !card.hasAttribute('href'))); all.dom.window.close();
  const failure=setup(()=>Promise.reject(new Error('offline')),'off'); await signIn(failure,'owner');
  assert([...failure.d.querySelectorAll('.project-card')].every(card=>!card.hidden)); assert.match(failure.d.getElementById('project-visibility-status').textContent,/Lock status unavailable/); assert.match(failure.d.getElementById('project-lock-status').textContent,/Could not load/); failure.dom.window.close();
  const blocked=setup(()=>Promise.resolve({data:rows(['pfp']),error:null}),null,true); await signIn(blocked,'owner'); assert(blocked.control.checked); change(blocked,false); assert(blocked.d.querySelector('[data-project-card="pfp"]').hidden); blocked.dom.window.close();
  const mods=setup(()=>Promise.resolve({data:rows(['editor','minecraft-skins']),error:null}),'off'); await signIn(mods,'owner');
  const modCards=[...mods.d.querySelectorAll('#project-mods-grid .project-card')]; assert.equal(modCards.length,3); assert(modCards.every(card=>card.hidden && !card.hasAttribute('href'))); change(mods,true); assert(modCards.every(card=>!card.hidden && !card.hasAttribute('href'))); mods.dom.window.close();
  let resolveRole; const pending=setup(()=>Promise.resolve({data:rows(['pfp']),error:null}),'off',false,()=>new Promise(r=>{resolveRole=r;})); pending.auth('owner'); await tick(); pending.auth(null); resolveRole({data:{role:'owner'},error:null}); await tick(); assert(pending.d.getElementById('project-visibility-controls').hidden,'stale owner lookup cannot expose switch after sign-out'); assert(!pending.d.querySelector('[data-project-card="pfp"]').hidden); pending.dom.window.close();
  const denied=setup(()=>Promise.resolve({data:rows(['pfp']),error:null}),'off',false,()=>Promise.reject(new Error('offline'))); await signIn(denied,'owner'); assert(denied.d.getElementById('project-visibility-controls').hidden); assert(!denied.d.querySelector('[data-project-card="pfp"]').hidden); denied.dom.window.close();
  const css=fs.readFileSync('website/refresh-2027.css','utf8'); assert.match(css,/\.projects-grid \.project-card\[hidden\]\s*\{\s*display:\s*none\s*!important/);
  console.log('Owner-only visibility, auth changes, locks, navigation, errors and storage passed (mocked Supabase)');
})().catch(error=>{console.error(error);process.exitCode=1});
