# 填色與自動選取各步驟的時間，降速 4 倍，各 7 次取中位數。python perf/flood.py <資料夾> [尺寸] [圖層]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '2400x1700', 4)
try:
    r = p.ws.js(r'''await benchFill(%s);await new Promise(r=>setTimeout(r,4000));const W=doc.w,H=doc.h,out={},med=a=>Math.round([...a].sort((x,y)=>x-y)[a.length>>1]*10)/10;
let M={};const wrap=(o,n,l)=>{const f=o[n];o[n]=function(...a){const t=performance.now();try{return f.apply(this,a)}finally{M[l||n]=(M[l||n]||0)+performance.now()-t}}};for(const k of ['flat','insert','place','apply','render'])wrap(Doc.prototype,k);
const F={flood,trace,dilate,refImage,commit};for(const k in F){const f=F[k];const g=function(...a){const t=performance.now();try{return f.apply(this,a)}finally{M[k]=(M[k]||0)+performance.now()-t}};(0,eval)(k+'=window.__x',window.__x=g)}
const O=S.opt;out.設定=[O.tol,O.gap,O.grow,O.cont];for(const[n,rf]of[['填充 全部','all'],['填充 本層','cur']]){const T=[],P={};for(let k=0;k<7;k++){M={};setTool('fill',rf==='all'?0:1);const s=toScreen(W*.05,H*.05),b=view.getBoundingClientRect(),ev=t=>view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:5,pointerType:'pen',button:0,buttons:t==='pointerup'?0:1,pressure:.6,clientX:s[0]+b.left,clientY:s[1]+b.top}));const t=performance.now();ev('pointerdown');T.push(performance.now()-t);ev('pointerup');const t2=performance.now();doc.render();M.畫面=performance.now()-t2;for(const k in M)(P[k]=P[k]||[]).push(M[k]);undo();doc.render();await new Promise(r=>setTimeout(r,120))}out[n]={總共:med(T),...Object.fromEntries(Object.entries(P).map(([k,v])=>[k,med(v)]))}}return out''' % (sys.argv[3] if len(sys.argv) > 3 else 5))
    for k, v in r.items(): print(k, json.dumps(v, ensure_ascii=False))
finally: p.close()
