# 每種筆畫完後，暫存畫布要清乾淨，否則殘墨會混進之後的筆劃。python perf/dirt.py <資料夾> <種子>
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p=Page(sys.argv[1],'1300x1000',1)
try:
    print(sys.argv[1][-3:],json.dumps(p.ws.js(r'''const px=c=>new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer),out={n:0,殘留:0,筆:{}},R=rng(SEED),D=new Doc(doc.w,doc.h,''),L=D.layer('x');
const B=[];for(const t of TOOLS)for(const s of t.subs)if(s.b&&t.id!=='blend')B.push([t.id+s.n,s]);const t0=performance.now();let q=0;
while(performance.now()-t0<34000){const[n,s]=B[q++%B.length],b=normBrush({...s.b,sz:[40,160,500][R()*3|0]}),x0=R()*900+200,y0=R()*600+200,pts=[];let x=x0,y=y0;for(let j=0;j<6;j++){pts.push(Math.round(x*4),Math.round(y*4),50+R()*200|0);x+=(R()-.5)*260;y+=(R()-.5)*260}
const op={i:'z'+q+SEED,k:'b',b:JSON.parse(JSON.stringify({...s.b,sz:b.sz})),c:'#1d1d24',a:1,p:'',_p:pts};const st=runStroke(D,op,L.cv);st.free();if(D.pool.some(c=>px(c).some(v=>v))){out.殘留++;out.筆[n]=(out.筆[n]||0)+1;D.pool.length=0}out.n++}return out'''.replace('SEED',sys.argv[2])),ensure_ascii=False))
finally: p.close()
