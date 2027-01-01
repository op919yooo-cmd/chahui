# 複製圖層：副本要和原圖相同，從紀錄重播、朋友亂序收到、復原重做後也要相同。python perf/clonecheck.py <資料夾> [種子]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], '700x560', 1)
try:
    r = p.ws.js(r'''let z=SEED;const R=()=>(z=Math.imul(z^z>>>15,0x2c1b3c6d)+0x9e3779b9|0,(z>>>0)/4294967296),n=k=>R()*k|0,pick1=a=>a[n(a.length)],W=doc.w,H=doc.h;
const px=c=>new Uint32Array(c.ctx.getImageData(0,0,W,H).data.buffer),dif=(a,b)=>{let d=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])d++;return d};
const B=[];for(const t of TOOLS)for(const s of t.subs)if(s.b)B.push([t.id+s.n,s]);const C=()=>'#'+[0,0,0].map(()=>n(256).toString(16).padStart(2,'0')).join('');let sq=0;
const poly=()=>encPoly([[n(W/2),n(H/2)],[W/2+n(W/2),n(H/2)],[W-n(200),H-n(200)],[n(W/2),H-n(150)]]),stroke=(l,q)=>{const a=[];let x=R()*W,y=R()*H;for(let j=0;j<5;j++){a.push(Math.round(x*4),Math.round(y*4),60+n(190));x+=(R()-.5)*260;y+=(R()-.5)*260}const o={i:opId(),t:tick(),l,k:'b',b:JSON.parse(JSON.stringify({...q[1].b,sz:pick1([14,30,60])})),c:C(),a:.4+R()*.6,p:enc(a,3)};if(R()<.2)o.y={n:2,m:1,x:W/2,y:H/2};if(R()<.2){o.s=[poly()];if(R()<.5)o.sf=12}if(R()<.15)o.al=1;return o};
const extra=l=>{const k=n(5),o={i:opId(),t:tick(),l};return k===0?{...o,k:'f',c:C(),a:.7,f:[poly()]}:k===1?{...o,k:'clr',s:[poly()]}:k===2?{...o,k:'lc',c:C()}:k===3?{...o,k:'f',c:'',a:.5,f:[poly()],s:[poly()]}:{...o,k:'f',c:C(),a:1,f:[poly()],s:[poly()],sf:20}};
const o={組數:0,用過的筆:0,和原圖不同:0,重播不同:0,朋友不同:0,朋友原圖不同:0,重做不同:0,復原後還在:0,蒙版不同:0,走新做法:0,例子:[]},used=new Set();if(Doc.prototype.cloneInto){const f=Doc.prototype.cloneInto;Doc.prototype.cloneInto=function(...a){const r=f.apply(this,a);if(r)o.走新做法++;return r}}
const bad=(k,g,d,s)=>{o[k]++;if(o.例子.length<8)o.例子.push([k,g,d,s])};
for(let g=0;g<COUNT;g++){setMulti([]);addLayer();const src=layerOf(S.lay);for(let j=0;j<3;j++){const q=B[(g*3+j+SEED*7)%B.length];used.add(q[0]);commit(stroke(src.id,q))}for(let j=0;j<2;j++)if(R()<.6)commit(extra(src.id));if(R()<.4){commit(stroke(src.id,pick1(B)));undo()}if(R()<.3){addMask();doc.tree();const k=src.mask;S.mk=false;commit({...stroke(k.id,B[0]),c:'#000000'})}if(R()<.25){addLayer();commit(stroke(S.lay,pick1(B)));await mergeDown();S.lay=src.id}
S.lay=src.id;const names=src.ops.map(q=>q.k+(q.b?q.b.k:'')+(q.u?'u':'')).join();dupLayer();const c=layerOf(S.lay),a=px(src.cv),b=px(c.cv);o.組數++;let d=dif(a,b);if(d)bad('和原圖不同',g,d,names);
doc.tree();if(src.mask){d=!c.mask?-1:dif(px(src.mask.cv),px(c.mask.cv));if(d)bad('蒙版不同',g,d,names)}
const F=new Doc(W,H,doc.bg);for(const l of doc.layers.values())F.layer(l.id).m={...l.m};const all=[...doc.known.values()].map(q=>{const x=JSON.parse(JSON.stringify(bareOp(q)));return x});for(let i=all.length-1;i>0;i--){const j=n(i+1);[all[i],all[j]]=[all[j],all[i]]}for(const q of all)if(q.l===c.id||q.l===src.id||all.some(m=>(m.k==='mg'||m.k==='am')&&(m.l===src.id||m.l===c.id)&&(m.fr===q.l||m.ma===q.l)))F.insert(q);
d=dif(b,px(F.layers.get(c.id).cv));const e=dif(a,px(F.layers.get(src.id).cv));if(d)bad('朋友不同',g,d,names);if(e)bad('朋友原圖不同',g,e,names);
if(R()<.5)commit(stroke(c.id,pick1(B))),undo();d=dif(b,px(c.cv));if(d)bad('重做不同',g,d,'畫了又復原 '+names);doc.build(c);d=dif(b,px(c.cv));if(d)bad('重播不同',g,d,names);undo();if(!c.m.del)bad('復原後還在',g,0,names);redo();if(c.m.del||dif(b,px(c.cv)))bad('重做不同',g,dif(b,px(c.cv)),names);
for(const l of [src,c]){applyMeta(l.id,{...l.m,del:1},[tick(),'zz'])}S.lay='l1';S.undo.length=0;S.redo=[]}
o.用過的筆=used.size+'/'+B.length;return o'''.replace('SEED', str(int(sys.argv[2]) if len(sys.argv) > 2 else 1)).replace('COUNT', sys.argv[3] if len(sys.argv) > 3 else '24'))
    print(json.dumps(r, ensure_ascii=False), p.ws.log)
finally: p.close()
