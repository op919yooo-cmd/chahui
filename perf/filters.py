# 濾鏡的計算和原版逐位元組比對，並比較速度：python perf/filters.py <原版 engine.js 所在資料夾>（在專案資料夾執行）
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from concurrent.futures import ThreadPoolExecutor
from run import Page
old = open(sys.argv[1] + '/engine.js', encoding='utf-8').read()
JS = r'''
const O=new Function(OLDSRC+';return{runFilter,pixFilter,softMask}')(),out=[],rnd=rng(5);
const V={curve:[[[0,20,90,140,255,230],[0,0,255,255],[0,255,255,0],[0,0,128,40,255,255]]],hsl:[[40,30,-20],[-170,-60,35],[0,100,0]],bc:[[30,40],[-50,-80]],lv:[[20,140,220]],cb:[[50,-40,13]],blur:[[1],[6],[23],[60]],sharp:[[10],[80],[300]],post:[[4],[7]],gm:[GM0],thr:[[128]],l2a:[[]],inv:[[]],gray:[[]],noise:[[20],[100]],lw:[[0,1,1],[0,3.5,0],[1,1,1],[1,2.5,0],[1,4,1]],mb:[[0,40,0],[90,33,1],[30,120,0],[-135,57,1],[180,9,1],[45,400,0]],rb:[[0,30,300,200],[1,40,150,390],[0,90,-200,900]],mo:[[16],[7],[200]]};
const scene=(W,H,kind)=>{const c=mk(W,H),x=c.ctx;x.lineCap='round';if(kind==='full'){const g=x.createLinearGradient(0,0,W,H);['#123','#e84','#5cf','#fff'].forEach((s,i)=>g.addColorStop(i/3,s));x.fillStyle=g;x.fillRect(0,0,W,H)}
 const ax=kind==='part'?W*.3:0,ay=kind==='part'?H*.35:0,aw=kind==='part'?W*.35:W,ah=kind==='part'?H*.3:H;x.save();x.beginPath();x.rect(ax,ay,aw,ah);x.clip();
 for(let i=0;i<26;i++){x.globalAlpha=.1+.9*rnd();x.strokeStyle=x.fillStyle=`hsl(${rnd()*360},${rnd()*100}%,${rnd()*100}%)`;x.lineWidth=1+rnd()*(i%3?6:40);x.beginPath();x.moveTo(ax+rnd()*aw,ay+rnd()*ah);x.bezierCurveTo(ax+rnd()*aw,ay+rnd()*ah,ax+rnd()*aw,ay+rnd()*ah,ax+rnd()*aw,ay+rnd()*ah);i%4?x.stroke():x.fill()}x.restore();return x.getImageData(0,0,W,H)};
let n=0;
for(const[W,H]of [[613,407]])for(const kind of ['full','lines','part']){const im=scene(W,H,kind),b={d:im.data,x:0,y:0,w:W,h:H};
 for(const k in V)for(const v of V[k]){const A=new ImageData(new Uint8ClampedArray(im.data),W,H);O.runFilter(A,k,v,12345);const a=new Uint32Array(A.data.buffer),src=new Uint32Array(im.data.buffer);
  const B=new ImageData(new Uint8ClampedArray(im.data),W,H);runFilter(B,k,v,12345);const bb=new Uint32Array(B.data.buffer);let e0=0;for(let i=0;i<a.length;i++)if(a[i]!==bb[i]&&(a[i]>>>24||bb[i]>>>24))e0++;
  for(const sel of [null,{x:200,y:140,w:190,h:130},{x:0,y:0,w:60,h:407},{x:500,y:300,w:113,h:107}]){const q=fxFull({...b},W,H,k,v,12345,sel);let e=0;const R=q&&new Uint32Array(q.d.buffer);
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(sel&&(x<sel.x||y<sel.y||x>=sel.x+sel.w||y>=sel.y+sel.h))continue;const o=y*W+x,g=q&&x>=q.x&&y>=q.y&&x<q.x+q.w&&y<q.y+q.h?R[(y-q.y)*q.w+x-q.x]:src[o];if(a[o]!==g&&(a[o]>>>24||g>>>24))e++}
   n++;if(e||e0)out.push([kind,k,JSON.stringify(v),sel&&sel.x,'整張',e0,'範圍',e])}}}
const big=scene(2000,1500,'lines'),T={};for(const k in V){const v=V[k][k==='blur'?1:0],r=[];for(const f of [O.runFilter,runFilter]){let m=1e9;for(let j=0;j<2;j++){const d=new ImageData(new Uint8ClampedArray(big.data),2000,1500),t=performance.now();f(d,k,v,7);m=Math.min(m,performance.now()-t)}r.push(Math.round(m))}T[k]=r}
const s=[encPoly([[50,40],[900,90],[800,700],[120,640],[50,40]])],A=O.softMask(s,37,1000,800),M=A.cv.ctx.getImageData(0,0,A.cv.width,A.cv.height).data,c=mk(A.cv.width,A.cv.height);c.ctx.translate(-A.x,-A.y);c.ctx.fill(selPath(s),'evenodd');const I=c.ctx.getImageData(0,0,c.width,c.height);fxSoft(I.data,c.width,c.height,Math.round(37/3));let es=0;for(let i=3;i<M.length;i+=4)if(M[i]!==I.data[i])es++;
return{測試組數:n,不同:out,暈開不同:es,毫秒_原版_現在:T}'''
p = Page('.', '800x600')
try: r = p.ws.js('const OLDSRC=' + json.dumps(old) + ';' + JS)
finally: p.close()
print('測試組數', r['測試組數'], '不同', len(r['不同']), '暈開不同', r['暈開不同']); [print(x) for x in r['不同'][:25]]; print(json.dumps(r['毫秒_原版_現在'], ensure_ascii=False)); print(p.ws.log)
