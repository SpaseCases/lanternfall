// 13. Frame times on the production build (`npm run preview`, `?seed=1&house=frontier`): chrome-devtools
// `evaluate_script` with `sourcePath: tools/frame-bench.js`, under `emulate` (4x CPU, 1280x800x2).
// Returns at once and measures by itself (a tool waiting on the page makes long frames of its own): read `window.__res`
// after about a minute, and `window.__loaf` for every frame over 40 ms and what it was spent on (start, ms, what ran).
// Set first, if wanted: `window.__plan = ['siege','pan','eyes','wall','raze','edits','quality','season']` (default the first four), `window.__q` (quality,
// 'medium'), `window.__town` ('town45.json', from `tick-times --grow`, copied into dist/ after each build).
// siege: 12 s (20 before 13b) of a Great Siege from above; pan: sliding over it; eyes: the general's view; wall: 40 raiders breaking a
// closed stone wall; raze: a building pulled down every 1.5 s; edits: the slowest frame after a road is laid, a house is placed,
// finished and pulled down; quality: the slowest frames after each change of graphics level;
// camps (32): both camps of a siege in view, on a town saved by `two-camps-check --save`;
// season: the same as the season turns, its ground painted ahead as in play (110 s first: it needs that many frames).
() => { window.__res = {}; window.__loaf=[]; if(!window.__po){window.__po=new PerformanceObserver(l=>{for(const e of l.getEntries()) if(e.duration>40) window.__loaf.push(`${Math.round(e.startTime-(window.__t0??0))}ms dur ${Math.round(e.duration)} toRender ${Math.round(e.renderStart-e.startTime)} style ${Math.round(e.styleAndLayoutStart-e.startTime)} `+e.scripts.map(x=>`${x.invokerType}/${x.invoker}/${Math.round(x.duration)}`).join(' '));}); window.__po.observe({type:'long-animation-frame'});} (async () => {
  const h=window.__lanternfall, R=window.__res, wait=ms=>new Promise(r=>setTimeout(r,ms));
  const key=(t,code)=>window.dispatchEvent(new KeyboardEvent(t,{code,key:code.slice(3).toLowerCase(),bubbles:true}));
  const run = async (secs) => { window.__ready=true; if(window.__work) window.__work.length=0; const g=[]; let last=0,t0=0; await new Promise(done=>{ const f=n=>{ if(last) g.push([n-t0,n-last]); else {t0=n; window.__t0=n; window.__loaf.push('--run');} last=n; n-t0<secs*1000?requestAnimationFrame(f):done(); }; requestAnimationFrame(f); });
    const s=g.map(x=>x[1]).sort((a,b)=>a-b), q=p=>+s[Math.min(s.length-1,Math.floor(p*s.length))].toFixed(1), st=h.stats(), w=window.__work?.filter(x=>x>1).sort((a,b)=>a-b);
    return [`avg ${(s.reduce((a,b)=>a+b,0)/s.length).toFixed(1)} p95 ${q(.95)} p99 ${q(.99)} worst ${q(1)} over17 ${s.filter(x=>x>17.5).length}/${s.length} over33 ${s.filter(x=>x>33.4).length} over50 ${s.filter(x=>x>50).length}`, g.filter(x=>x[1]>40).map(x=>Math.round(x[0])+':'+Math.round(x[1])).join(' '), `js ${st.workMs} gpu ${st.gpuMs} draws ${st.drawCalls} tris ${(st.triangles/1e6).toFixed(2)}M raiders ${st.raiders}`, w?`work avg ${(w.reduce((a,b)=>a+b,0)/w.length).toFixed(2)} middle ${w[w.length>>1].toFixed(2)}`:'']; };
  const plan = window.__plan ?? ['siege','pan','eyes','wall'];
  h.setQuality(window.__q ?? 'medium');
  key('keydown','KeyA'); key('keyup','KeyA'); // the sound wakes on the first key, as it does at the title: 170 ms once
  if (plan.some(p=>p!=='wall')) { await h.openTown(window.__town ?? 'town45.json'); await wait(8000); window.__ready = true; }
  if (plan.includes('siege')) R.siege = await run(12);
  if (plan.includes('camps')) { const r = h.state.raids.filter(r=>r.siege&&!r.done), k = h.state.buildings.find(b=>b.kind==='keep'), n=r.length+1; h.camPose({ tx:(r.reduce((a,b)=>a+b.gx,0)+k.x*2+3)/n, tz:(r.reduce((a,b)=>a+b.gz,0)+k.y*2+3)/n, dist:150, pitch:1, yaw:0.6 }); await wait(2000); R.camps = await run(10); }
  if (plan.includes('pan')) { key('keydown','KeyD'); setTimeout(()=>{key('keyup','KeyD');key('keydown','KeyA');},2500); setTimeout(()=>key('keyup','KeyA'),7500); R.pan = await run(8); }
  if (plan.includes('eyes')) { R.fp = h.firstPerson(true); await wait(4000); R.eyes = await run(8); h.firstPerson(false); await wait(1000); }
  if (plan.includes('wall')) { h.loadTown('closed'); h.camPose('overhead'); h.spawnRaid({size:40, edge:0, tactics:false}); await wait(500); { const sum=()=>h.state.buildings.filter(b=>/wall|gate/i.test(b.kind)).reduce((a,b)=>a+b.hp,0), s0=sum(); let n=0; while(sum()===s0&&n<8000){h.step(20);n+=20;} } await wait(3000); R.wall = await run(10); R.wallRaiders = h.stats().raiders; }
  if (plan.includes('raze')) { await h.openTown('town45.json'); await wait(6000); const iv=setInterval(()=>{ const b=h.state.buildings.find(b=>/house|hut|farm|sawmill|lodge/i.test(b.kind)); if(b){ (window.__razed??=[]).push(b.kind); h.cmd({t:'demolish',x:b.x,y:b.y}); } },1500); R.raze = await run(8); clearInterval(iv); R.razed=window.__razed; }
  if (plan.includes('edits')) { await h.openTown('town45.json'); await wait(8000); const S=h.state, k=S.buildings.find(b=>b.kind==='keep'), one=async(what,go)=>{ const g=[]; let on=true,last=0; const f=n=>{ if(last)g.push(Math.round(n-last)); last=n; if(on)requestAnimationFrame(f); }; requestAnimationFrame(f); await wait(400); g.length=0; const r=go(); await wait(1600); on=false; (R.edits??={})[what]=[...g].sort((a,b)=>b-a).slice(0,3).join(' ')+(r===false?' (nothing to do)':''); };
    const ids=new Set(S.buildings.map(b=>b.id)), mine=()=>S.buildings.find(b=>!ids.has(b.id));
    await one('nothing',()=>{});
    await one('road',()=>{ h.cmd({t:'road',x0:k.x-7,y0:k.y+7,x1:k.x+7,y1:k.y+7}); });
    S.wood+=200; S.stone+=200;
    for(let r=6;r<40&&!mine();r++) for(const [x,y] of [[k.x-r,k.y+r],[k.x+r,k.y+r],[k.x+r,k.y-r],[k.x-r,k.y-r],[k.x,k.y+r],[k.x+r,k.y],[k.x-r,k.y]]) if(!mine()){ await one('placed',()=>h.cmd({t:'build',kind:'house',x,y})); }
    const b=mine(); await one('finished',()=>{ if(!b)return false; b.work=0; S.gridRev++; });
    await one('pulled down',()=>{ if(!b)return false; h.cmd({t:'demolish',x:b.x,y:b.y}); });
  }
  if (plan.includes('quality')) { window.__ready=true; R.quality={}; for (const q of ['high','medium','low','medium']) { const g=[]; let on=true,last=0; const f=n=>{ if(last)g.push(Math.round(n-last)); last=n; if(on)requestAnimationFrame(f); }; requestAnimationFrame(f); await wait(400); g.length=0; window.__loaf.push('--'+q); h.setQuality(q); await wait(6000); on=false; R.quality[Object.keys(R.quality).length+' to '+q]=g.sort((a,b)=>b-a).slice(0,4).join(' '); } h.setQuality('medium'); }
  if (plan.includes('season')) { await h.openTown('town45.json'); h.state.tick+=11000; if(window.__cpu){ await window.__cpu(1); await wait(42000); await window.__cpu(4); await wait(1000); } else await wait(110000); const g=[]; let on=true,last=0; const f=n=>{ if(last)g.push(Math.round(n-last)); last=n; if(on)requestAnimationFrame(f); }; requestAnimationFrame(f); await wait(300); window.__ready=true; await wait(300); g.length=0; window.__loaf.push('--season'); h.viewSeason('spring'); await wait(1500); on=false; R.season=g.sort((a,b)=>b-a).slice(0,4).join(' '); h.viewSeason(null); }
  R.done = true;
})().catch(e=>{ window.__res.done="failed: "+e; }); return 'started'; }
