# 圖形、漸層等拖曳預覽：每一步都和重新畫一張比對。python perf/pvcheck.py <資料夾> [種子]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], '1100x900', 1)
try:
    print(json.dumps(p.ws.js(r'''await benchFill(5);const R=rng(SEED),px=c=>new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer).slice(),o={步數:0,預覽不同:0,畫面不同:0,最大差:0,結束後不同:0,例子:[]};
let last=null;const P0=preview;preview=function(ops){last={ops,l:layerOf(ops[0].l)};return P0(ops)};
const diff=(a,b)=>{let n=0,m=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i]){n++;for(let k=0;k<32;k+=8)m=Math.max(m,Math.abs((a[i]>>>k&255)-(b[i]>>>k&255)))}return[n,m]};
const screen=()=>{while(doc.lazy.on)doc.render();doc.render();const a=px(doc.comp),s=px(doc.show);doc.touch();doc.render();const b=px(doc.comp);return[diff(a,b),diff(a,s)]};
const check=n=>{o.步數++;if(last&&doc.over){const whole=last.ops.some(q=>q.c===''),c=mk(doc.w,doc.h);if(whole)c.ctx.drawImage(last.l.cv,0,0);for(const q of last.ops){const e={...q};delete e.al;doc.apply({cv:c},e)}if(diff(px(c),px(pvc))[0]){o.預覽不同++;if(o.例子.length<6)o.例子.push([n,'預覽',diff(px(c),px(pvc))])}}const[[d,m],[e]]=screen();o.最大差=Math.max(o.最大差,m);if(m>1||e){o.畫面不同++;if(o.例子.length<6)o.例子.push([n,'畫面',d,m,e])}};
const send=(t,x,y)=>{const s=toScreen(x,y),b=view.getBoundingClientRect();view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:5,pointerType:'pen',button:t==='pointermove'?-1:0,buttons:t==='pointerup'?0:1,pressure:.6,clientX:s[0]+b.left,clientY:s[1]+b.top}))},X=()=>60+R()*980,Y=()=>60+R()*780;
const sets={普通:()=>{},透明色:()=>{S.ci=2},選取:()=>{setSel([encPoly([[200,150],[900,250],[700,750],[250,600],[200,150]])])},對稱:()=>{S.ruler={t:'sym',c:2,x:550,y:450,a:0,n:2,m:1,on:1}},邊緣:()=>{layerOf(S.lay).m={...layerOf(S.lay).m,ef:[6,'#ffffff']};doc.touch()},半透明:()=>{S.opt.fig.a=.5},蒙版:()=>{if(!layerOf(l0).mask)addMask();S.mk=true;o.蒙版中=!!editMask()}};
const tools=[['fig',0],['fig',1],['fig',2],['fig',3],['fig',7],['fig',11],['grad',0],['grad',3]],m0=layerOf(S.lay).m,l0=S.lay;let q=0;
for(const k in sets)for(const[t,i]of tools){S.ci=0;S.mk=false;S.ruler=null;if(S.sel)setSel(null);S.opt.fig.a=1;layerOf(l0).m=m0;S.opt.fig.sz=[4,20,60][R()*3|0];S.lay=l0;doc.touch();doc.render();sets[k]();setTool(t,i);const n=k+t+i;send('pointerdown',X(),Y());for(let j=0;j<5;j++){send('pointermove',X(),Y());check(n);
if(j===2&&q++%3===0){const a=[],x=X(),y=Y();for(let z=0;z<4;z++)a.push(Math.round((x+z*40)*4),Math.round((y+z*25)*4),200);doc.place({i:'peer'+q,t:Date.now()+q,l:l0,k:'b',b:{k:'pen',sz:30},c:'#00aa55',a:1,p:enc(a,3)});check(n+'朋友')}}
if(q%5===0)view.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:5,pointerType:'pen'}));else send('pointerup',X(),Y());const[[d,m],[e]]=screen();if(m>1||e){o.結束後不同++;if(o.例子.length<6)o.例子.push([n,'結束',d,m,e])}if(R()<.5){undo();check(n+'復原')}}
S.mk=false;S.ci=0;S.ruler=null;layerOf(l0).m=m0;S.lay=l0;for(const i of[9,10]){setTool('fig',i);for(let j=0;j<5;j++){const x=X(),y=Y();send('pointerdown',x,y);send('pointerup',x,y);if(PL)PL.dirty=true;if(PL)plDraw();check('折線'+i);o.折線=(o.折線||0)+(PL&&PL.box?1:0)}plEnd(false);check('折線完成'+i)}
return o'''.replace('SEED', sys.argv[2] if len(sys.argv) > 2 else '1')), ensure_ascii=False), [x for x in p.ws.log if '連線' not in x][:3])
finally: p.close()
