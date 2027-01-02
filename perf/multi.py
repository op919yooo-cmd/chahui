# 多人同時畫：自己一直畫，朋友的筆劃用真正的訊息格式、帶 80 毫秒延遲送進來。python perf/multi.py <資料夾> [尺寸] [降速] [情況,…] [筆：pen／brush]
# 每幀 中位數／p95／最長；收到＝處理一則朋友訊息最久；收筆＝自己放開筆最久；重播＝因為先後順序倒退重畫的次數
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
v = sys.argv[2:] + ['2400x1700', '4', '', 'pen'][len(sys.argv) - 2:]
p = Page(sys.argv[1], v[0], float(v[1]))
try:
    for k, o in p.ws.js(r'''let z=77;const R=()=>(z=Math.imul(z^z>>>15,0x2c1b3c6d)+0x9e3779b9|0,(z>>>0)/4294967296),W=doc.w,H=doc.h,fr=()=>new Promise(requestAnimationFrame),only='ONLY',out={},PEN='PENX';await benchFill(5);await new Promise(r=>setTimeout(r,1500));await fr();
const box=view.getBoundingClientRect(),send=(t,q)=>{const s=toScreen(q[0],q[1]);view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:9,pointerType:'pen',button:t==='pointermove'?-1:0,buttons:t==='pointerup'?0:1,pressure:.6,clientX:box.left+s[0],clientY:box.top+s[1]}))},path=()=>{const x=W*(.15+R()*.6),y=H*(.15+R()*.6),a=R()*6.28,r=W*.13;return k=>[x+Math.cos(a)*r*k*1.6+Math.sin(k*7)*r*.3,y+Math.sin(a)*r*k*1.6+Math.cos(k*7)*r*.3]};
let reb=0;const rb=doc.rebuild;doc.rebuild=function(...a){if(!this.loading)reb++;return rb.apply(this,a)};const mine=S.lay;
const go=async(n,lays)=>{if(only&&!only.split(',').includes(n))return;fit();await new Promise(r=>setTimeout(r,400));setTool(PEN==='brush'?'brush':'pen',0);setSize(PEN==='brush'?60:14);S.sel=null;S.opt.grid.sn=0;reb=0;const Q=[],F=[],ups=[];let mx=0,mo=0,t0=performance.now(),id=0;const pr=l=>l==='同'?mine:l==='下'?'l1':'Lbench4';
const fs=lays.map((l,i)=>({lay:pr(l),p:'peer'+i,k:-i*9,n:0}));fs.forEach(f=>peers.set(f.p,{n:f.p,c:'#ff0000'}));
const B=slimBrush({...cur().b});const friend=f=>{f.k++;if(f.k<0)return;if(f.k===0||!f.w){f.w=path();f.pts=[];f.sent=0;f.len=26+(R()*14|0);f.i=f.p+'.'+Date.now().toString(36)+id++;f.k=0;f.h={i:f.i,t:tick(),l:f.lay,k:'b',b:B,c:'#228844',a:1}}
for(let j=0;j<4;j++){const q=f.w((f.k+j/4)/f.len);f.pts.push(...q4([q[0],q[1],.6]))}const at=performance.now()+80;if(f.k%3===0){const m={t:'s',i:f.i,p:f.pts.slice(f.sent)};if(!f.sent)m.h=f.h;f.sent=f.pts.length;Q.push([at,m,f.p])}if(f.k>=f.len){Q.push([at,{t:'o',o:{...f.h,t:tick(),p:enc(f.pts,3)}},f.p]);f.w=null;f.k=-3;f.n++}};
let my=null,mk=0,ml=30,last=await fr();for(let g=0;g<110;g++){if(!my&&g%4===0){my=path();mk=0;ml=22+(R()*10|0);send('pointerdown',my(0))}else if(my){mk++;for(let j=1;j<=4;j++)send('pointermove',my((mk+j/4)/(ml+1)));if(mk>=ml){const a=performance.now();send('pointerup',my(1));ups.push(performance.now()-a);my=null}}
fs.forEach(friend);const now=performance.now();while(Q.length&&Q[0][0]<=now){const q=Q.shift(),a=performance.now();onMsg(JSON.parse(JSON.stringify(q[1])),q[2]);const d=performance.now()-a;if(q[1].t==='o')mo=Math.max(mo,d);else mx=Math.max(mx,d)}
const c=await fr();F.push(c-last);last=c}if(my)send('pointerup',my(1));for(const q of Q)onMsg(q[1],q[2]);await fr();fs.forEach(f=>peers.delete(f.p));F.sort((a,b)=>a-b);const r=Math.round;out[n]=r(F[55])+'／'+r(F[104])+'／'+r(F[109])+'  收到 途中'+r(mx)+' 完成'+r(mo)+'  收筆 '+r(Math.max(...ups))+'  重播 '+reb+'  朋友畫 '+fs.reduce((s,f)=>s+f.n,0)+' 筆'};
await go('只有自己',[]);await go('1人 別的圖層',['上']);await go('1人 下面圖層',['下']);await go('1人 同圖層',['同']);await go('3人 各圖層',['上','下','同']);await go('3人 同圖層',['同','同','同']);
const ops=[...doc.layers.values()].flatMap(l=>l.ops).map(o=>JSON.parse(JSON.stringify(bareOp(o)))),D=new Doc(W,H,doc.bg),px=c=>{const d=new Uint32Array(c.ctx.getImageData(0,0,W,H).data.buffer);let h=5;for(let i=0;i<d.length;i++)h=Math.imul(h^d[i],16777619)+i|0;return h};for(const l of doc.layers.values())D.layer(l.id).m=l.m;await D.load(ops);out.重播後不同的圖層=[...doc.layers.keys()].filter(k=>px(D.layers.get(k).cv)!==px(doc.layers.get(k).cv)).length+' 個，共 '+ops.length+' 筆';return out'''.replace('ONLY', v[2]).replace('PENX', v[3])).items(): print(k, o)
    if [x for x in p.ws.log if '連線' not in x]: print(p.ws.log[:3])
finally: p.close()
