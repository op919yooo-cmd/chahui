# 開始變形、移動、複製時找到的內容範圍和取出的內容，新舊要完全相同。python perf/boundcheck.py <新> <舊> [種子]
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
JS = r'''let z=SEED*104729+5;const R=()=>(z=Math.imul(z^z>>>15,0x2c1b3c6d)+0x9e3779b9|0,(z>>>0)/4294967296),n=k=>R()*k|0,out=[];const W=doc.w,H=doc.h;
const px=c=>{if(!c)return 0;const d=new Uint32Array(c.ctx.getImageData(0,0,c.width,c.height).data.buffer);let h=5;for(let i=0;i<d.length;i++)h=Math.imul(h^d[i],16777619)+i|0;return h},rb=b=>b?[b.x,b.y,b.w,b.h].join():'無';
const poly=()=>{const x=(R()*1.4-.2)*W,y=(R()*1.4-.2)*H,r=R()<.3?4:30+R()*350,m=3+n(12),q=[];for(let i=0;i<m;i++){const a=i/m*6.2832,b=r*(.4+R()*.8);q.push([x+Math.cos(a)*b,y+Math.sin(a)*b])}return encPoly(q)};
const line=(l,g,i)=>{const p=[];for(let k=0;k<2+n(4);k++)p.push(n(W*4),n(H*4),40+n(200));doc.insert({i:'b'+g+'.'+i,t:tick(),l,k:'b',b:{k:['pen','air','brush','pencil'][n(4)],sz:1+n(40)},c:'#'+['cc3366','3366cc','118833'][n(3)],a:R()<.3?.1:1,p:enc(p,3)})};
for(let g=0;g<70;g++){if(g%4===0){S.ms=null;S.sel=null;addLayer('L'+g)}S.sel=null;const l=S.lay,k=n(8);
if(k<4)line(l,g,0);else if(k===4)commit(mkOp('f',{c:'#22aa44',f:[poly()]}));else if(k===5)clearLayer();else if(k===6&&S.undo.length){undo();if(!layerOf(S.lay))redo()}else if(k===7&&startTransform(false)){T.tx=n(400)-200;T.ty=n(400)-200;if(R()<.5)T.sx=.6;endTransform(true)}
if(R()<.1)commit(mkOp('f',{c:'#22aa44',f:[encPoly([[n(W),n(H)],[n(W),n(H)],[n(W),n(H)]])]}));await doc.idle();
const s=R()<.5?null:[poly(),...(R()<.3?[poly()]:[])];if(s&&R()<.4)s.f=1+n(20);S.sel=s;
const c=layerCut();let t='不能';const ok=startTransform(false);if(ok){t=rb(T.b)+' '+rb(T.all)+' '+px(doc.over.base)+' '+px(doc.over.cut);T.tx=7;const k2=mk(W,H);doc.over.draw(k2.ctx,{x:0,y:0,w:W,h:H});t+=' '+px(k2);endTransform(false)}
out.push([g,k,s?(s.f?'暈':'選'):'整',c?[c.x,c.y,px(c.c)].join():'空',t].join(' / '))}
S.sel=null;putMeta('Lq',{n:'夾',fo:1,o:9e8});const F=doc.layer('Lq'),ids=[...doc.layers.values()].filter(l=>l.m&&!l.m.fo&&!l.m.del).slice(0,4);for(const l of ids)editMeta(l.id,{pa:'Lq'});await mergeFolder(F);await doc.idle();const M=doc.layers.get(S.lay);out.push('合併資料夾 '+(M.ops.map(o=>o.r).join('|'))+' '+px(M.cv));return out'''
seed = sys.argv[3] if len(sys.argv) > 3 else '1'; a = []; log = []
for d in sys.argv[1:3]:
    p = Page(d, ['901x703', '700x1100', '643x480'][int(seed) % 3], 1)
    try: a.append(p.ws.js(JS.replace('SEED', seed))); log += [x for x in p.ws.log if '連線' not in x]
    finally: p.close()
bad = [(x, y) for x, y in zip(*a) if x != y]
print('種子', seed, '比對', len(a[0]), len(a[1]), '不同', len(bad), bad[:3], '有內容', sum('不能' not in x for x in a[0]), '有選取', sum('選 /' in x or '暈 /' in x for x in a[0]), a[0][-1][:60], log[:2])
