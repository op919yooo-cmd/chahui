# 濾鏡在背景計算時亂按：畫筆、套濾鏡、復原、重做、收到別人遲到的操作，最後每個圖層都要和原版從頭重播相同
# python perf/filterdoc.py <新> <原版>
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
new, old = sys.argv[1:3]
HASH = '''const hs=c=>{const d=new Uint32Array(c.ctx.getImageData(0,0,c.width,c.height).data.buffer);let h=7;for(let i=0;i<d.length;i++)h=Math.imul(h,31)+(d[i]>>>24?d[i]:0)|0;return h};'''
FUZZ = HASH + r'''
const z=(s,f)=>new Promise(r=>setTimeout(r,s)),R=rng(SEED*977+5),W=doc.w,H=doc.h,pick=a=>a[Math.floor(R()*a.length)];
if(MODE==='bad'){FxLine.url='沒有這個檔案.js'}
const V={curve:()=>[[0,20,90,140,255,230],[0,0,255,255],[0,255,255,0],[0,0,255,200]],hsl:()=>[R()*300-150|0,30,-10],bc:()=>[20,30],lv:()=>[20,140,220],cb:()=>[50,-40,13],blur:()=>[1+R()*20|0],sharp:()=>[80],post:()=>[4],gm:()=>GM0,thr:()=>[128],l2a:()=>[],inv:()=>[],gray:()=>[],noise:()=>[40],lw:()=>[R()<.5?0:1,2.5,1],mb:()=>[R()*180|0,40,R()<.5?0:1],rb:()=>[0,20,W/2,H/2],mo:()=>[16]};
const ids=[S.lay];addLayer();ids.push(S.lay);
const stroke=()=>{const p=[];let x=R()*W,y=R()*H;for(let i=0;i<14;i++){x+=(R()-.5)*160;y+=(R()-.5)*160;p.push(Math.round(x*4),Math.round(y*4),120+R()*130|0)}return{b:slimBrush(pick([{k:'pen',sz:12},{k:'stamp',sz:50,hd:.2,fl:.5},{k:'mix',sz:30,mx:.5},{k:'pen',sz:30,er:1}])),c:pick(['#d04020','#2060c0','#30a050','#111111']),a:.8,p:enc(p,3)}};
const sel=()=>{const x=R()*W*.6,y=R()*H*.6,w=100+R()*W*.3,h=100+R()*H*.3;return{s:[encPoly([[x,y],[x+w,y+20],[x+w-30,y+h],[x+10,y+h-15],[x,y]])],f:R()<.5?0:5+Math.floor(R()*40)}};
const fl=()=>{const n=pick(Object.keys(V)),o={n,fv:V[n]()},q=R();if(q<.6){const s=sel();o.s=s.s;if(s.f)o.sf=s.f}return o};
let maxBusy=0,nf=0;const act={st:()=>commit(mkOp('b',stroke())),fl:()=>{nf++;commit(mkOp('fl',fl()))},un:undo,re:redo,lay:()=>selectLayer(layerOf(pick(ids))),late:()=>{const a=[...doc.known.values()],q=pick(a);if(!q)return;doc.insert({...JSON.parse(JSON.stringify(bareOp(mkOp(R()<.75?'b':'fl',R()<.75?stroke():fl())))),...(0),k:undefined,i:'zz'+Math.floor(R()*1e9),t:q.t})},ru:()=>{const q=pick([...doc.known.values()]);if(q)doc.setUndo(q.i,q.u?0:1,(q.v||0)+1)},idle:()=>doc.idle(),pause:()=>z(R()*120)};
act.late=()=>{const a=[...doc.known.values()],q=pick(a);if(!q)return;const f=R()<.2,o=JSON.parse(JSON.stringify(bareOp(mkOp(f?'fl':'b',f?fl():stroke()))));o.i='zz'+Math.floor(R()*1e9);o.t=q.t;doc.insert(o)};
const bag=['st','st','st','st','fl','fl','un','un','re','lay','late','ru','idle','pause','pause'];
for(let i=0;i<3;i++)act.st();
const t0=performance.now();let n=0;
while(n<STEPS&&performance.now()-t0<45000){n++;const r=act[pick(bag)]();if(r&&r.then)await r;let b=0;for(const l of doc.layers.values())if(l.wait)b+=1+l.wait.q.length;maxBusy=Math.max(maxBusy,b);if(MODE==='kill'&&n%17===0&&doc.fx)doc.fx.kill('測試中斷')}
await doc.idle();await z(50);doc.render();
const flat=doc.comp,full=doc.flat(doc.bg,()=>false),a=flat.ctx.getImageData(0,0,W,H).data,b=full.ctx.getImageData(0,0,W,H).data;let comp=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])comp++;
return{n,nf,maxBusy,wait:doc.busy,active:doc.active.size,comp,hash:ids.map(i=>hs(doc.layers.get(i).cv)),ids,ops:[...doc.known.values()].map(bareOp),sec:Math.round(performance.now()-t0)/1e3}'''
PLAY = HASH + r'''const D=new Doc(doc.w,doc.h,'');await D.load(JSON.parse(OPS));return IDS.map(i=>hs(D.layer(i).cv))'''
def job(a):
    seed, mode = a; p = Page(new, '700x520')
    try: r = p.ws.js('const SEED=%d,MODE=%s,STEPS=110;' % (seed, json.dumps(mode)) + FUZZ); log = [x for x in p.ws.log if '連線' not in x]
    finally: p.close()
    q = Page(old, '700x520')
    try: h = q.ws.js('const OPS=%s,IDS=%s;' % (json.dumps(json.dumps(r['ops'])), json.dumps(r['ids'])) + PLAY)
    finally: q.close()
    return seed, mode, r, h, log
J = [(i, '') for i in range(1, 9)] + [(21, 'kill'), (22, 'kill'), (31, 'bad'), (32, 'bad')]; J = J[int(sys.argv[3])::int(sys.argv[4])] if len(sys.argv) > 4 else J
bad = 0
with ThreadPoolExecutor(4) as ex:
    for seed, mode, r, h, log in ex.map(job, J):
        ok = r['hash'] == h and not r['comp'] and not r['wait'] and not r['active']; bad += not ok
        print('通過' if ok else '不同', seed, mode or '一般', '步', r['n'], '濾鏡', r['nf'], '最多排隊', r['maxBusy'], '合成差異', r['comp'], '殘留', r['wait'], r['active'], r['hash'], h, r['sec'], '秒', log[:3])
print('沒通過', bad)
