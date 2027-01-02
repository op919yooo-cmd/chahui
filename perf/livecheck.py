# 移動圖層、調不透明度途中由顯示卡顯示的畫面，和原本的合成逐像素比對；也檢查結束、取消、朋友同時畫、縮放、取色。python perf/livecheck.py <資料夾> [種子] [省記憶體版最多放幾張，例如 4.05]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], '900x700', 1)
try:
    r = p.ws.js(r'''let z=SEED;const R=()=>(z=Math.imul(z^z>>>15,0x2c1b3c6d)+0x9e3779b9|0,(z>>>0)/4294967296),fr=()=>new Promise(requestAnimationFrame),wait=t=>new Promise(r=>setTimeout(r,t));await benchFill(5);doc.render();await fr();await fr();
const LEAN=LEANFLAG;if(LEAN)Gpu.max=doc.w*doc.h*LEAN;let leans=0;if(LEAN){const f=Gpu.prototype.showLean;Gpu.prototype.showLean=function(...a){leans++;return f.apply(this,a)}}const W=doc.w,H=doc.h,px=c=>{const k=mk(W,H);k.ctx.drawImage(c,0,0);return k.ctx.getImageData(0,0,W,H).data},cmp=(a,b)=>{let n=0,m=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d){if(d>m)m=d;if(d>2)n++}}return[m,n]};
const L=[...doc.layers.values()].filter(l=>l.m&&!l.m.del&&!l.m.fo&&!l.m.mo),modes=['source-over','multiply','screen','overlay','source-over'],o={移動:0,移動用顯示卡:0,移動最大差:0,淡化:0,淡化用顯示卡:0,淡化最大差:0,朋友:0,朋友最大差:0,結束後不同:0,縮放最大差:0,取色錯:0,例子:[]};
const ref=()=>{const c=mk(W,H);if(doc.bg){c.ctx.fillStyle=doc.bg;c.ctx.fillRect(0,0,W,H)}for(const y of[0,H>>1])doc.paintStack(c.ctx,{x:0,y,w:W,h:y?H-(H>>1):H>>1});return c.ctx.getImageData(0,0,W,H).data};
const settle=async()=>{for(let i=0;i<90&&(gpu||doc.lazy.on||doc.stale||!doc.dirty.empty);i++){await wait(8);await fr()}await fr();await fr()};
const live=async()=>{for(let i=0;i<40&&gpu&&!gpu.ready;i++)await fr();await fr();await fr()};
const note=(k,v,x)=>{if(v[0]>7&&o.例子.length<6)o.例子.push([k,v,x,L.map(l=>l.id.slice(-2)+l.m.b+'/'+l.m.a.toFixed(2)+'/'+(l.m.cl||0)+'/'+(l.m.mo||''))])};
const done=async k=>{await settle();const a=ref(),c=cmp(px(doc.show),px(doc.comp)),d=cmp(px(doc.comp),a);if(c[0]||d[0]>1){o.結束後不同++;if(o.例子.length<6)o.例子.push(['結束'+k,c,d])}};
putMeta('Lfold',{n:'資料夾',fo:1,o:5e8});o.資料夾=0;for(let g=0;g<36;g++){setMulti([]);L.forEach((l,i)=>{l.m={...l.m,b:modes[R()*5|0],a:R()<.5?1:.3+R()*.7,cl:i&&R()<.3?1:0,mo:'',pa:''}});const F=doc.layer('Lfold'),inF=R()<.5;F.m={...F.m,b:['pass','source-over','multiply'][R()*3|0],a:R()<.5?1:.4+R()*.6};if(inF)for(const l of L)if(R()<.6)l.m={...l.m,pa:'Lfold'};if(R()<.35){const i=R()*L.length|0;L[i].m={...L[i].m,mo:L[(i+1)%L.length].id}}doc.touch();await settle();
const free=L.filter(l=>!l.m.mo);S.lay=free[R()*free.length|0].id;if(inF&&free.some(l=>l.m.pa)&&R()<.6){S.lay='Lfold';o.資料夾++}
if(g%2){fadeAt=-1e9;for(let k=0;k<12;k++){editMeta(S.lay,{a:.2+R()*.8});await fr()}fadeAt=performance.now()+1e4;await live();o.淡化++;if(gpu&&gpu.ready)o.淡化用顯示卡++;let v=cmp(px(doc.show),ref());o.淡化最大差=Math.max(o.淡化最大差,v[0]);note('淡化',v,S.lay);
if(g%4===1){S.tool='eye';const x=R()*W|0,y=R()*H|0;pick([x,y]);const d=ref(),i=(y*W+x)*4,b=doc.comp.ctx.getImageData(x,y,1,1).data;if([0,1,2].some(j=>Math.abs(b[j]-d[i+j])>1))o.取色錯++}
if(g%4===3){doc.insert({i:'f'+g,t:8e6+g,l:L[0].id,k:'b',b:{k:'pen',sz:20},c:'#118833',a:1,p:enc([200,200,200,2400,1800,200],3)});await fr();await fr();await live();v=cmp(px(doc.show),ref());o.朋友++;o.朋友最大差=Math.max(o.朋友最大差,v[0]);note('朋友淡化',v,'')}
fadeAt=-1e9;await done('淡化')}
else{if(g%3===1)setSel([encPoly([[R()*200,R()*150],[W-R()*200,R()*150],[W-50,H-40],[30,H-60]])]);else setSel(null);if(g%5===2)setMulti(free.map(l=>l.id));setTool('move',0);const m=moveLayer([100,100]);if(!m){setSel(null);continue}for(let k=0;k<3;k++){m.move([100+R()*300-150,100+R()*300-150]);await fr()}await live();o.移動++;if(gpu&&gpu.ready)o.移動用顯示卡++;let v=cmp(px(doc.show),ref());o.移動最大差=Math.max(o.移動最大差,v[0]);note('移動',v,[g,!!S.sel,T.ids.length]);
if(R()<.4){doc.insert({i:'f'+g,t:8e6+g,l:L[0].id,k:'b',b:{k:'pen',sz:20},c:'#118833',a:1,p:enc([200,200,200,2400,1800,200],3)});await fr();await fr();await live();v=cmp(px(doc.show),ref());o.朋友++;o.朋友最大差=Math.max(o.朋友最大差,v[0]);note('朋友移動',v,g)}
if(R()<.3){T.sx=1.3;T.r=.2;xfTouch();await fr();await fr();await fr();v=cmp(px(doc.show),ref());o.縮放最大差=Math.max(o.縮放最大差,v[0]);note('縮放',v,g)}
if(R()<.4)m.cancel();else m.end();await done('移動'+(S.sel?'選取':''));setSel(null)}}
o.省記憶體版=leans;return o'''.replace('LEANFLAG', sys.argv[3] if len(sys.argv) > 3 else '0').replace('SEED', str(int(sys.argv[2]) if len(sys.argv) > 2 else 1)))
    print(json.dumps(r, ensure_ascii=False), p.ws.log)
finally: p.close()
