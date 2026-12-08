// Painter operations on the generated page; mock canvas keeps exported RGBA bytes.
const assert = require('node:assert/strict'), fs = require('node:fs');
const {JSDOM} = require('../website/node_modules/jsdom');
const dom = new JSDOM(fs.readFileSync('website/public/paint/index.html','utf8'), {url:'https://example.test/paint/', runScripts:'outside-only'});
const w=dom.window, d=w.document; let requested=[]; let exported = new Uint8ClampedArray(64*64*4);
const ctx = new Proxy({putImageData(im){if(im.data.length===16384)exported=new Uint8ClampedArray(im.data)},getImageData(){return {data:new Uint8ClampedArray(16384)}},createImageData(a,b){return {data:new Uint8ClampedArray(a*b*4)}}},{get:(o,k)=>k in o?o[k]:()=>{}});
w.ImageData=class {constructor(data,width,height){this.data=data;this.width=width;this.height=height}};
w.HTMLCanvasElement.prototype.getContext=()=>ctx; w.HTMLCanvasElement.prototype.toDataURL=()=>'';
w.requestAnimationFrame=()=>1;w.cancelAnimationFrame=()=>{};w.Image=class {set src(v){requested.push({url:v,crossOrigin:this.crossOrigin})}};
w.eval(fs.readFileSync('website/paint.js','utf8'));
const user=d.getElementById('pusername'); user.value='bad-name!'; d.getElementById('pusername-load').click(); assert.match(d.getElementById('pmsg').textContent,/valid Minecraft/); user.value='Player_1'; d.getElementById('pusername-load').click(); assert.deepEqual(requested.at(-1),{url:'https://mc-heads.net/skin/Player_1',crossOrigin:'anonymous'});
const zoom=d.getElementById('p2d-zoom');zoom.value='250';zoom.dispatchEvent(new w.Event('input',{bubbles:true}));assert.equal(d.getElementById('p2d-zoom-value').textContent,'250%');assert.equal(d.getElementById('p2d').style.getPropertyValue('--flat-zoom'),'250%');
const cv=d.getElementById('p2d');cv.getBoundingClientRect=()=>({left:0,top:0,width:512,height:512});
const click=id=>d.getElementById(id).click(), choose=t=>d.querySelector(`[data-tool="${t}"]`).click();
function pointer(type,x,y){const e=new w.MouseEvent(type,{bubbles:true,cancelable:true,clientX:x*8+4,clientY:y*8+4,button:0});cv.dispatchEvent(e)}
const pixel=(x,y)=>Array.from(exported.slice((y*64+x)*4,(y*64+x)*4+4));
function color(id,value){const e=d.getElementById(id);e.value=value;e.dispatchEvent(new w.Event('input',{bubbles:true}))}
color('pcolor','#ff0000');color('pcolor2','#0000ff');choose('gradient');pointer('pointerdown',8,8);pointer('pointermove',15,8);pointer('pointerup',15,8);
assert.deepEqual(pixel(8,8),[255,0,0,255]); assert.deepEqual(pixel(15,8),[0,0,255,255]); assert.deepEqual(pixel(11,8),[146,0,109,255]);
click('pundo'); assert.deepEqual(pixel(8,8),[0,0,0,0]);click('predo'); assert.deepEqual(pixel(15,8),[0,0,255,255]);
choose('line');color('pcolor','#00ff00');pointer('pointerdown',8,9);pointer('pointermove',15,15);pointer('pointerup',15,15);assert.deepEqual(pixel(8,9),[0,255,0,255]);assert.deepEqual(pixel(15,15),[0,255,0,255]);
click('pcopy-layer');assert.deepEqual(pixel(40,9),[0,255,0,255]);click('pundo');assert.deepEqual(pixel(40,9),[0,0,0,0]);
click('pclear-layer');assert.deepEqual(pixel(8,8),[0,0,0,0]);click('pundo');assert.deepEqual(pixel(8,8),[255,0,0,255]);
click('padd-colour');assert.deepEqual(JSON.parse(w.localStorage.getItem('fmf-paint-palette')),['#00ff00']);color('pcolor','#123456');d.querySelector('#pcustompalette button').click();assert.equal(d.getElementById('pcolor').value,'#00ff00');click('premove-colour');assert.deepEqual(JSON.parse(w.localStorage.getItem('fmf-paint-palette')),[]);
choose('recolor');color('pcolor','#ffffff');pointer('pointerdown',8,9);pointer('pointerup',8,9);assert.deepEqual(pixel(8,9),[255,255,255,255]);assert.deepEqual(pixel(15,15),[255,255,255,255]);assert.deepEqual(pixel(8,8),[255,0,0,255]);click('pundo');assert.deepEqual(pixel(8,9),[0,255,0,255]);
choose('select');pointer('pointerdown',8,8);pointer('pointermove',9,8);pointer('pointerup',9,8);choose('stamp');pointer('pointerdown',48,8);pointer('pointerup',48,8);assert.deepEqual(pixel(48,8),[255,0,0,255]);click('pundo');assert.deepEqual(pixel(48,8),[0,0,0,0]);
choose('hand');pointer('pointerdown',8,8);pointer('pointermove',9,9);pointer('pointerup',9,9);assert.deepEqual(pixel(8,8),[255,0,0,255]);
dom.window.close();console.log('Painter line, gradient, layer copy/clear, palette, recolour, select/stamp, rotate and undo passed');
