# 填色：按下後主畫面停住多久、多久看得到顏色。python perf/filltime.py <資料夾> [尺寸] [降速]。降速只影響主執行緒，比「看到」要用 1
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '2400x1700', int(sys.argv[3]) if len(sys.argv) > 3 else 4)
try:
    r = p.ws.js(r'''await benchFill(5);const W=doc.w,H=doc.h,fr=()=>new Promise(requestAnimationFrame),wait=t=>new Promise(r=>setTimeout(r,t)),o={};
const send=(t,x,y)=>{const s=toScreen(x,y),b=view.getBoundingClientRect();view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:5,pointerType:'pen',button:t==='pointermove'?-1:0,buttons:t==='pointerup'?0:1,pressure:.6,clientX:s[0]+b.left,clientY:s[1]+b.top}))};
S.opt.tol=8;S.opt.gap=2;S.opt.grow=1;S.opt.cont=true;S.opt.encr=false;addLayer('色');for(const[x,y]of[[.25,.25],[.55,.3],[.3,.6],[.6,.62]]){const q=[[x,y],[x+.15,y],[x+.15,y+.15],[x,y+.15],[x,y]].flatMap(v=>[Math.round(v[0]*W*4),Math.round(v[1]*H*4),255]);doc.insert({i:opId(),t:tick(),l:S.lay,k:'b',b:{k:'pen',sz:14,ps:0},c:'#101010',a:1,p:enc(q,3),sh:1})}await wait(600);
const go=async(n,f)=>{const q=[];for(let k=0;k<5;k++){S.col[0]=k%2?'#ff8080':'#80c0ff';await wait(300);await fr();const had=doc.known.size,s0=S.sel,t0=performance.now();let last=t0,mx=0,seen=0;f();for(let i=0;i<400;i++){await fr();const t=performance.now();mx=Math.max(mx,t-last);last=t;if(!seen&&(doc.known.size>had||S.sel!==s0)&&doc.dirty.empty)seen=t-t0;if(seen&&i>5)break}q.push([Math.round(mx),Math.round(seen)]);if(doc.known.size>had)undo();setSel(null);await wait(200)}q.sort((a,b)=>a[0]-b[0]);o[n]={停住:q[2][0],最長:q[4][0],看到:q.map(v=>v[1]).sort((a,b)=>a-b)[2]}};
const tap=()=>{send('pointerdown',W*.5,H*.5);send('pointerup',W*.5,H*.5)},ring=()=>{const c=[[.1,.1],[.9,.12],[.88,.9],[.12,.88],[.1,.1]];send('pointerdown',c[0][0]*W,c[0][1]*H);for(let i=0;i<4;i++)for(let j=1;j<=4;j++)send('pointermove',(c[i][0]+(c[i+1][0]-c[i][0])*j/4)*W,(c[i][1]+(c[i+1][1]-c[i][1])*j/4)*H);send('pointerup',c[0][0]*W,c[0][1]*H)};
setTool('fill',0);await go('填充 全部',tap);setTool('fill',1);await go('填充 本層',tap);setTool('wand',0);await go('自動選取',tap);setTool('fill',4);await go('圍起來填色',ring);const small=()=>{const c=[[.22,.22],[.44,.22],[.44,.44],[.22,.44],[.22,.22]];send('pointerdown',c[0][0]*W,c[0][1]*H);for(let i=0;i<4;i++)for(let j=1;j<=4;j++)send('pointermove',(c[i][0]+(c[i+1][0]-c[i][0])*j/4)*W,(c[i][1]+(c[i+1][1]-c[i][1])*j/4)*H);send('pointerup',c[0][0]*W,c[0][1]*H)};await go('圍起來填色 小範圍',small);return o''')
    for k, v in r.items(): print(k, json.dumps(v, ensure_ascii=False))
    print(p.ws.log)
finally: p.close()
