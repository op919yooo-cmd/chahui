# 複雜圖層、游標圓圈、預測尾段的檢查。python perf/check2.py <網頁資料夾>
import json, math, os, sys, time
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
PX = '''window.px=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;window.cmp=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if((a[i+3]||b[i+3])&&(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3]))n++;return n};
window.send=(t,p)=>{const b=view.getBoundingClientRect(),s=toScreen(p[0],p[1]);view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:9,pointerType:'pen',button:t==='pointermove'?-1:0,buttons:1,pressure:p[2],clientX:b.left+s[0],clientY:b.top+s[1]}))};'''
TREE = '''await benchFill(7);const M=(id,p)=>{doc.layer(id).m=cleanMeta({...doc.layer(id).m,...p})};const out={};
const set={clip:()=>{M('Lbench3',{cl:1});M('Lbench4',{cl:1})},folder:()=>{doc.layer('F1').m=cleanMeta({n:'f',o:9,fo:1,a:.7});M('Lbench3',{pa:'F1'});M('Lbench2',{pa:'F1'})},mask:()=>{doc.layer('K1').m=cleanMeta({n:'k',o:1,mo:'Lbench3'});doc.insert(cleanOp({i:'kk',t:5,l:'K1',k:'b',b:slimBrush({...TOOL.pen.subs[0].b,sz:200}),c:'#000000',a:1,p:enc([...q4([100,500,1]),...q4([1200,700,1])],3)}))},tone:()=>M('Lbench3',{tn:[8,45]}),color:()=>M('Lbench3',{lc:'#3d7ff0'}),adj:()=>{doc.layer('A1').m=cleanMeta({n:'a',o:20,aj:{k:'hsl',v:[40,10,0]}})},edge:()=>M('Lbench3',{ef:[6,'#ffffff']}),clear:()=>{doc.bg=''}};
const back=JSON.stringify([...doc.layers].map(([k,l])=>[k,l.m]));S.lay='Lbench3';doc.focus=S.lay;
for(const k of Object.keys(set)){for(const[i,m]of JSON.parse(back))doc.layer(i).m=m;for(const i of ['F1','A1'])if(doc.layers.has(i))doc.layers.delete(i);doc.bg='#ffffff';set[k]();doc.touch();doc.render();setTool('pen',0);setSize(40);let bad=0;send('pointerdown',[200,150,.5]);doc.render();
 for(let j=1;j<7;j++){send('pointermove',[200+j*160,150+j*120+j%2*90,.7]);doc.render();if(j%2)continue;const a=px(doc.comp),s=px(doc.show);doc.touch();doc.render();bad+=cmp(a,s)+cmp(a,px(doc.comp))}
 send('pointerup',[1160,870,.5]);doc.render();const a=px(doc.comp),s=px(doc.show);doc.touch();doc.render();bad+=cmp(a,s)+cmp(a,px(doc.comp));out[k]=[bad,doc.known.size]}
return out'''
def tree(root):
    p = Page(root, '1400x1100')
    try: p.ws.js(PX); return '複雜圖層（不同的像素數）', p.ws.js(TREE), p.ws.log[1:]
    finally: p.close()
def mouse(p, t, x, y, f=.6, b=1): p.ws.call('Input.dispatchMouseEvent', type=t, x=x, y=y, button='left' if t != 'mouseMoved' or b else 'none', buttons=b, force=f, pointerType='pen', clickCount=1 if t != 'mouseMoved' else 0)
def cursor(root):
    p = Page(root, '1600x1200', dpr=1.5); out = {}
    try:
        p.ws.js(PX + "window.fr=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));window.mx=0;window.chk=async()=>{await fr();const a=px(over);ovDirty=false;drawOver(performance.now());const b=px(over);mx=0;for(let i=0;i<a.length;i++){const j=i|3,u=i===j?1:a[j]/255,v=i===j?1:b[j]/255;mx=Math.max(mx,Math.abs(a[i]*u-b[i]*v))};return cmp(a,b)}")
        for name, setup in [('只有游標', "setTool('pen',0);setSize(60)"), ('有格線與尺規', "S.opt.grid.on=1;S.ruler={t:'sym',c:3,x:800,y:600,a:0};setSize(200);ovDirty=true"), ('朋友的游標', "S.opt.grid.on=0;S.ruler=null;peers.set('z',{n:'朋友',c:'#ff8800',x:800,y:600});setSize(300);ovDirty=true")]:
            p.ws.js(setup); bad = 0; full = 0
            p.ws.js("window.n0=0;if(!window.D0){window.D0=drawOver;drawOver=(n,b)=>{if(!b)n0++;return D0(n,b)}}await fr();n0=0")
            for i in range(14): mouse(p, 'mouseMoved', 420 + i * 38, 300 + 90 * math.sin(i), 0, 0); p.ws.js('await fr()')
            full = p.ws.js('return n0'); bad += p.ws.js('return await chk()'); out[name] = {'有游標': p.ws.js('return !!hover&&!!curBox'), '不同': bad, '最大差(0~255)': p.ws.js('return mx'), '整張重畫次數': full}
        p.ws.js("peers.delete('z')"); return '游標', out, p.ws.log[1:]
    finally: p.close()
def predict(root):
    p = Page(root, '1600x1200'); out = {}
    try:
        p.ws.js(PX + "window.fr=()=>new Promise(r=>requestAnimationFrame(r));setTool('pen',0);setSize(10);cur().st=0;const A=view;window.PR=[];window.saw=[];window.T0=[];window.tipLog=[];view.addEventListener('pointermove',e=>{const z=toDoc(...ptr(e));T0.push([e.timeStamp,...z]);const g=act&&[...doc.active][0];if(g&&g.s.tip)tipLog.push([e.timeStamp,g.s.tip[0],g.s.tip[1],...z]);const q=e.getPredictedEvents();PR.push(q.length?q.at(-1).timeStamp-e.timeStamp:0);for(const c of e.getCoalescedEvents())saw.push(q4([...toDoc(...ptr(c)),pressure(c)]));const s=act&&[...doc.active][0];if(s&&s.s.tip){const r=toDoc(...ptr(e));(window.L=window.L||[]).push(Math.hypot(s.s.tip[0]-r[0],s.s.tip[1]-r[1])*S.v.z)}})")
        r = lambda: p.ws.js('await fr()')
        def go(name, path, hold=0):
            p.ws.js('PR=[];window.L=[];saw=[];T0=[];tipLog=[]'); pts = path; mouse(p, 'mousePressed', *pts[0])
            t0 = time.perf_counter()
            for i, q in enumerate(pts[1:], 1):
                while time.perf_counter() - t0 < i * .008: time.sleep(.0005)
                mouse(p, 'mouseMoved', *q)
            tip = None
            if hold: time.sleep(.15); tip = p.ws.js('await fr();await fr();const s=[...doc.active][0].s,q=saw.at(-1);return Math.hypot(s.tip[0]-q[0]/4,s.tip[1]-q[1]/4)*S.v.z')
            mouse(p, 'mouseReleased', *pts[-1], 0, 0); r()
            out[name] = p.ws.js("const o=[...doc.known.values()].pop(),a=opPoints(o),q=saw.at(-1),sm=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])/4;const far=Math.max(...Array.from({length:a.length/3},(_,i)=>Math.min(...saw.map(s=>sm([a[i*3],a[i*3+1]],s)))).slice(1));const at=t=>{for(let i=1;i<T0.length;i++)if(T0[i][0]>=t){const a=T0[i-1],b=T0[i],k=(t-a[0])/Math.max(.01,b[0]-a[0]);return[a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k]}return null},E=[0,0,0];for(const[t,x,y,rx,ry]of tipLog){const z=at(t+10);if(!z)continue;E[2]++;E[0]+=Math.hypot(x-z[0],y-z[1])*S.v.z;E[1]+=Math.hypot(rx-z[0],ry-z[1])*S.v.z}return {'10毫秒後的落差 有預測':+(E[0]/E[2]).toFixed(1),'沒預測':+(E[1]/E[2]).toFixed(1),'有預測的事件':PR.filter(x=>x>0).length+'/'+PR.length,'尾段超前(px)':+Math.max(0,...L).toFixed(1),'紀錄離真實軌跡':+far.toFixed(2),'終點差':+sm([a.at(-3),a.at(-2)],q).toFixed(2)}")
            if hold: out[name]['停住後尾段差'] = round(tip, 3)
        go('直線', [(420 + i * 9, 320 + i * 7) for i in range(40)], 1)
        go('急轉', [(420 + (abs((i % 24) - 12)) * 16, 300 + i * 4) for i in range(72)]); go('畫圈', [(620 + 130 * math.cos(i / 8), 450 + 130 * math.sin(i / 8)) for i in range(70)])
        rep = p.ws.js("const d=new Doc(doc.w,doc.h,doc.bg);d.layer('l1').m=doc.layer('l1').m;for(const o of doc.known.values()){const q=bareOp(o);q.p=o.p;d.insert(q)}d.render();doc.touch();doc.render();return [cmp(px(d.comp),px(doc.comp)),cmp(px(doc.comp),px(doc.show))]")
        out['重播差異'] = rep; return '預測', out, p.ws.log[1:]
    finally: p.close()
with ThreadPoolExecutor(3) as e:
    for r in e.map(lambda f: f(sys.argv[1]), [tree, cursor, predict]): print(r[0], json.dumps(r[1], ensure_ascii=False), r[2][:3] if r[2] else '')
