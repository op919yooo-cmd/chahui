# 大筆刷途中每一步：分格更新的畫面要和整張重新合成相同；收筆、復原、重做也是。python perf/hugecheck.py <資料夾>
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], '1300x1000')
try:
    r = p.ws.js(r'''await benchFill(4);const px=c=>new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer),out={},R=rng(9);
const cmp=()=>{doc.render();const a=px(doc.comp).slice(),s=px(doc.show);let n=0;for(let i=0;i<a.length;i++)if(a[i]!==s[i])n++;const f=px(doc.flat?doc.comp:doc.comp);doc.touch();doc.render();const b=px(doc.comp);for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;return n};
const send=(t,x,y,q)=>{const s=toScreen(x,y),b=view.getBoundingClientRect();view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:5,pointerType:'pen',button:t==='pointermove'?-1:0,buttons:t==='pointerup'?0:1,pressure:q,clientX:s[0]+b.left,clientY:s[1]+b.top}))};
const kinds={普通:()=>{},半透明:()=>{cur().a=.5},對稱:()=>{S.ruler={t:'sym',c:1,x:650,y:500,a:0,n:2,m:1,on:1}},選取:()=>{S.sel=[encPoly([[200,150],[1000,300],[800,900],[250,700],[200,150]])]},柔邊選取:()=>{S.sel=[encPoly([[200,150],[1000,300],[800,900],[250,700],[200,150]])];S.sel.f=40}};
for(const[t,i]of [['pen',0],['pen',2],['pen',4],['erase',0],['brush',6]])for(const k in kinds)for(const z of [30,160,500]){S.sel=null;S.ruler=null;setTool(t,i);const a0=cur().a;setSize(z);kinds[k]();
 let x=R()*900+200,y=R()*600+200,bad=0;send('pointerdown',x,y,.5);for(let j=0;j<9;j++){x+=(R()-.5)*260;y+=(R()-.5)*260;send('pointermove',x,y,.2+R()*.8);doc.render();if(j%3===2)bad+=cmp()}send('pointerup',x,y,0);bad+=cmp();const l=layerOf(S.lay),h=px(l.cv).slice();undo();bad+=cmp();redo();bad+=cmp();const g=px(l.cv);for(let q=0;q<g.length;q++)if(g[q]!==h[q])bad++;cur().a=a0;
 const D=new Doc(doc.w,doc.h,'');D.bg2=false;const key=t+i+k+z;if(bad)out[key]=bad;out.n=(out.n||0)+1}
S.sel=null;S.ruler=null;const l=layerOf(S.lay),D=new Doc(doc.w,doc.h,'');await D.load([...doc.known.values()].map(o=>JSON.parse(JSON.stringify(bareOp(o)))));const a=px(l.cv),b=px(D.layer(l.id).cv);let n=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;out.重播差=n;out.暫存乾淨=doc.pool.every(c=>!px(c).some(v=>v));return out''')
    print(json.dumps(r, ensure_ascii=False), [x for x in p.ws.log if '連線' not in x and 'nostr' not in x][:3])
finally: p.close()
