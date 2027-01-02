# 放大縮小、旋轉拖曳途中每幀多久：python perf/xfdrag.py <資料夾> [尺寸] [降速] [項目,…]。中位數／p95，毫秒。自由變形、網格變形和實際拖曳一樣，內容大時途中用一半解析度，放開再畫清楚
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '2894x4093', float(sys.argv[3]) if len(sys.argv) > 3 else 4)
try:
    for k, v in p.ws.js(r'''await benchFill(5);await new Promise(r=>setTimeout(r,1500));const W=doc.w,H=doc.h,fr=()=>new Promise(requestAnimationFrame),o={};setTool('move',0);
const s=[encPoly([[W*.1,H*.1],[W*.9,H*.1],[W*.9,H*.9],[W*.1,H*.9]])];
const only=ONLY,go=async(n,sel,f)=>{if(only&&!only.split(',').includes(n))return;const F=[];for(let i=0;i<2;i++){S.sel=sel;startTransform(true);for(let k=0;k<12;k++)await fr();let l=await fr();for(let k=1;k<=14;k++){f(k);xfTouch();const c=await fr();if(k>2)F.push(c-l);l=c}endTransform(false);for(let k=0;k<8;k++)await fr();await new Promise(r=>setTimeout(r,300))}S.sel=null;F.sort((a,b)=>a-b);o[n]=Math.round(F[F.length>>1])+'／'+Math.round(F[F.length*.95|0])};
await go('平移',null,k=>{T.tx=k*9});await go('放大',null,k=>{T.sx=T.sy=1+k*.02});await go('縮小',null,k=>{T.sx=T.sy=1-k*.03});await go('旋轉',null,k=>{T.r=k*.03});await go('選取 放大',s,k=>{T.sx=T.sy=1+k*.02});
const warp=async(n,on,f)=>{if(only&&!only.split(',').includes(n))return;const F=[],E=[];for(let i=0;i<2;i++){startTransform(true);on();for(let k=0;k<14;k++)await fr();T.fast=T.b.w*T.b.h*T.ids.length>2e5;let l=await fr();for(let k=1;k<=12;k++){f(k);const c=await fr();if(k>3)F.push(c-l);l=c}T.fast=false;xfTouch();let m=0;for(let k=0;k<6;k++){const c=await fr();m=Math.max(m,c-l);l=c}E.push(m);endTransform(false);for(let k=0;k<8;k++)await fr();await new Promise(r=>setTimeout(r,300))}F.sort((a,b)=>a-b);o[n]=Math.round(F[F.length>>1])+'／'+Math.round(F[F.length*.95|0])+'  放開 '+Math.round(Math.min(...E))+'～'+Math.round(Math.max(...E))};
await warp('自由變形',()=>freeQuad(true),k=>quadSet(T.q.map((v,i)=>i<2?v+6:v)));await warp('網格變形',()=>meshOn(true),k=>meshSet(T.g.map((v,i)=>i===10?v+6:v)));return o'''.replace('ONLY', repr(sys.argv[4] if len(sys.argv) > 4 else ''))).items(): print(k, v)
finally: p.close()
