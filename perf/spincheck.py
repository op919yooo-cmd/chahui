# 放大縮小、旋轉由顯示卡預覽：拖曳途中、按確定後還在算、算完後的畫面，都和 CPU 合成比對。python perf/spincheck.py <資料夾> [種子] [省記憶體版最多放幾張，0＝一般]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], '900x700', 1)
try:
    print(json.dumps(p.ws.js(r'''Doc.xfMin=0;let z=SEED*92821+7;const R=()=>(z=Math.imul(z^z>>>15,0x2c1b3c6d)+0x9e3779b9|0,(z>>>0)/4294967296),n=k=>R()*k|0,fr=()=>new Promise(requestAnimationFrame);await benchFill(5);const W=doc.w,H=doc.h,LEAN=MAX;if(LEAN)Gpu.max=W*H*LEAN;
const px=c=>{const k=mk(W,H);k.ctx.drawImage(c,0,0);return k.ctx.getImageData(0,0,W,H).data},o={組數:0,途中用顯示卡:0,途中差:[0,0,0],還在算:0,留著顯示卡那張:0,還在算差:[0,0,0],算完不同:0,取消後不同:0,插入:{}},cmp=(a,b,s)=>{let m=0,c=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d>m)m=d;if(d>20)c++}if(s){s[0]=Math.max(s[0],m);s[1]=Math.max(s[1],c);if(c)s[2]++}return m};
const ref=()=>{const c=mk(W,H);if(doc.bg){c.ctx.fillStyle=doc.bg;c.ctx.fillRect(0,0,W,H)}for(const y of[0,H>>1])doc.paintStack(c.ctx,{x:0,y,w:W,h:y?H-(H>>1):H>>1});return c.ctx.getImageData(0,0,W,H).data};
const L=[...doc.layers.values()].filter(l=>l.m&&!l.m.del),modes=['source-over','multiply','screen','overlay','source-over','source-over'],settle=async()=>{await doc.idle();for(let i=0;i<120&&(gpu||doc.lazy.on||doc.stale||doc.veil||!doc.dirty.empty);i++){await new Promise(r=>setTimeout(r,3));await fr()}await fr()};
for(let g=0;g<50;g++){L.forEach((l,i)=>{l.m={...l.m,b:modes[n(6)],a:R()<.6?1:.3+R()*.7,cl:!LEAN&&i&&R()<.2?1:0}});doc.touch();doc.tree();await settle();S.lay=L[n(5)].id;S.sel=R()<.4?[encPoly([[n(150),n(120)],[W-n(150),n(120)],[W-60,H-50],[40,H-70]])]:null;setMulti(!LEAN&&R()<.25?L.map(l=>l.id):[]);if(!startTransform(true))continue;o.組數++;
for(let k=0;k<4;k++){T.sx=.5+R();T.sy=R()<.5?T.sx:.5+R();T.r=R()<.3?0:R()*6;T.tx=R()*200-100;T.ty=R()*200-100;xfTouch();await fr()}for(let i=0;i<60&&gpu&&!(gpu.ready&&gpu.at===doc.vers);i++)await fr();await fr();if(gpu&&gpu.ready)o.途中用顯示卡++;cmp(px(doc.show),ref(),o.途中差);
if(R()<.2){endTransform(false);await settle();const a=px(doc.comp);if(cmp(px(doc.show),a)||cmp(a,ref())>1)o.取消後不同++;continue}
endTransform(true);const t=['無','無','朋友','畫','復原','改透明度'][n(6)];if(doc.busy){o.還在算++;await fr();if(doc.busy){if(gpu&&gpu.last)o.留著顯示卡那張++;const s=px(doc.show);cmp(s,ref(),o.還在算差)}}
if(doc.busy)o.插入[t]=(o.插入[t]||0)+1;const op=(l)=>({i:'s'+g,t:tick(),l,k:'b',b:{k:'pen',sz:20},c:'#118833',a:1,p:enc([n(W*4),n(H*4),200,n(W*4),n(H*4),200],3)});if(t==='朋友')doc.insert(op(L[n(5)].id));if(t==='畫')commit(op(S.lay));if(t==='復原')undo();if(t==='改透明度')editMeta(L[n(5)].id,{a:.7});
fadeAt=-1e9;await settle();const a=px(doc.comp);if(cmp(px(doc.show),a)||cmp(a,ref())>1)o.算完不同++;if(R()<.7){undo();await settle()}S.sel=null}
o.說明='差＝[最大, 一次最多幾個值差超過 20, 幾次]';return o'''.replace('SEED', sys.argv[2] if len(sys.argv) > 2 else '1').replace('MAX', sys.argv[3] if len(sys.argv) > 3 else '0')), ensure_ascii=False), [x for x in p.ws.log if '連線' not in x][:2])
finally: p.close()
