# 真的打開濾鏡視窗拖曳再套用，記錄主執行緒單次最長佔用（CPU 降速 4 倍、2894×4093）
# python perf/filterui.py <資料夾> <濾鏡,濾鏡…> [full|sel|soft] [尺寸] [降速]
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
root, kinds = sys.argv[1], sys.argv[2].split(','); mode = sys.argv[3] if len(sys.argv) > 3 else 'full'; size = sys.argv[4] if len(sys.argv) > 4 else '2894x4093'; cpu = float(sys.argv[5]) if len(sys.argv) > 5 else 4
JS = r'''
const z=s=>new Promise(r=>setTimeout(r,s)),W=doc.w,H=doc.h,lt=[];new PerformanceObserver(l=>{for(const e of l.getEntries())lt.push([e.startTime,e.duration])}).observe({type:'longtask'});
const hs=c=>{let h=7;const n=c.height;for(let y=0;y<n;y+=256){const q=Math.min(256,n-y),d=new Uint32Array(c.ctx.getImageData(0,y,c.width,q).data.buffer);for(let i=0;i<d.length;i++)h=Math.imul(h,31)+(d[i]>>>24?d[i]:0)|0}return h};
const R=rng(3);for(let j=0;j<14;j++){const p=[];let x=R()*W,y=R()*H;for(let i=0;i<20;i++){x+=(R()-.5)*W*.3;y+=(R()-.5)*H*.3;p.push(Math.round(x*4),Math.round(y*4),150+R()*100|0)}commit(mkOp('b',{b:slimBrush(j%3?{k:'pen',sz:30}:{k:'stamp',sz:160,hd:.4}),c:['#d04020','#2060c0','#30a050'][j%3],a:1,p:enc(p,3)}))}
if(MODE!=='full'){S.sel=[encPoly([[W*.2,H*.2],[W*.8,H*.25],[W*.7,H*.8],[W*.25,H*.7],[W*.2,H*.2]])];if(MODE==='soft')S.sel.f=40}
doc.render();await z(1500);
const l=layerOf(S.lay),max=(a,b)=>Math.round(Math.max(0,...lt.filter(e=>e[0]+e[1]>a&&e[0]<b).map(e=>e[1]))),frames=async f=>{let n=0,m=0,t=performance.now(),on=true;(function g(){requestAnimationFrame(q=>{const e=performance.now();m=Math.max(m,e-t);t=e;n++;if(on)g()})})();await f();on=false;return[n,Math.round(m)]};
const out={};
for(const k of KINDS){const before=hs(l.cv),n0=l.ops.length,r={};await z(300);lt.length=0;
 let t=performance.now();filterDlg(k);const noP=!document.querySelector('.dlg');
 if(!noP){await z(100);const s=document.querySelector('.dlg input[type=range]');const fr=await frames(async()=>{for(let i=0;i<20;i++){const C=document.querySelector('.dlg .cved');if(C){C.setPointerCapture=()=>{};const b=C.getBoundingClientRect(),q=t=>({pointerId:1,pointerType:'mouse',clientX:b.left+b.width*.5,clientY:b.top+b.height*(.3+t*.01),preventDefault(){}});if(!i)C.onpointerdown(q(0));C.onpointermove(q(i))}if(s){s.value=+s.min+(+s.max-+s.min)*(.3+i*.02);s.dispatchEvent(new Event('input',{bubbles:true}))}await z(40)}});
  await z(30);r.拖曳=[max(t,performance.now()),'最久沒更新畫面',fr[1]];
  if(WAIT){const q=performance.now();await z(WAIT)}
  t=performance.now();document.querySelector('.dlg form').requestSubmit();r.關閉視窗=Math.round(performance.now()-t)}
 const c0=performance.now();if(doc.idle)await doc.idle();r.套用到完成=Math.round(performance.now()-c0);await z(600);r.套用凍結=max(t,performance.now());
 const op=l.ops[l.ops.length-1];r.已套用=op.k==='fl'&&l.ops.length===n0+1;const after=hs(l.cv);r.有變=after!==before;
 const D=new Doc(W,H,'');D.bg2=false;r.fv=JSON.stringify(op.fv||'').slice(0,40);
 await z(400);t=performance.now();undo();r.復原=Math.round(performance.now()-t);await z(700);r.復原凍結=max(t,performance.now());r.復原相同=hs(l.cv)===before;
 await z(300);t=performance.now();redo();if(doc.idle)await doc.idle();r.重做=Math.round(performance.now()-t);await z(700);r.重做凍結=max(t,performance.now());r.重做相同=hs(l.cv)===after;
 undo();if(doc.idle)await doc.idle();await z(300);out[k]=r}
return out'''
p = Page(root, size, cpu)
try:
    r = p.ws.js('const MODE=%s,KINDS=%s,WAIT=%d;' % (json.dumps(mode), json.dumps(kinds), 0) + JS)
    for k, v in r.items(): print(mode, k, json.dumps(v, ensure_ascii=False))
    print([x for x in p.ws.log if '連線' not in x][:5])
finally: p.close()
