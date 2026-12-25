// 13. What the slowest frames of a Chrome trace did, by function: node tools/slow-frames.mjs <trace.json.gz> [min ms]. Trace an unminified build
// (`npx vite build --minify false`) with chrome-devtools `performance_start_trace` (reload false, autoStop true: 5 s, starting about 8 s after the call).
import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
let b=readFileSync(process.argv[2]); if(b[0]===0x1f)b=gunzipSync(b);
const ev=JSON.parse(b.toString()).traceEvents, by=new Map(), start=new Map();
for(const e of ev){ if(e.name==='Profile') start.set(e.pid+':'+e.id,e.args.data.startTime); if(e.name==='ProfileChunk'){const k=e.pid+':'+e.id;(by.get(k)??by.set(k,[]).get(k)).push(e);} }
let best=null; for(const [k,c] of by){const n=c.reduce((a,e)=>a+(e.args.data.cpuProfile?.samples?.length??0),0); if(!best||n>best.n)best={n,c,k};}
const nodes=new Map(), sm=[]; let t=start.get(best.k);
for(const e of best.c){const d=e.args.data; for(const n of d.cpuProfile?.nodes??[])nodes.set(n.id,n); (d.cpuProfile?.samples??[]).forEach((id,i)=>{t+=d.timeDeltas[i]; sm.push([t,id,d.timeDeltas[i]]);});}
const pid=+best.k.split(':')[0];
const f=ev.filter(e=>e.name==='FireAnimationFrame'&&e.pid===pid&&e.dur/1000>+process.argv[3]).sort((a,b)=>b.dur-a.dur).slice(0,7);
for(const e of f){const T=new Map(); for(const [ts,id,dt] of sm){ if(ts<e.ts||ts>e.ts+e.dur)continue; const seen=new Set(); let n=nodes.get(id); while(n){const k=`${n.callFrame.functionName||'(anon)'}:${n.callFrame.lineNumber}`; if(!seen.has(k)){seen.add(k);T.set(k,(T.get(k)??0)+dt/1000);} n=nodes.get(n.parent);} }
 console.log(`${(e.dur/1000).toFixed(0)}ms @${((e.ts-f[0].ts)/1e6).toFixed(2)}: `+[...T].sort((a,b)=>b[1]-a[1]).slice(2,26).map(([k,v])=>k+' '+v.toFixed(0)).join(', '));}
console.log('GC',ev.filter(e=>/GC/.test(e.name)&&e.dur>4000&&e.pid===pid).map(e=>e.name+(e.dur/1000).toFixed(0)).join(' '));
