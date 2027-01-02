# 各種筆畫一筆時，每幀實際花的計算時間（合成＋筆刷），新舊交錯。python perf/strokecost.py <新> <舊> [尺寸] [輪數]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
P = [Page(d, sys.argv[3] if len(sys.argv) > 3 else '2400x1700', 4) for d in sys.argv[1:3]]
JS = r'''const W=doc.w,H=doc.h,fr=()=>new Promise(requestAnimationFrame),o={};if(!window.wrapped){window.wrapped=1;const r=Doc.prototype.render;window.cost=[];Doc.prototype.render=function(...a){const t=performance.now(),q=r.apply(this,a);cost.push(performance.now()-t);return q}}
const send=(t,x,y,p)=>{const s=toScreen(x*W,y*H),b=view.getBoundingClientRect();view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:5,pointerType:'pen',button:t==='pointermove'?-1:0,buttons:t==='pointerup'?0:1,pressure:p,clientX:s[0]+b.left,clientY:s[1]+b.top}))},med=a=>a.sort((x,y)=>x-y)[a.length>>1];
for(const[n,t,i,z]of[['筆12','pen',0,12],['筆80','pen',0,80],['筆500','pen',0,500],['水彩40','brush',0,40],['水彩200','brush',0,200],['橡皮80','erase',0,80]]){setTool(t,i);const z0=cur().sz;setSize(z);await new Promise(r=>setTimeout(r,250));cost.length=0;let inp=0;send('pointerdown',.2,.3,.5);await fr();for(let k=1;k<=30;k++){const t0=performance.now();for(let j=0;j<3;j++){const u=(k+j/3)/31;send('pointermove',.2+.6*u,.5-.2*Math.cos(u*9),.5+.3*Math.sin(u*7))}inp+=performance.now()-t0;await fr()}const c=cost.filter(v=>v>.3);o[n]=(c.reduce((a,b)=>a+b,0)+inp)/30;send('pointerup',.8,.5,.3);await new Promise(r=>setTimeout(r,200));undo();setSize(z0);await new Promise(r=>setTimeout(r,120))}return o'''
try:
    for p in P: p.ws.js('await benchFill(5);await new Promise(r=>setTimeout(r,1500))')
    T = [{}, {}]
    for k in range(int(sys.argv[4]) if len(sys.argv) > 4 else 4):
        for i in ([0, 1] if k % 2 else [1, 0]):
            for n, v in P[i].ws.js(JS).items(): T[i].setdefault(n, []).append(v)
    for n in T[0]: a, b = [sorted(t[n])[len(t[n]) // 2] for t in T]; print(f'{n}  現在 {a:.1f}  之前 {b:.1f}  {100 * (a / b - 1):+.0f}%')
finally: [p.close() for p in P]
