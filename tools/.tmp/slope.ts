import { landFor } from '../../src/sim/landgen.ts';
import { GRID, TILE } from '../../src/sim/config.ts';
for (const seed of [1,2,3,4,5,7]) {
  const v = landFor(seed, GRID); const w = v.w; const s: number[] = []; let pk = 0, cs = 0, cn = 0; const peaks: number[] = [];
  for (let y=1;y<w-1;y++) for (let x=1;x<w-1;x++) { const t=y*w+x; const h=v.height[t]; pk=Math.max(pk,h); if (v.flags[t]&4){cs+=h;cn++;}
    if (v.mountain[t] <= 0.08 || v.flags[t]&1) continue;
    const gx=(v.height[t+1]-v.height[t-1])/(2*TILE), gz=(v.height[t+w]-v.height[t-w])/(2*TILE); s.push(Math.sqrt(gx*gx+gz*gz));
    // local maxima over 7x7 above 40 m
    if (h > 40) { let top = true; for (let dy=-3;dy<=3&&top;dy++) for (let dx=-3;dx<=3;dx++){ const o=t+dy*w+dx; if (o>=0&&o<w*w&&v.height[o]>h){top=false;break;} } if (top) peaks.push(Math.round(h)); } }
  s.sort((a,b)=>a-b); const p=(q:number)=>s[Math.floor(q*(s.length-1))].toFixed(2);
  peaks.sort((a,b)=>b-a);
  console.log(seed, 'slope p25', p(0.25), 'p50', p(0.5), 'p90', p(0.9), 'p99', p(0.99), 'max', p(1), '| peak', pk.toFixed(0), 'core mean', (cs/cn).toFixed(1), '| summits>40m', peaks.length, 'top', peaks.slice(0,8).join(','));
}
