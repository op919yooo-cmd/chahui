# 硬邊筆的圓邊緣誤差：python perf/edge.py <資料夾>…　誤差＝邊緣像素的 alpha 和沿實際路徑的真正覆蓋面積（8×8 細分）相差的平均
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from concurrent.futures import ThreadPoolExecutor
from run import Page
JS = r'''const out={};for(const sz of [1,3,8,30,100,400]){const d=new Doc(doc.w,doc.h,'#ffffff');d.layer('l1').m=cleanMeta({n:'a',o:1});
const R=sz>200?300:Math.max(60,sz*1.5),cx=800.3,cy=600.2,N=Math.round(R/2),p=[];for(let i=0;i<=N;i++)p.push(...q4([cx+R*Math.cos(i/N*6.28318530718),cy+R*Math.sin(i/N*6.28318530718),1]));
d.insert(cleanOp({i:'e',t:1,l:'l1',k:'b',b:slimBrush({...TOOL.pen.subs[0].b,sz,ps:0}),c:'#000000',a:1,p:enc(p,3)}));d.render();const D=d.layer('l1').cv.ctx.getImageData(0,0,doc.w,doc.h).data;let e=0,n=0,sg=0;
const op=[...d.known.values()][0],T=strokeTrace(op),M=T.length/4-1,ang=i=>{const a=Math.atan2(T[i*4+1]-cy,T[i*4]-cx);return a<0?a+6.28318530718:a},bin=Array.from({length:720},()=>[]);
for(let i=0;i<M;i++){const k=Math.floor(ang(i)/6.28318530718*720);for(let j=-4;j<=4;j++)bin[(k+j+720)%720].push(i)}
const dist=(x,y)=>{let a=Math.atan2(y-cy,x-cx);if(a<0)a+=6.28318530718;let m=1e9;for(const i of bin[Math.min(719,Math.floor(a/6.28318530718*720))]){const k=i*4,x0=T[k],y0=T[k+1],dx=T[k+4]-x0,dy=T[k+5]-y0,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((x-x0)*dx+(y-y0)*dy)/l)):0;m=Math.min(m,(x-x0-t*dx)**2+(y-y0-t*dy)**2)}return Math.sqrt(m)};
for(let y=0;y<doc.h;y++)for(let x=0;x<doc.w;x++){if(Math.abs(Math.abs(Math.hypot(x+.5-cx,y+.5-cy)-R)-sz/2)>2)continue;if(Math.abs(dist(x+.5,y+.5)-sz/2)>.8)continue;let c=0;for(let j=0;j<8;j++)for(let i=0;i<8;i++)if(dist(x+(i+.5)/8,y+(j+.5)/8)<=sz/2)c++;c/=64;if(c<=0||c>=1)continue;const a=D[(y*doc.w+x)*4+3]/255;e+=Math.abs(a-c);sg+=a-c;n++}
out[sz+'px']=[+(e/n*100).toFixed(1),+(sg/n*100).toFixed(1)]}return out'''
def go(r):
    p = Page(r, '1600x1200')
    try: return p.ws.js(JS), p.ws.log
    finally: p.close()
with ThreadPoolExecutor(3) as x:
    for r, v in zip(sys.argv[1:], x.map(go, sys.argv[1:])): print(r[-8:], '[平均誤差%, 偏硬(+)/偏軟(-)%]', json.dumps(v[0]), v[1][:2] or '')
