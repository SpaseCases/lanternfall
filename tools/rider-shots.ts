// 7g: pictures of the lance rider on the tacked horse, in the game's light, no browser (~20 s).
//   node tools/rider-shots.ts [outDir=milestones/7g-shots/finish] [--only=plain|war]

import { save, tile, view } from './animal-shots.ts';
import { mounted } from './people/army/ridden.ts';
import { cavalry } from './people/army/rider.ts';

const only=process.argv.find(a=>a.startsWith('--only='))?.slice(7),O=(process.argv.slice(2).find(a=>!a.startsWith('--'))??'milestones/7g-shots/finish').replace(/\/?$/,'/'),W={w:1000};
const h=Math.PI/2;
if(only!=='war'){
const up=mounted(cavalry(1,0),'up','idle',0).soup,low=mounted(cavalry(1,0),'low','gallop',.2).soup,k=[1,2].map(i=>mounted(cavalry(2+i,i,{girth:1.06}),'up','walk',.3*i).soup);
save(O+'rider-whole.png',tile([view(up,h,W),view(up,.65,W),view(low,h,W),view(low,.65,W)],2));
save(O+'rider-close.png',tile([view(up,-h+.25,{on:[[0,1.5,.25],1.5],w:1000}),view(up,.75,{on:[[0,1.3,0],1.1],w:1000}),view(up,1.2,{on:[[0,1.78,.9],.8],w:1000}),view(up,2.5,{on:[[0,1.45,-.6],1.2],w:1000,pitch:.4})],2));
save(O+'rider-kits.png',tile([...k.map(s=>view(s,.7,W)),view(up,2.4,{w:1000,pitch:.3}),view(low,-.5,W)],2));
}
if(only!=='plain'){
const on=(i:number,carry:'up'|'low',clip:'idle'|'walk'|'gallop',t:number)=>mounted(cavalry(1+i,i),carry,clip,t,true).soup,up=on(0,'up','idle',0),low=on(0,'low','gallop',12.5/60),k=[1,2].map(i=>on(i,'up','walk',.3*i));
save(O+'war-whole.png',tile([view(up,h,W),view(up,.65,W),view(low,h,W),view(low,.65,W)],2));
save(O+'war-close.png',tile([view(up,.9,{on:[[0,1.45,.35],1.1],w:1000}),view(up,.15,{on:[[0,1.45,.55],1.2],w:1000}),view(up,1.0,{on:[[0,1.75,.95],.65],w:1000}),view(up,2.4,{on:[[0,1.4,-.7],1.05],w:1000,pitch:.35})],2));
save(O+'war-kits.png',tile([...k.map(s=>view(s,.7,W)),view(up,2.4,{w:1000,pitch:.3}),view(low,-.6,W)],2));
}
