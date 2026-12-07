const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('../website/node_modules/jsdom');
const html=fs.readFileSync('website/public/index.html','utf8'),script=fs.readFileSync('website/glowing-eyes-downloads.js','utf8');
const tick=()=>new Promise(r=>setTimeout(r,0));
(async()=>{
 const dom=new JSDOM(html,{url:'https://example.test/',runScripts:'outside-only'}),w=dom.window,d=w.document,$=id=>d.getElementById(id);
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.fetch=async()=>{throw Error('offline');};w.eval(script);await tick();await tick();
 const game=$('glow-game-version'),platform=$('glow-loader');
 assert(game.hidden&&platform.hidden);const trigger=game.parentNode.querySelector('[role=combobox]'),menu=$('glow-game-version-choices');
 assert(trigger&&menu.hidden);assert.equal(trigger.getAttribute('aria-labelledby'),'glow-game-label glow-game-version-value');
 trigger.click();assert(!menu.hidden);assert.equal(trigger.getAttribute('aria-expanded'),'true');assert.equal(menu.getAttribute('role'),'listbox');
 const opt=[...menu.children].find(x=>x.textContent==='26.3');opt.click();assert.equal(game.value,'26.3');assert(menu.hidden);assert.equal(trigger.textContent.includes('26.3'),true);assert.equal(d.activeElement,trigger);
 const pt=platform.parentNode.querySelector('[role=combobox]');pt.focus();pt.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));assert.equal(pt.getAttribute('aria-expanded'),'true');pt.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));pt.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));assert.equal(platform.value,'fabric');assert.equal($('glow-download-selected').href,'https://example.test/downloads/glowing-eyes/glowing-eyes-fmf-fabric-26.3-experimental.jar');
 pt.click();pt.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(pt.getAttribute('aria-expanded'),'false');assert.equal(platform.value,'fabric');
 trigger.click();d.body.dispatchEvent(new w.Event('pointerdown',{bubbles:true}));assert(menu.hidden);
 assert.equal(d.querySelectorAll('.glow-downloads [role=combobox]').length,3);dom.window.close();console.log('Glowing Eyes 2027 menus preserve selection, keyboard, labels, dismissal and direct download');
})().catch(e=>{console.error(e);process.exitCode=1});
