# 混色、塗抹與一般筆印：新舊版逐筆比對像素，含兩筆交錯進行（共用筆尖暫存）與尾段預覽。python perf/mixcheck.py <新> <舊> [種子]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from concurrent.futures import ThreadPoolExecutor
from run import Page
JS = r'''const R=rng(SEED),W=900,H=700,D=new Doc(W,H,''),L=D.layer('x'),out=[],hh=c=>{const d=new Uint32Array(c.getContext('2d').getImageData(0,0,W,H).data.buffer);let h=7;for(const v of d)h=Math.imul(h,31)+v|0;return h};
const C=()=>'#'+[0,0,0].map(()=>(R()*256|0).toString(16).padStart(2,'0')).join('');
for(let i=0;i<25;i++){const a=R()*W,b=R()*H;D.apply(L,{i:'f'+i,k:'f',a:R()<.5?1:.5,c:C(),f:[encPoly([[a,b],[a+R()*400,b+R()*100],[a+R()*300,b+R()*300],[a,b]])]})}
const B=[];for(const t of TOOLS)for(const s of t.subs)if(s.b&&s.b.k!=='pen'&&s.b.k!=='liq')B.push([t.id+s.n,s]);const mixes=B.filter(q=>q[1].b.k==='mix'),wets=B.filter(q=>['blur','smudge'].includes(q[1].b.k));let n=0;
const mk1=q=>{const s=q[1],pts=[];let x=R()*W,y=R()*H;for(let j=0;j<7;j++){pts.push(Math.round(x*4),Math.round(y*4),40+R()*210|0);x+=(R()-.5)*240;y+=(R()-.5)*240}const o={i:'s'+SEED+'.'+(n++),k:'b',b:JSON.parse(JSON.stringify({...s.b,sz:[14,34,60,130][R()*4|0]})),c:C(),a:1,p:'',_p:pts};if(R()<.25)o.y={n:2+(R()*2|0),m:1,x:W/2,y:H/2};if(R()<.25)o.s=[encPoly([[100,80],[800,200],[600,650],[150,500],[100,80]])];return o};
const t0=performance.now();for(let k=0;k<COUNT;k++){const r=R(),q=r<.55?mixes[R()*mixes.length|0]:r<.75?wets[R()*wets.length|0]:B[R()*B.length|0],op=mk1(q);
if(k%3===0){const o2=mk1(mixes[R()*mixes.length|0]),a=new Stroke(D,op,L.cv),b=new Stroke(D,o2,L.cv);for(let i=0;i<7;i++)for(const[s,o]of[[a,op],[b,o2]]){const p=o._p;s.add(p[i*3]/4,p[i*3+1]/4,p[i*3+2]/255);if(!s.direct||s.b.k==='mix'){s.tip=[p[i*3]/4+30,p[i*3+1]/4+20,.6];const d=s.flush();s.peek(d);if(D.V&&i%3===1)out.push(hh(D.V))}}
for(const[s,o]of[[a,op],[b,o2]]){s.settle();s.end();s.flush();out.push(hh(s.W));D.apply(L,o,s)}}else D.apply(L,op);out.push(q[0]+':'+hh(L.cv))}
return[out,Math.round(performance.now()-t0),D.pool.every(c=>!new Uint32Array(c.ctx.getImageData(0,0,W,H).data.buffer).some(v=>v))]'''
seed = sys.argv[3] if len(sys.argv) > 3 else '1'
def one(d):
    p = Page(d, '800x600', 1)
    try: return p.ws.js(JS.replace('SEED', seed).replace('COUNT', '120')), [x for x in p.ws.log if '連線' not in x]
    finally: p.close()
with ThreadPoolExecutor(2) as ex: (a, la), (b, lb) = ex.map(one, sys.argv[1:3])
bad = [i for i in range(len(b[0])) if a[0][i] != b[0][i]]
print('種子', seed, '比對', len(b[0]), '不同', len(bad), [b[0][i] for i in bad[:3]], '毫秒', a[1], b[1], '暫存乾淨', a[2], b[2], la[:2], lb[:2])
