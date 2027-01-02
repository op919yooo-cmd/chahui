# 放大縮小、旋轉分段畫和一次畫完逐像素比對：整張填滿雜訊或色塊（碰到四邊），任意角度、反轉、極小到極大、有無選取範圍。python perf/rimcheck.py <資料夾> [尺寸] [種子] [次數]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
v = sys.argv[2:] + ['900x700', '1', '60'][len(sys.argv) - 2:]
p = Page(sys.argv[1], v[0], 1)
try:
    print(v, json.dumps(p.ws.js(r'''let z=SEED*7919+1;const R=()=>(z=Math.imul(z^z>>>15,0x2c1b3c6d)+0x9e3779b9|0,(z>>>0)/4294967296),W=doc.w,H=doc.h,r5=v=>Math.round(v*1e5)/1e5,px=c=>c.ctx.getImageData(0,0,W,H).data,T={次數:0,不同:0,最多:0,例子:[],斜的:0,補邊:0};
const s=mk(W,H),im=s.ctx.createImageData(W,H),u=new Uint32Array(im.data.buffer);for(let i=0;i<u.length;i++)u[i]=(R()*4294967296)>>>0;const rc=rimCells;let used=0;rimCells=(...a)=>{used++;return rc(...a)};
for(let g=0;g<NN;g++){const x=s.ctx;x.clearRect(0,0,W,H);if(g%3===1){x.fillStyle='rgba(200,60,90,.6)';x.fillRect(0,0,W,H);x.fillStyle='#123';x.fillRect(0,H*.3,W,40)}else x.putImageData(im,0,0);
const k=g%5,S=k===3?.02+R()*.25:k===4?2+R()*9:.3+R()*1.6,S2=R()<.5?S:S*(.4+R()*1.2)*(R()<.4?-1:1),a=R()<.15?0:R()<.2?(R()-.5)*.01:R()<.15?Math.PI/2*(1+(R()*3|0)):R()*6.2832,c=Math.cos(a),n=Math.sin(a),m=[S*c,S*n,-S2*n,S2*c,0,0];m[4]=W/2-m[0]*W/2-m[2]*H/2+(R()-.5)*W*(R()<.3?1.4:.2);m[5]=H/2-m[1]*W/2-m[3]*H/2+(R()-.5)*H*(R()<.3?1.4:.2);
const op={i:'r'+g,t:1,l:'q',k:'xf',m:m.map(r5)};if(R()<.3){const q=[];for(let i=0;i<6;i++){const t=i/6*6.2832,d=(.3+R()*.5)*Math.max(W,H);q.push([W/2+Math.cos(t)*d,H/2+Math.sin(t)*d])}op.s=[encPoly(q)]}
const l={id:'q',cv:s,box:Rect.full(W,H)};if(!doc.slowXf({box:l.box,cv:s},op)&&doc.w*doc.h>=Doc.xfMin)T.沒分段=(T.沒分段||0)+1;const u0=used,o=await doc.xfOut(l,op,()=>true),A=mk(W,H);A.ctx.drawImage(s,0,0);doc.apply({cv:A,box:Rect.full(W,H)},op);T.次數++;if(op.m[1]&&op.m[0])T.斜的++;if(used>u0)T.補邊++;
const p=px(A),q=px(o.cv);let d=0,M=0;for(let i=0;i<p.length;i++)if(p[i]!==q[i]){d++;M=Math.max(M,Math.abs(p[i]-q[i]))}if(d){T.不同++;T.最多=Math.max(T.最多,d);if(T.例子.length<3)T.例子.push([g,d,M,op.m.map(v=>+v.toFixed(3)).join(),!!op.s])}}rimCells=rc;return T'''.replace('SEED', v[1]).replace('NN', v[2])), ensure_ascii=False), [x for x in p.ws.log if '連線' not in x][:2])
finally: p.close()
