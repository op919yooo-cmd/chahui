# 向量橡皮擦：python perf/vecerase.py <資料夾>…　每支筆 × 三種模式 × 有無對稱，擦完後檢查
# 遠處＝沒碰到的地方改變的像素數、殘留＝擦掉範圍內剩下的像素數、復原／重做／重播＝和應有畫面不同的像素數
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from concurrent.futures import ThreadPoolExecutor
from run import Page
JS = r'''
const ev=(t,p)=>{const r=view.getBoundingClientRect(),[a,b]=toScreen(p[0],p[1]),e=new PointerEvent(t,{bubbles:true,cancelable:true,clientX:a+r.left,clientY:b+r.top,pointerId:1,pointerType:'pen',pressure:p[2],button:0,buttons:1});Object.defineProperty(e,'timeStamp',{value:ev.t=(ev.t||1000)+5});view.dispatchEvent(e)};
const play=p=>{ev('pointerdown',p[0]);p.slice(1).forEach(q=>ev('pointermove',q));ev('pointerup',p.at(-1))};
const W=1000,H=700,px=()=>{doc.render();return new Uint32Array(doc.layer(S.lay).cv.ctx.getImageData(0,0,W,H).data.buffer)};
const diff=(a,b,f)=>{let n=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(a[y*W+x]!==b[y*W+x]&&(!f||f(x,y)))n++;return n};
const line=(x0,y0,x1,y1,n=50)=>Array.from({length:n+1},(_,i)=>[x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,.8]);
fit();const out={},V=TOOL.erase.subs.findIndex(s=>s.vx);
for(const t of TOOLS.filter(t=>isBrush(t.id)&&t.id!=='blend'&&t.id!=='erase'))for(let i=0;i<t.subs.length;i++)for(const vm of [0,1,2])for(const sy of [0,1]){
  if(sy&&vm!==1)continue;
  addLayer();setTool(t.id,i);const b=cur().b,sz=b.sz;b.sz=Math.min(sz,40);setColor('#204080');
  S.ruler=sy?{t:'sym',c:1,x:500,y:350,a:0}:null;
  const R=b.sz*(b.sc?2.5:1)+12;
  play(line(100,200,900,200,50).map(p=>sy?[100+(p[0]-100)*.45,p[1]+(p[0]-100)*.0,p[2]]:p));S.ruler=null;
  if(vm===0){setTool('pen',0);play(line(350,120,350,280,12));play(line(650,120,650,280,12))}
  const A=px(),SYN=sy?[...doc.known.values()].some(o=>o.l===S.lay&&o.y):true,n0=S.undo.length;setTool('erase',V);S.opt.vm=vm;cur().b.sz=20;play(line(sy?290:490,200,sy?310:510,200,6));const did=S.undo.length-n0,B=px();
  const c=sy?300:500,lo=vm===0?350:vm===1?c-22:0,hi=vm===0?650:vm===1?c+22:W,near=(x,y)=>Math.abs(y-200)<=R+30;
  let left=0,ink=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(A[y*W+x]>>>24)ink++;if(near(x,y)&&x>lo+R&&x<hi-R&&B[y*W+x]>>>24)left++}
  const far=diff(A,B,(x,y)=>!near(x,y)||x<lo-R||x>hi+R);
  undo();const u=diff(A,px());redo();const r=diff(B,px());
  const d=new Doc(W,H,doc.bg);for(const l of doc.layers.values())if(l.m)d.layer(l.id).m={...l.m};
  await d.load([...doc.known.values()].filter(o=>o.l===S.lay).map(o=>cleanOp(JSON.parse(JSON.stringify(bareOp(o))))).sort(()=>Math.random()-.5));d.render();
  const C=new Uint32Array(d.layer(S.lay).cv.ctx.getImageData(0,0,W,H).data.buffer);
  out[t.subs[i].n+' 模式'+vm+(sy?' 對稱':'')]=[did,ink>50&&SYN,far,left,u,r,diff(B,C)];
  b.sz=sz;
}
return out'''
def go(d):
    p = Page(d, '1000x700')
    try: return p.ws.js(JS), p.ws.log
    finally: p.close()
if __name__ == '__main__':
    with ThreadPoolExecutor(4) as x: R = list(x.map(go, sys.argv[1:]))
    print('[有擦到, 有墨水, 遠處, 殘留, 復原, 重做, 重播]')
    for k in R[0][0]:
        if any(r[0][k][:2] != [1, True] or any(r[0][k][2:]) for r in R): print(k, *[r[0][k] for r in R])
    print('共', len(R[0][0]), '組，其餘都是 0', [r[1] for r in R])
