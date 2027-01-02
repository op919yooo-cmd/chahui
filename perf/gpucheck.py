# 顯示卡預覽（漸層、集中線）和原本的預覽逐像素比對，並檢查放手、取消、朋友同時畫之後畫面正確。python perf/gpucheck.py <資料夾> [種子] [省記憶體版最多放幾張，例如 4.05]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], '900x700', 1)
try:
    r = p.ws.js(r'''let z=SEED;const R=()=>(z=Math.imul(z^z>>>15,0x2c1b3c6d)+0x9e3779b9|0,(z>>>0)/4294967296),fr=()=>new Promise(requestAnimationFrame);await benchFill(5);doc.render();await fr();await fr();
const LEAN=LEANFLAG;if(LEAN)Gpu.max=doc.w*doc.h*LEAN;let leans=0;if(LEAN){const f=Gpu.prototype.showLean;Gpu.prototype.showLean=function(...a){leans++;return f.apply(this,a)}}const W=doc.w,H=doc.h,px=c=>{const k=mk(W,H);k.ctx.drawImage(c,0,0);return k.ctx.getImageData(0,0,W,H).data},cmp=(a,b)=>{let n=0,m=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d){if(d>m)m=d;if(d>2)n++}}return[m,n]};
const real=Gpu.can,L=[...doc.layers.values()].filter(l=>l.m&&!l.m.del&&!l.m.fo&&!l.m.mo),o={組數:0,有用顯示卡:0,最大差:0,差超過2:0,結束後不同:0,例子:[],透明:0};
const modes=['source-over','multiply','screen','overlay','source-over'];
const grad=()=>({i:'zz',t:9e6,l:S.lay,k:'g',p:[R()*W,R()*H,R()*W,R()*H].map(Math.round),r:R()<.5?1:0,s:[[0,'#ff3366'],[1000,R()<.5?'#2244ffcc':'#2244ff00']],a:.3+R()*.7});
const made=[];for(const[n,t,i]of[['漸層','grad',0],['集中線','fig',3]]){setTool(t,i);const f=preview;let got=null;preview=x=>{got=x;f(x)};for(let k=0;k<8;k++){setSel(k%3===2?[encPoly([[R()*W*.3,R()*H*.3],[W*(.6+R()*.4),R()*H*.3],[W*.9,H*.9],[R()*W*.4,H*.8]])]:null);const s=(t,x,y)=>{const q=toScreen(x*W,y*H),b=view.getBoundingClientRect();view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:5,pointerType:'pen',button:t==='pointermove'?-1:0,buttons:1,pressure:.6,clientX:q[0]+b.left,clientY:q[1]+b.top}))};s('pointerdown',R(),R());await fr();s('pointermove',R(),R());await fr();s('pointermove',R(),R());await fr();if(got)made.push([n,JSON.parse(JSON.stringify(got))]);got=null;view.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:5,pointerType:'pen'}));await fr()}preview=f}setSel(null);
for(const[n,ops]of made)for(let k=0;k<3;k++){L.forEach((l,i)=>{l.m={...l.m,b:modes[R()*5|0],a:R()<.5?1:.3+R()*.7,cl:i&&R()<.3?1:0,mo:''}});if(R()<.35){const i=R()*L.length|0;L[i].m={...L[i].m,mo:L[(i+1)%L.length].id};o.蒙版=(o.蒙版||0)+1}doc.touch();doc.render();const l=L[R()*L.length|0].id,q=ops.map(x=>({...x,l,...(k===2?{c:''}:{})}));
Gpu.can=()=>false;preview(q);doc.render();const a=px(doc.comp);noPreview();doc.render();const base=px(doc.comp);
Gpu.can=real;preview(q);if(gpu)o.有用顯示卡++;for(let j=0;j<60&&gpu&&gpu.dirty;j++)await fr();await fr();const b=px(doc.show);o.組數++;const[m,c]=cmp(a,b);if(m>o.最大差)o.最大差=m;o.差超過2+=c;if(c&&o.例子.length<5)o.例子.push([n,k,m,c,q[0].s?1:0,L.map(l=>l.m.b+'/'+l.m.a.toFixed(2)+'/'+(l.m.cl||0))]);
if(R()<.3){doc.insert({i:'f'+o.組數,t:8e6+o.組數,l:L[0].id,k:'b',b:{k:'pen',sz:20},c:'#118833',a:1,p:enc([200,200,200,2400,1800,200],3)});await fr();await fr();await fr();for(let j=0;j<60&&LEAN&&gpu&&gpu.dirty;j++)await fr();const c2=px(doc.show);Gpu.can=()=>false;noPreview();preview(q);doc.render();const a2=px(doc.comp);Gpu.can=real;o.朋友=(o.朋友||0)+1;const w=cmp(a2,c2);o.朋友最大差=Math.max(o.朋友最大差||0,w[0])}
noPreview();await fr();await fr();await fr();if(cmp(px(doc.show),px(doc.comp))[1])o.結束後不同++;const s=px(doc.comp);doc.touch();doc.render();if(cmp(s,px(doc.comp))[0])o.結束後不同++}
o.省記憶體版=leans;return o'''.replace('LEANFLAG', sys.argv[3] if len(sys.argv) > 3 else '0').replace('SEED', str(int(sys.argv[2]) if len(sys.argv) > 2 else 1)))
    print(json.dumps(r, ensure_ascii=False), p.ws.log)
finally: p.close()
