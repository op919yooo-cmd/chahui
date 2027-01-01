# 圍起來填色各步驟的時間（降速 4 倍，7 次中位數）。python perf/enc.py <資料夾> [尺寸]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '2400x1700', 4)
try:
    r = p.ws.js(r'''await benchFill(5);await new Promise(r=>setTimeout(r,4000));const W=doc.w,H=doc.h,med=a=>Math.round([...a].sort((x,y)=>x-y)[a.length>>1]*10)/10,P={},T=[],out={};let M={};
const box=(i,a,b,c,d)=>doc.insert({i,t:1e6,l:S.lay,k:'b',b:{k:'pen',sz:8},c:'#111111',a:1,p:enc([[a,b],[c,b],[c,d],[a,d],[a,b]].flatMap((q,j,z)=>j?Array.from({length:20},(_,n)=>[z[j-1][0]+(q[0]-z[j-1][0])*n/19,z[j-1][1]+(q[1]-z[j-1][1])*n/19]):[q]).flatMap(q=>[Math.round(q[0]*4),Math.round(q[1]*4),200]),3)});box('e1',W*.3,H*.3,W*.5,H*.6);box('e2',W*.55,H*.35,W*.75,H*.7);doc.render();
for(const n of ['selMask','pageImage','closedIn','closedBox','dilate','spread','trace','commonest','commit']){let f;try{f=(0,eval)(n)}catch{continue}window.__f=function(...a){const t=performance.now();try{return f.apply(this,a)}finally{M[n]=(M[n]||0)+performance.now()-t}};(0,eval)(n+'=window.__f')}
const fl=Doc.prototype.flat;Doc.prototype.flat=function(...a){const t=performance.now();try{return fl.apply(this,a)}finally{M.flat=(M.flat||0)+performance.now()-t}};
const c=Array.from({length:41},(_,i)=>[W*(.5+.42*Math.cos(i/40*6.2832)),H*(.5+.42*Math.sin(i/40*6.2832))]);let f0='';
for(let k=0;k<7;k++){M={};let f=null;const t=performance.now();encFill(c,x=>{f=x});T.push(performance.now()-t);f0=f?hash(f.join('|'))+':'+f.length:'無';for(const n in M)(P[n]=P[n]||[]).push(M[n]);await new Promise(r=>setTimeout(r,100))}
return {總共:med(T),...Object.fromEntries(Object.entries(P).map(([k,v])=>[k,med(v)])),結果:f0}''')
    print(json.dumps(r, ensure_ascii=False))
finally: p.close()
