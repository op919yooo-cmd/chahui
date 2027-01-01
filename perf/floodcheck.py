# 填色、外擴、描輪廓、參照畫面：新舊版用相同的隨機輸入比對。python perf/floodcheck.py <新> <舊> [種子]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from concurrent.futures import ThreadPoolExecutor
from run import Page
JS = r'''const R=rng(SEED),out=[],hh=d=>{let h=7;for(let i=0;i<d.length;i++)h=Math.imul(h,31)+d[i]|0;return h},hs=f=>hash(f.join('|'))+':'+f.length,t0=performance.now();
for(let k=0;k<700;k++){const w=1+(R()*(k%5?90:400)|0),h=1+(R()*(k%5?90:300)|0),im=new ImageData(w,h),u=new Uint32Array(im.data.buffer),cs=[0,0xffffffff,0xff202020,0xfff8f8f8,0x80ff0000,0xff0a0a0a],kind=k%4;
for(let i=0;i<u.length;i++)u[i]=kind===0?cs[R()*6|0]:kind===1?(R()<.03?cs[2]:cs[1]):cs[1];
if(kind>1)for(let q=0;q<2+R()*9;q++){const c=cs[R()*6|0],x=R()*w|0,y=R()*h|0,a=1+(R()*w*.7|0),b=1+(R()*(kind===2?4:h*.6)|0);for(let j=y;j<Math.min(h,y+b);j++)for(let i=x;i<Math.min(w,x+a);i++)if(kind===2||!((i-x)%7&&(j-y)%5))u[j*w+i]=c}
const tol=[0,8,8,30,100][R()*5|0],gap=[0,1,2,2,3,5,9][R()*7|0],grow=[0,1,1,2,3,4,7][R()*7|0],m=flood(im,R()*w|0,R()*h|0,tol,gap,grow,R()<.85);out.push([w,h,tol,gap,grow,kind].join()+' 填 '+hh(m),'輪廓 '+hs(trace(m,w,h)));
const n=Uint8Array.from({length:w*h},()=>R()<[.02,.5,.95][k%3]?1:0);out.push('雜點輪廓 '+hs(trace(n,w,h)));for(const r of[1,2,3,6])out.push('外擴'+r+' '+hh(dilate(n,w,h,r)));out.push('反轉 '+hs(trace(n.map(v=>v^1),w,h)))}
out.push('時間 0');const ms=Math.round(performance.now()-t0);
await benchFill(5);const e=layerOf(S.lay);e.m.rf=1;e.m.cl=1;doc.touch();for(const rf of['all','cur','ref'])for(const p of[[20,20],[500,400]]){const q=refImage(p,rf);out.push('參照 '+rf+' '+(q?hh(new Uint32Array(q.data.buffer)):q))}
const sel=[encPoly([[60,50],[700,90],[500,500],[60,50]])];setSel(sel);invertSel();out.push('反選 '+hs(S.sel));growSel(6);out.push('擴張 '+hs(S.sel));growSel(-4);out.push('縮小 '+hs(S.sel));combine([encPoly([[100,100],[300,500],[10,400],[100,100]])],1);out.push('追加 '+hs(S.sel));setSel(null);
out.push('暫存乾淨 '+doc.pool.every(c=>!new Uint32Array(c.ctx.getImageData(0,0,doc.w,doc.h).data.buffer).some(v=>v)));return[out,ms]'''
seed = sys.argv[3] if len(sys.argv) > 3 else '1'
def one(a):
    p = Page(a[0], a[1], 1)
    try: return p.ws.js(JS.replace('SEED', seed)), [x for x in p.ws.log if '連線' not in x]
    finally: p.close()
size = '%dx700' % (901 + int(seed)) # 寬度多半不是 4 的倍數
with ThreadPoolExecutor(2) as ex: (a, la), (b, lb) = ex.map(one, [(d, size) for d in sys.argv[1:3]])
bad = [(x, y) for x, y in zip(a[0], b[0]) if x != y]
print('種子', seed, size, '比對', len(b[0]), len(a[0]), '不同', len(bad), bad[:4], '毫秒', a[1], b[1], a[0][-1], la[:2], lb[:2])
