# 開始移動／變形、複製要停多久：python perf/xftime.py <資料夾> [尺寸]（降速 4 倍，5 個圖層）。中位數，毫秒；「拖曳」是有選取時每幀
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '2894x4093', 4)
try:
    for k, v in p.ws.js(r'''await benchFill(5);await new Promise(r=>setTimeout(r,1500));const W=doc.w,H=doc.h,fr=()=>new Promise(requestAnimationFrame),o={},mid=v=>Math.round(v.sort((a,b)=>a-b)[v.length>>1]);setTool('move',0);
const idle=async()=>{for(let k=0;k<6;k++)await fr();await new Promise(r=>setTimeout(r,250))},poly=(a,b)=>[encPoly([[W*a,H*a],[W*b,H*a],[W*b,H*b],[W*a,H*b]])];
for(const[n,s]of[['整層',null],['選取小',poly(.3,.45)],['選取大',poly(.1,.9)]]){S.sel=s;const M=[],X=[],C=[],F=[];for(let i=0;i<5;i++){await idle();let a=performance.now();const m=moveLayer([400,400]);M.push(performance.now()-a);for(let k=0;k<6;k++)await fr();let l=await fr();for(let k=0;k<4;k++){m.move([400+k*9,400]);const q=await fr();F.push(q-l);l=q}m.cancel();await idle();a=performance.now();startTransform(true);X.push(performance.now()-a);endTransform(false);await idle();a=performance.now();copy(false,true);C.push(performance.now()-a)}
o[n+' 移動按下']=mid(M);o[n+' 變形開始']=mid(X);o[n+' 複製']=mid(C);o[n+' 拖曳每幀']=mid(F)}return o''').items(): print(k, v)
finally: p.close()
