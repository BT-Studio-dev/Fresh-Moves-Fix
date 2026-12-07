// Official Modrinth releases and separately labeled FMF experimental JARs.
// The download menu never reads or changes the editor's skin or presets.
(function () {
  const $ = id => document.getElementById(id);
  const root = $('glowing-eyes-downloads');
  if (!root || !$('glow-build')) return;
  const isCurrent = () => $('glowing-eyes-downloads') === root;
  const endpoint = 'https://api.modrinth.com/v2/project/9i2aYUyi/version';
  const loaders = { fabric: 'Fabric', quilt: 'Quilt', neoforge: 'NeoForge', forge: 'Forge' };
  const parse = (text, fallback) => { try { return JSON.parse(text); } catch (_) { return fallback; } };
  const rawExperimental = parse(root.dataset.experimentalBuilds || '[]', []);
  const experimental = Array.isArray(rawExperimental) ? rawExperimental.filter(v => v && /^(fabric|neoforge)$/.test(v.loader) && /^\d+(?:\.\d+){1,2}$/.test(v.game) && v.file === `glowing-eyes-fmf-${v.loader}-${v.game}-experimental.jar` && /^[a-f0-9]{64}$/.test(v.sha256)) : [];
  const rawGames = parse($('glow-version-filters').dataset.projectGameVersions || '[]', []);
  const projectGames = Array.isArray(rawGames) ? rawGames.filter(x => typeof x === 'string' && /^\d+(?:\.\d+){1,2}$/.test(x)) : [];
  const pinnedData = parse(root.dataset.pinnedBuilds || '[]', []);
  const pinned = Array.isArray(pinnedData) ? pinnedData.flatMap(a => {
    const platforms = a.loader === 'Fabric / Quilt' ? ['fabric','quilt'] : a.loader === 'NeoForge' ? ['neoforge'] : [];
    try {
      const url = new URL(a.url), detail = new URL(a.versionPage);
      if (!platforms.length || url.protocol !== 'https:' || url.hostname !== 'cdn.modrinth.com' || !/^\/data\/9i2aYUyi\/versions\/[a-zA-Z0-9]+\/[^/]+\.jar$/.test(url.pathname) || detail.protocol !== 'https:' || detail.hostname !== 'modrinth.com' || !/^\/mod\/glowing-eyes\/version\/[a-zA-Z0-9]+$/.test(detail.pathname)) return [];
      return [{ id:`pinned-${platforms[0]}`, number:'2.1.3', type:'pinned', date:'', gameVersions:['1.21.11'], platforms, file:{url:url.href, filename:a.filename}, detail:detail.href }];
    } catch (_) { return []; }
  }) : [];
  let versions = [], games = [], request = 0, state = 'loading', matches = [];
  // Enhance only this card's selects. The original selects remain the data source,
  // so download and fallback logic use the same verified values as before.
  function enhanceMenu(select) {
    const field=select.parentElement, label=select.getAttribute('aria-labelledby');
    const wrap=document.createElement('div'); wrap.className='glow-menu';
    const button=document.createElement('button'); button.type='button'; button.className='glow-menu-trigger';
    button.setAttribute('role','combobox'); button.setAttribute('aria-haspopup','listbox'); button.setAttribute('aria-expanded','false');
    const text=document.createElement('span'); text.id=select.id+'-value'; text.className='glow-menu-value';
    const arrow=document.createElement('span'); arrow.className='glow-menu-arrow'; arrow.setAttribute('aria-hidden','true'); arrow.textContent='⌄';
    button.setAttribute('aria-labelledby',`${label} ${text.id}`);
    const list=document.createElement('div'); list.id=select.id+'-choices'; list.className='glow-menu-options'; list.setAttribute('role','listbox'); list.setAttribute('aria-labelledby',label); list.hidden=true;
    button.setAttribute('aria-controls',list.id); button.append(text,arrow); wrap.append(button,list); field.append(wrap); select.hidden=true;
    let active=0, typeahead='', typeTimer;
    const isOpen=()=>!list.hidden;
    function refresh() {
      const options=[...select.options]; text.textContent=select.selectedOptions[0]?.textContent || 'Choose a build';
      list.replaceChildren();
      options.forEach((option,index)=>{
        const item=document.createElement('div'); item.id=`${select.id}-choice-${index}`; item.className='glow-menu-option'; item.setAttribute('role','option');
        item.setAttribute('aria-selected',String(index===select.selectedIndex)); item.textContent=option.textContent;
        item.addEventListener('click',()=>choose(index)); list.append(item);
      });
      active=Math.max(0,select.selectedIndex);
      if(isOpen()) highlight();
    }
    function highlight() {
      const items=list.children; active=Math.max(0,Math.min(active,items.length-1));
      [...items].forEach((item,i)=>item.classList.toggle('is-active',i===active));
      if(items[active]) { button.setAttribute('aria-activedescendant',items[active].id); items[active].scrollIntoView({block:'nearest'}); }
      else button.removeAttribute('aria-activedescendant');
    }
    function close() { list.hidden=true; button.setAttribute('aria-expanded','false'); button.removeAttribute('aria-activedescendant'); }
    function open() {
      root.querySelectorAll('.glow-menu-trigger[aria-expanded="true"]').forEach(other=>{ if(other!==button) other.click(); });
      refresh(); list.hidden=false; button.setAttribute('aria-expanded','true');
      wrap.classList.toggle('opens-up', button.getBoundingClientRect().bottom + 280 > window.innerHeight && button.getBoundingClientRect().top > 280);
      highlight();
    }
    function choose(index) { if(!select.options[index] || select.options[index].disabled) return; select.selectedIndex=index; close(); select.dispatchEvent(new Event('change',{bubbles:true})); refresh(); button.focus(); }
    button.addEventListener('click',()=>isOpen()?close():open());
    button.addEventListener('keydown',event=>{
      if(event.key==='Escape' && isOpen()) { event.preventDefault(); close(); return; }
      if(event.key==='Tab') { close(); return; }
      if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
        event.preventDefault(); if(!isOpen()) open(); else { active=event.key==='Home'?0:event.key==='End'?list.children.length-1:active+(event.key==='ArrowDown'?1:-1); highlight(); } return;
      }
      if((event.key==='Enter' || event.key===' ') && isOpen()) { event.preventDefault(); choose(active); return; }
      if(event.key.length===1 && !event.ctrlKey && !event.metaKey && !event.altKey && event.key!==' ') {
        event.preventDefault(); if(!isOpen()) open(); clearTimeout(typeTimer); typeahead+=event.key.toLowerCase(); typeTimer=setTimeout(()=>{typeahead='';},700);
        const found=[...select.options].findIndex(o=>o.textContent.trim().toLowerCase().startsWith(typeahead)); if(found>=0) {active=found;highlight();}
      }
    });
    document.addEventListener('pointerdown',event=>{ if(!wrap.contains(event.target)) close(); });
    select.addEventListener('change',refresh);
    refresh(); return refresh;
  }
  const refreshMenus=[$('glow-game-version'),$('glow-loader'),$('glow-build')].map(enhanceMenu);

  const make = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };
  function trustedFile(v) {
    if (!/^[a-zA-Z0-9]+$/.test(v.id || '')) return null;
    const file = Array.isArray(v.files) && v.files.find(f => f && f.primary === true);
    if (!file || typeof file.filename !== 'string' || !/\.jar$/i.test(file.filename)) return null;
    try {
      const url = new URL(file.url);
      if (url.protocol !== 'https:' || url.hostname !== 'cdn.modrinth.com' || !url.pathname.startsWith(`/data/9i2aYUyi/versions/${v.id}/`)) return null;
      return {url:url.href, filename:file.filename};
    } catch (_) { return null; }
  }
  function normalize(raw) {
    if (!Array.isArray(raw)) throw new Error('Invalid response');
    return raw.flatMap(v => {
      if (!v || v.project_id !== '9i2aYUyi' || v.status !== 'listed') return [];
      const file=trustedFile(v), gameVersions=Array.isArray(v.game_versions) ? v.game_versions.filter(x => typeof x === 'string' && /^\d+(?:\.\d+){1,2}$/.test(x)) : [];
      const platforms=Array.isArray(v.loaders) ? v.loaders.filter(x => Object.prototype.hasOwnProperty.call(loaders,x)) : [];
      if (!file || !gameVersions.length || !platforms.length || typeof v.version_number !== 'string') return [];
      return [{id:v.id, number:v.version_number, type:['release','beta','alpha'].includes(v.version_type) ? v.version_type : 'unknown', date:/^\d{4}-\d{2}-\d{2}/.test(v.date_published || '') ? v.date_published.slice(0,10) : '', gameVersions, platforms, file, detail:`https://modrinth.com/mod/glowing-eyes/version/${encodeURIComponent(v.id)}`}];
    }).sort((a,b) => b.date.localeCompare(a.date));
  }
  function compareGame(a,b) {
    const av=a.split('.').map(Number),bv=b.split('.').map(Number);
    for(let i=0;i<Math.max(av.length,bv.length);i++) if((av[i]||0)!==(bv[i]||0)) return (bv[i]||0)-(av[i]||0);
    return a.localeCompare(b);
  }
  function updateGames() {
    const sel=$('glow-game-version'), selected=sel.value;
    games=[...new Set([...projectGames,...versions.flatMap(v=>v.gameVersions),...experimental.map(v=>v.game),...pinned.flatMap(v=>v.gameVersions)])].sort(compareGame);
    sel.replaceChildren(); const first=make('option','Choose game version'); first.value=''; sel.append(first);
    for(const game of games) { const option=make('option',game); option.value=game; sel.append(option); }
    if(games.includes(selected)) sel.value=selected;
    refreshMenus[0]();
  }
  function showSelected() {
    const chosen=matches.find(v=>v.key===$('glow-build').value), download=$('glow-download-selected'), detail=$('glow-selected-details'), info=$('glow-build-info');
    download.hidden=!chosen; detail.hidden=true; info.hidden=!chosen;
    download.removeAttribute('href'); download.removeAttribute('download');
    if (!chosen) { info.textContent=''; return; }
    download.href=chosen.file.url;
    if (chosen.experimental) {
      download.download=chosen.file.filename;
      info.textContent=`Unofficial experimental ${loaders[chosen.experimental.loader]} for Minecraft ${chosen.experimental.game} · Java ${chosen.experimental.java}. Not tested in Minecraft; back up your files.${chosen.experimental.neo ? ` Requires NeoForge ${chosen.experimental.neo}.` : ''} SHA-256: ${chosen.experimental.sha256}`;
    } else {
      info.textContent=`${chosen.type==='pinned' ? 'Pinned official fallback' : `Official ${chosen.type}`} · Glowing Eyes ${chosen.number}${chosen.date ? ` · ${chosen.date}` : ''} · ${chosen.platforms.map(x=>loaders[x]).join(' / ')}. Check the official version details for requirements.`;
      detail.href=chosen.detail; detail.hidden=false;
    }
  }
  function render() {
    if (!isCurrent()) return;
    const game=$('glow-game-version').value, loader=$('glow-loader').value, build=$('glow-build'), selected=build.value;
    const official=state==='error' ? pinned : versions;
    matches = game && loader ? [
      ...official.filter(v=>v.gameVersions.includes(game)&&v.platforms.includes(loader)).map(v=>({...v,key:`official-${v.id}`})),
      ...experimental.filter(v=>v.game===game&&v.loader===loader).map(v=>({key:`experimental-${v.game}-${v.loader}`, experimental:v, file:{url:`../downloads/glowing-eyes/${v.file}`,filename:v.file}}))
    ] : [];
    build.replaceChildren();
    for(const v of matches) {
      const label=v.experimental ? `Unofficial experimental · ${loaders[v.experimental.loader]} · Java ${v.experimental.java}` : `${v.type==='pinned' ? 'Official pinned' : `Official ${v.type}`} · ${v.number}${v.date ? ` · ${v.date}` : ''}`;
      const option=make('option',label); option.value=v.key; build.append(option);
    }
    if(matches.some(v=>v.key===selected)) build.value=selected;
    $('glow-build-label').hidden=matches.length<2;
    refreshMenus[2]();
    showSelected();
    const prefix=state==='error' ? 'Official version list unavailable; pinned 1.21.11 downloads and experimental builds remain available. ' : state==='loading' ? 'Loading official Modrinth versions. ' : '';
    $('glow-versions-status').textContent=prefix+(!game || !loader ? 'Choose a game version and platform.' : matches.length ? `${matches.length} matching ${matches.length===1 ? 'build' : 'builds'} found.${matches.length>1 ? ' Select a build, then download.' : ' Download the selected JAR.'}` : state==='loading' ? 'Checking for official builds…' : state==='error' ? 'No available offline builds match; retry to check official releases.' : 'No builds match this game version and platform.');
  }
  async function load() {
    const token=++request, retry=$('glow-versions-retry'); retry.hidden=true; state='loading'; versions=[]; updateGames(); render();
    const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),12000);
    try {
      const response=await fetch(endpoint,{signal:controller.signal});
      if(!response.ok) throw new Error('Request failed');
      const result=normalize(await response.json()); if(token!==request || !isCurrent()) return;
      if(!result.length) throw new Error('No usable releases');
      versions=result; state='ready'; updateGames(); render();
    } catch (_) {
      if(token!==request || !isCurrent()) return;
      versions=[]; state='error'; updateGames(); retry.hidden=false; render();
    } finally { clearTimeout(timeout); }
  }
  $('glow-game-version').addEventListener('change',render);
  $('glow-loader').addEventListener('change',render);
  $('glow-build').addEventListener('change',showSelected);
  $('glow-versions-retry').addEventListener('click',load);
  updateGames(); $('glow-version-filters').hidden=false; load();
})();
