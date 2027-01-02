# 選取範圍各動作按下去佔用多久：python perf/seltime.py <資料夾> [尺寸] [降速]。中位數，毫秒
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '2894x4093', float(sys.argv[3]) if len(sys.argv) > 3 else 4)
try:
    for k, v in p.ws.js(r'''await new Promise(r=>setTimeout(r,1500));const W=doc.w,H=doc.h,o={},wait=()=>new Promise(r=>setTimeout(r,60)),blob=(x,y,r)=>{const q=[];for(let i=0;i<120;i++){const a=i/120*6.2832,b=r*(1+.2*Math.sin(a*7));q.push([W*x+Math.cos(a)*b*W,H*y+Math.sin(a)*b*H])}return [encPoly(q)]};
const go=async(n,s,f)=>{const v=[];for(let i=0;i<5;i++){S.sel=s;await wait();const a=performance.now();f(i);v.push(performance.now()-a)}o[n]=Math.round(v.sort((a,b)=>a-b)[2])};S.opt.spz=60;S.opt.spp=0;const e={pressure:.5,pointerType:'pen'};
for(const[n,r]of[['小',.08],['大',.35]]){const s=blob(.4,.4,r),b=blob(.5,.45,r);await go(n+' 反轉',s,()=>invertSel());await go(n+' 擴張',s,()=>growSel(6));await go(n+' 縮小',s,()=>growSel(-6));await go(n+' 追加',s,()=>combine(b,1));await go(n+' 刪除',s,()=>combine(b,2));await go(n+' 交集',s,()=>combine(b,3));
for(const[k,d]of[['選取筆 加',false],['選取筆 減',true]]){const v=[];for(let i=0;i<5;i++){S.sel=s;const t=selPen([W*.4,H*.4],e,d);for(let j=1;j<12;j++)t.move([W*(.4+r*j/10),H*(.4+r*j/20)],e);await wait();const a=performance.now();t.end();v.push(performance.now()-a)}o[n+' '+k]=Math.round(v.sort((a,b)=>a-b)[2])}}return o''').items(): print(k, v)
finally: p.close()
