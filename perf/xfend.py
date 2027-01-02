# 變形按「確定」後最長一幀，和全部算完的時間：python perf/xfend.py <資料夾> [尺寸] [降速] [項目,…] [次數]。中位數，毫秒
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '2894x4093', float(sys.argv[3]) if len(sys.argv) > 3 else 4)
try:
    for k, v in p.ws.js(r'''await benchFill(5);await new Promise(r=>setTimeout(r,1500));const W=doc.w,H=doc.h,fr=()=>new Promise(requestAnimationFrame),o={},mid=v=>Math.round(v.sort((a,b)=>a-b)[v.length>>1]);setTool('move',0);
const rest=async()=>{for(let k=0;k<6;k++)await fr();await new Promise(r=>setTimeout(r,350))},s=[encPoly([[W*.2,H*.2],[W*.6,H*.2],[W*.6,H*.6],[W*.2,H*.6]])];
const N3=NN,only=ONLY,go=async(n,sel,q)=>{if(only&&!only.includes(n))return;const F=[],D=[];for(let i=0;i<N3;i++){await rest();S.sel=sel;startTransform(true);typeof q==='function'?q():Object.assign(T,q);xfTouch();await rest();let l=await fr(),m=0;const t0=l;endTransform(true);let e=0;for(let k=0;k<400;k++){const c=await fr();m=Math.max(m,c-l);l=c;if(!doc.busy&&!e)e=c-t0;if(e&&k>10&&c-t0>e+250)break}F.push(m);D.push(e);await rest();undo();await doc.idle()}S.sel=null;o[n]='最長一幀 '+mid(F)+'  算完 '+mid(D)};
await go('放大',null,{sx:1.2,sy:1.2});await go('縮小',null,{sx:.7,sy:.7});await go('旋轉',null,{r:.3});await go('選取 放大',s,{sx:1.2,sy:1.2});await go('平移',null,{tx:90,ty:50});
const quad=()=>{freeQuad(true);quadSet(T.q.map((v,i)=>i<2?v+W*.1:v))},mesh=()=>{meshOn(true);meshSet(T.g.map((v,i)=>i===10?v+W*.1:v))};await go('自由變形',null,quad);await go('網格變形',null,mesh);await go('選取 自由變形',s,quad);doc.insert({i:'edge1',t:tick(),l:S.lay,k:'b',b:{k:'pen',sz:60},c:'#223344',a:1,p:enc([0,H*2,200,W*4,H*2,200],3)});await go('碰到邊緣 放大',null,{sx:1.2,sy:1.2});await go('碰到邊緣 旋轉',null,{r:.3});return o'''.replace('NN', sys.argv[5] if len(sys.argv) > 5 else '3').replace('ONLY', repr(sys.argv[4].split(',')) if len(sys.argv) > 4 and sys.argv[4] else 'null')).items(): print(k, v)
finally: p.close()
