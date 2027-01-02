# 直線、長方形、橢圓拖曳預覽的每幀時間，和各步驟花的時間。python perf/figtime.py <資料夾> [尺寸] [只測名稱含這個字的]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p=Page(sys.argv[1],sys.argv[2] if len(sys.argv)>2 else '2400x1700',4)
try:
    r=p.ws.js(r'''await benchFill(5);const W=doc.w,H=doc.h,fr=()=>new Promise(requestAnimationFrame),o={},T={};
const send=(t,x,y)=>{const s=toScreen(x*W,y*H),b=view.getBoundingClientRect();view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:5,pointerType:'pen',button:t==='pointermove'?-1:0,buttons:t==='pointerup'?0:1,pressure:.6,clientX:s[0]+b.left,clientY:s[1]+b.top}))};
const wrap=(ob,k)=>{const f=ob[k];ob[k]=function(...a){const t=performance.now();try{return f.apply(this,a)}finally{T[k]=(T[k]||0)+performance.now()-t}}};for(const k of ['apply','render','draw','copy','area','touch'])if(Doc.prototype[k])wrap(Doc.prototype,k);
const med=a=>{a=[...a].sort((x,y)=>x-y);return[Math.round(a[a.length>>1]),Math.round(a[Math.floor(a.length*.95)]),Math.round(a[a.length-1])]};
for(const[n,i,fm]of[['直線',0,0],['長方形',1,0],['橢圓',2,0],['長方形填滿',1,1],['長方形填滿加框',1,2],['橢圓填滿',2,1]].filter(x=>!ONLY||x[0].includes(ONLY))){S.opt.fm=fm;setTool('fig',i);for(const k in T)delete T[k];const F=[];for(let g=0;g<3;g++){await new Promise(r=>setTimeout(r,250));send('pointerdown',.15,.15);let l=await fr();for(let k=1;k<=24;k++){send('pointermove',.15+.7*k/24,.15+.7*k/24);const m=await fr();F.push(m-l);l=m}send('pointerup',.85,.85);await new Promise(r=>setTimeout(r,200));undo()}o[n]=[med(F),Object.fromEntries(Object.entries(T).map(([k,v])=>[k,+(v/72).toFixed(1)]))]}S.opt.fm=0;return o'''.replace('ONLY',json.dumps(sys.argv[3] if len(sys.argv)>3 else '')))
    for k,v in r.items():print(k,'中位/p95/最長',v[0],'每幀',v[1])
    print([x for x in p.ws.log if '連線' not in x][:2])
finally:p.close()
