# 合併有內容的圖層：按下那一刻、之後最長一幀、多久後畫面換上、每一幀、各步驟（降速 4 倍，毫秒）。python perf/merge.py <資料夾> [尺寸]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '2400x1700', 4)
try:
    r = p.ws.js(r'''await benchFill(5);await new Promise(r=>setTimeout(r,4000));let E=[],t0=0;const wrap=(o,n)=>{const f=o[n];if(f)o[n]=function(...a){const t=performance.now();try{return f.apply(this,a)}finally{const d=performance.now()-t;if(d>3)E.push([Math.round(t-t0),n+(n==='apply'?'/'+a[1].k:''),Math.round(d)])}}};
for(const k of['draw','copy','apply','keep','rebuild','region','key','fill','seen'])wrap(Doc.prototype,k);{const f=drawNav;drawNav=function(){const t=performance.now();f();const d=performance.now()-t;if(d>3)E.push([Math.round(t-t0),'nav',Math.round(d)])}}
const info=[...doc.layers.values()].filter(l=>l.m).map(l=>l.id+' '+l.m.b+' '+l.m.a+' '+l.ops.map(o=>o.k).join()),out={圖層:info},L=['Lbench3','Lbench1'];
for(let k=0;k<2;k++){S.lay=L[k];setMulti([]);for(const[n,f]of[['合併',()=>mergeDown()],['復原',()=>undo()],['重做',()=>redo()]]){for(let j=0;j<3;j++)await new Promise(requestAnimationFrame);E=[];t0=performance.now();await f();const s=performance.now()-t0;let l=performance.now(),m=0,F=[],vis=0;for(let j=0;j<16;j++){const q=await new Promise(requestAnimationFrame);m=Math.max(m,q-l);F.push(Math.round(q-l));l=q;if(!vis&&j&&doc.dirty.empty&&!doc.lazy.on)vis=Math.round(q-t0)}out[n+(k+1)]=['按下',Math.round(s),'最長一幀',Math.round(m),'換上',vis,F.join(' '),E.map(e=>e.join(':')).join(' ')];await new Promise(r=>setTimeout(r,1500))}}return out''')
    for k, v in r.items(): print(k, json.dumps(v, ensure_ascii=False))
finally: p.close()
