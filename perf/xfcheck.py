# 變形分幾幀做：和一次做完的舊版逐像素比對。按確定後馬上接著畫、復原、朋友插入更早或更晚的操作、選取（含邊界暈開）、蒙版、多圖層、重播。python perf/xfcheck.py <新> <舊> [種子] [彎：改測自由變形和網格變形] [邊：每個圖層都畫到四邊，比例也更極端]
# 時鐘固定，朋友的編號固定排在最後（自己的編號每次是亂數，同一時間的操作依編號排），先後順序每次才會相同
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from collections import Counter
from run import Page
JS = r'''Date.now=()=>1.9e12;if(typeof Doc.xfMin==='number')Doc.xfMin=0;let z=SEED*15485863+3;const R=()=>(z=Math.imul(z^z>>>15,0x2c1b3c6d)+0x9e3779b9|0,(z>>>0)/4294967296),n=k=>R()*k|0,fr=()=>new Promise(requestAnimationFrame),out=[];let id=0;await benchFill(3);await doc.idle();const W=doc.w,H=doc.h,info={分幀:0,預覽最大差:0,復原時還在算:0,存檔殘留:0};
const px=c=>{const d=new Uint32Array(c.ctx.getImageData(0,0,c.width,c.height).data.buffer);let h=5;for(let i=0;i<d.length;i++)h=Math.imul(h^d[i],16777619)+i|0;return h},raw=c=>{const k=mk(W,H);k.ctx.drawImage(c,0,0);return k.ctx.getImageData(0,0,W,H).data};
const line=(l,t)=>({i:'zzzzzzzz'+SEED+'.'+id++,t,l,k:'b',b:{k:['pen','air','pencil'][n(3)],sz:4+n(30)},c:'#'+['cc3366','3366cc','118833'][n(3)],a:1,p:enc([n(W*4),n(H*4),200,n(W*4),n(H*4),150],3)}),poly=()=>{const x=R()*W,y=R()*H,r=60+R()*300,m=3+n(9),q=[];for(let i=0;i<m;i++){const a=i/m*6.2832,b=r*(.5+R()*.7);q.push([x+Math.cos(a)*b,y+Math.sin(a)*b])}return encPoly(q)};
const Ls=['l1','Lbench1','Lbench2'];putMeta('Lm',{n:'蒙版',mo:'Lbench1',o:50});for(let i=0;i<3;i++)doc.insert(line('Lm',tick()));
const full=()=>{doc.touch();doc.render();return [...Ls,'Lm'].map(k=>px(doc.layers.get(k).cv)).join()+' '+px(doc.comp)};
for(let g=0;g<46;g++){S.lay=Ls[n(3)];S.ms=null;S.sel=null;if(R()<.3)setMulti(Ls.filter(()=>R()<.6));if(R()<.5)doc.insert(line(S.lay,tick()));await doc.idle();const t0=tick();
if(R()<.45){S.sel=[poly()];if(R()<.3)S.sel.f=2+n(12)}let t='沒有內容';const k=n(8);
if(startTransform(true)){const w=R();if(w<.35)T.sx=T.sy=.3+R()*1.7;else if(w<.6)T.r=R()*6;else if(w<.85){T.sx=-(.4+R());T.sy=.4+R();T.r=R()*2;T.tx=n(300)-150;T.ty=n(300)-150}else{T.tx=n(300)-150;T.ty=n(300)-150}xfTouch();for(let i=0;i<4;i++)await fr();for(let i=0;k===0&&i<60&&gpu&&!(gpu.ready&&gpu.at===doc.vers);i++)await fr();const a=k===0?raw(doc.show):null;
S.lay=S.lay;endTransform(true);const act=['看','畫','復原','友早','友晚','畫復原','重做','無'][k];if(doc.busy)info.分幀++;t=act;
for(const o of doc.known.values())if('_show' in o)info.存檔殘留++;
if(k===0&&doc.busy){await fr();const b=raw(doc.show);if(doc.busy)for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d>info.預覽最大差)info.預覽最大差=d}}
if(R()<.5)await fr();
if(k===1||k===5)commit(line(S.lay,tick()));if(k===2||k===5||k===6){if(doc.busy)info.復原時還在算++;undo()}if(k===6){if(R()<.5)await doc.idle();redo()}if(k===3)doc.insert(line(Ls[n(3)],t0-1-n(3)));if(k===4)for(let i=0;i<2;i++)doc.insert(line(Ls[n(3)],tick()))}
await doc.idle();out.push(g+' '+t+' '+(S.sel?'選':'')+(S.ms&&S.ms.size?'多':'')+' '+full()+' '+(S.sel?hash(S.sel.join('|')):0));
if(R()<.3&&S.undo.length){const m=1+n(3);for(let i=0;i<m;i++)undo();await doc.idle();out.push(g+' 之後復原  '+full());if(R()<.6){for(let i=0;i<m;i++)redo();await doc.idle();out.push(g+' 之後重做  '+full())}}}
const ops=[...doc.layers.values()].flatMap(l=>l.ops).map(o=>JSON.parse(JSON.stringify(bareOp(o)))),D=new Doc(W,H,doc.bg);for(const l of doc.layers.values())D.layer(l.id).m=l.m;await D.load(ops);info.重播不同=[...Ls,'Lm'].filter(k=>px(D.layers.get(k).cv)!==px(doc.layers.get(k).cv)).length;return [out,info]'''
if '彎' in sys.argv[4:]: # 三種縮放比例、單一格點、左右反轉、蒙版單獨變形
    i, j = JS.index("const w=R();"), JS.index("xfTouch();for(let i=0;i<4")
    JS = JS[:i] + "const w=R(),s=R()<.3?.2+R()*.4:1;if(w<.5){freeQuad(true);const b=T.b;if(T.q&&w<.1)quadSet([2,3,0,1,6,7,4,5].map(i=>T.q[i]));if(T.q)quadSet(T.q.map((v,i)=>(i%2?b.y:b.x)+(v-(i%2?b.y:b.x))*s+(R()-.5)*160))}else{meshOn(true);if(R()<.5)meshDiv(2+n(5));const c=R()<.4?n(T.g.length/2):-1;meshSet(T.g.map((v,i)=>c<0||i>>1===c?(v-(i%2?T.b.y:T.b.x))*s+(i%2?T.b.y:T.b.x)+(R()-.5)*(c<0?60:300):v))}" + JS[j:]
if '邊' in sys.argv[4:]:
    a = "S.lay=Ls[n(3)];S.ms=null;"; assert JS.count(a) == 1
    JS = JS.replace(a, a + "for(const l of Ls){const v=[];for(const [x,y] of[[2,2],[W-2,2],[W-2,H-2],[2,H-2],[2,2]])v.push(x*4|0,y*4|0,200);doc.insert({...line(l,tick()),p:enc(v,3)})}")
    b = "w<.35)T.sx=T.sy=.3+R()*1.7;"; assert JS.count(b) == 1 or '彎' in sys.argv[4:]
    JS = JS.replace(b, "w<.35)T.sx=T.sy=R()<.3?.03+R()*.2:R()<.2?3+R()*5:.3+R()*1.7;")
seed = sys.argv[3] if len(sys.argv) > 3 else '1'; a = []; log = []
for d in sys.argv[1:3]:
    p = Page(d, ['900x700', '640x901'][int(seed) % 2], 1)
    try: a.append(p.ws.js(JS.replace('SEED', seed))); log += [x for x in p.ws.log if '連線' not in x]
    finally: p.close()
x, y = a[0][0], a[1][0]
bad = [(i, j) for i, j in zip(x, y) if i != j]
print('種子', seed, '比對', len(x), len(y), '不同', len(bad), [(i[:60], j[:60]) for i, j in bad[:2]], dict(Counter(i.split()[1] for i in x)), a[0][1], '舊', a[1][1]['重播不同'], log[:2])
