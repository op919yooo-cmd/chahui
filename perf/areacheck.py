# 填充、自動選取、圍起來填色、漏塗補色：新舊版填出來的輪廓比對，加上算到一半就下筆、復原、換房間、背景不能用。python perf/areacheck.py <新> <舊> [種子]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from concurrent.futures import ThreadPoolExecutor
from run import Page
JS = r'''let z=SEED;const R=()=>(z=Math.imul(z^z>>>15,0x2c1b3c6d)+0x9e3779b9|0,(z>>>0)/4294967296),n=k=>R()*k|0,fr=()=>new Promise(requestAnimationFrame),wait=t=>new Promise(r=>setTimeout(r,t)),W=doc.w,H=doc.h,out=[],now=typeof FillJob!=='undefined';if(BAD&&now)FxLine.bad=true;
const send=(t,x,y,o={})=>{const s=toScreen(x,y),b=view.getBoundingClientRect();view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:5,pointerType:'pen',button:t==='pointermove'?-1:0,buttons:t==='pointerup'?0:1,pressure:.6,clientX:s[0]+b.left,clientY:s[1]+b.top,...o}))};
const idle=async()=>{await wait(20);for(let i=0;i<600&&((now&&(areaJob||(areaFx&&areaFx.wait.size)))||doc.lazy.on||!doc.dirty.empty);i++)await wait(5);await fr();await fr()};
const pen=(l,p,sz=6,c='#202020')=>doc.insert({i:'p'+out.length+'.'+(z>>>0)+p.length,t:tick(),l,k:'b',b:{k:'pen',sz},c,a:1,p:enc(p.flatMap(q=>[Math.round(q[0]*4),Math.round(q[1]*4),200]),3)});
const box=(l,x,y,w,h,g)=>{const s=[];const L=(a,b,c,d)=>{for(let i=0;i<=12;i++)s.push([a+(c-a)*i/12,b+(d-b)*i/12])};L(x+g,y,x+w,y);L(x+w,y,x+w,y+h);L(x+w,y+h,x,y+h);L(x,y+h,x,y);pen(l,s)};
addLayer('線');const ln=S.lay;addLayer('色');const co=S.lay;for(let i=0;i<7;i++)box(ln,40+n(W-260),40+n(H-240),60+n(160),60+n(140),n(3)*4);for(let i=0;i<5;i++)pen(ln,Array.from({length:6},()=>[n(W),n(H)]),3+n(6));pen(co,[[100,100],[300,160]],40,'#e0a040');await idle();
const fp=ids=>ids.map(i=>doc.known.get(i)).filter(o=>o&&o.k==='f').map(o=>o.l.slice(0,1)+o.c+hash(o.f.join('|'))+':'+o.f.length+(o.s?'s'+hash(JSON.stringify(o.s)):'')).join(' '),col=['#ff8080','#80c0ff','#90e090','#ffd060'];
for(let g=0;g<COUNT;g++){S.lay=R()<.8?co:ln;S.opt.tol=[2,10,30][n(3)];S.opt.gap=[0,2,5][n(3)];S.opt.grow=[0,1,3][n(3)];S.opt.cont=R()<.85;S.opt.encr=R()<.3;S.opt.gsz=90;S.opt.smode=0;S.ci=0;S.col[0]=col[g%4];const lm=layerOf(ln);lm.m={...lm.m,rf:1};setSel(R()<.25?[encPoly([[60,50],[W-80,70],[W-60,H-60],[50,H-90],[60,50]])]:null);
const k=n(7),had=new Set(doc.known.keys()),x=30+n(W-60),y=30+n(H-60),u=S.undo.length;let extra='';
if(k<3){setTool('fill',k);send('pointerdown',x,y);if(R()<.5)for(let i=1;i<6;i++){send('pointermove',x+(W/2-x)*i/5,y+(H/2-y)*i/5);if(i%2)await fr()}send('pointerup',W/2,H/2)}
else if(k===3){setTool('wand',n(3));send('pointerdown',x,y);send('pointerup',x,y);await idle();extra=S.sel?hash(JSON.stringify(S.sel))+'':'無'}
else if(k<6){setTool('fill',4);const c=[[x*.3+10,y*.3+10],[W-20-n(200),20+n(100)],[W-20-n(100),H-20-n(100)],[20+n(100),H-20-n(150)],[x*.3+10,y*.3+10]];send('pointerdown',...c[0]);for(let i=0;i<4;i++)for(let j=1;j<=8;j++)send('pointermove',c[i][0]+(c[i+1][0]-c[i][0])*j/8,c[i][1]+(c[i+1][1]-c[i][1])*j/8);send('pointerup',...c[4])}
else{setTool('fill',5);send('pointerdown',x,y);for(let j=1;j<=8;j++)send('pointermove',x+(W/2-x)*j/4,y+(H/2-y)*j/4);send('pointerup',W/2,H/2)}
await idle();const ids=[...doc.known.keys()].filter(i=>!had.has(i));out.push([cur().n,S.opt.tol,S.opt.gap,S.opt.grow,fp(ids),S.undo.length-u,extra].join(' / '));if(R()<.4&&ids.length){undo();await idle()}}
const px=c=>c.ctx.getImageData(0,0,W,H).data,res={};if(now){const at=(l,x,y)=>[...layerOf(l).cv.ctx.getImageData(x,y,1,1).data].join();setSel(null);setTool('fill',1);addLayer('測');const T0=S.lay;S.opt.tol=10;S.opt.gap=S.opt.grow=0;S.opt.cont=true;S.col[0]='#ff8080';await idle();
send('pointerdown',300,300);send('pointerup',300,300);const pend=!!areaJob;S.col[0]='#0000ff';setTool('pen',0);send('pointerdown',200,300);for(let i=0;i<8;i++)send('pointermove',200+i*25,300);send('pointerup',380,300);const nU=S.undo.length;await idle();res.還在算=pend;res.線在上面=at(T0,300,300);res.底色=at(T0,300,420);res.步驟=S.undo.slice(-2).map(s=>s.n).join();undo();await idle();res.復原一次_線不見=at(T0,300,300);undo();await idle();res.復原兩次_填色不見=at(T0,300,420);redo();redo();await idle();res.重做=at(T0,300,300)+'|'+at(T0,300,420);const C=px(layerOf(T0).cv);doc.build(layerOf(T0));const D2=px(layerOf(T0).cv);res.重播相同=C.every((v,i)=>v===D2[i]);
undo();undo();await idle();const k0=doc.known.size,u0=S.undo.length;S.col[0]='#00aa00';setTool('fill',1);send('pointerdown',300,300);send('pointerup',300,300);undo();await idle();res.算到一半復原=[doc.known.size-k0,S.undo.length-u0].join();
send('pointerdown',300,300);send('pointerup',300,300);S.lay=co;S.col[0]='#123456';await idle();const last=[...doc.known.values()].pop();res.途中換圖層換顏色=[last.l===T0,last.c].join();S.lay=T0;undo();await idle();
const shot=()=>{setTool('fill',1);send('pointerdown',300,300);send('pointerup',300,300);S.col[0]='#0000ff';setTool('pen',0);send('pointerdown',200,300);for(let i=0;i<8;i++)send('pointermove',200+i*25,300);send('pointerup',380,300);const q=!!areaJob;S.col[0]='#00aa00';return q};
const q1=shot();undo();await idle();res.畫完馬上復原_只收線=[q1,at(T0,300,300),at(T0,300,420)].join('|');undo();await idle();const keep=S.undo.slice();while(S.undo.length<300)S.undo.unshift(Object.assign([],{n:'假'}));const q2=shot();await idle();res.滿300步=[q2,S.undo.length,S.undo.slice(-2).map(s=>s.n)].join();undo();undo();await idle();S.undo=keep;setTool('fill',1);send('pointerdown',300,300);view.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:5,pointerType:'pen'}));await idle();res.取消後=at(T0,300,420);const k1=doc.known.size;send('pointerdown',300,300);send('pointerup',300,300);const d0=doc;const room=code;await openRoom('fx'+rid(6)+'-500x400');await wait(600);res.換房間=[d0.known.size-k1,doc.known.size,doc!==d0].join()}
return [out,res]'''
def job(a):
    root, seed, bad = a; p = Page(root, '900x700', 2)
    try: return p.ws.js(JS.replace('SEED', str(seed)).replace('COUNT', '45').replace('BAD', bad)), [x for x in p.ws.log if '連線' not in x]
    finally: p.close()
s = int(sys.argv[3]) if len(sys.argv) > 3 else 1
with ThreadPoolExecutor(3) as ex: a, b, c = ex.map(job, [(sys.argv[1], s, 'false'), (sys.argv[2], s, 'false'), (sys.argv[1], s, 'true')])
for n, q in (('背景', a), ('背景不能用', c)):
    d = [(i, x, y) for i, (x, y) in enumerate(zip(q[0][0], b[0][0])) if x != y]
    print(n, '種子', s, '比對', len(b[0][0]), '有填色', sum(1 for x in b[0][0] if ':' in x.split(' / ')[4]), '不同', len(d), d[:3]); print('  ', json.dumps(q[0][1], ensure_ascii=False), q[1][:3])
