# 選取範圍的新舊比對：隨機做追加、刪除、交集、反轉、擴張、縮小、選取筆、選圖層、清除範圍外、邊界暈開，輪廓要完全相同。python perf/selcheck.py <新> <舊> [種子]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from collections import Counter
from run import Page
JS = r'''let z=SEED*7919+13;const R=()=>(z=Math.imul(z^z>>>15,0x2c1b3c6d)+0x9e3779b9|0,(z>>>0)/4294967296),n=k=>R()*k|0,out=[];await benchFill(3);const W=doc.w,H=doc.h;
const shape=()=>{const k=n(6),far=R()<.2?1.6:1,x=(R()-(far-1)/2)*W*far,y=(R()-(far-1)/2)*H*far;if(k===0)return [encPoly([[0,0],[W,0],[W,H],[0,H],[0,0]])];if(k===1)return [encPoly([[x,y],[x+n(300)+1,y],[x+n(300)+1,y+n(300)+1],[x,y+n(300)+1]])];
const m=3+n(30),r=R()<.15?3:20+R()*300,p=()=>{const q=[];for(let i=0;i<m;i++){const a=i/m*6.2832,b=r*(.4+R()*.8);q.push([x+Math.cos(a)*b,y+Math.sin(a)*b])}return encPoly(q)};return k===2?[p(),p()]:[p()]};
const pen=(del)=>{S.opt.spz=[1,2,6,30,90][n(5)];S.opt.spp=n(2);const e=()=>({pressure:.1+R()*.9,pointerType:'pen'}),b=()=>[(R()*1.2-.1)*W,(R()*1.2-.1)*H];let q=b();const t=selPen(q,e(),del);for(let i=n(9);i>=0;i--){q=R()<.3?b():[q[0]+R()*60-30,q[1]+R()*60-30];t.move(q,e())}t.end()};
for(let g=0;g<160;g++){const k=n(11),u=S.undo.length;let t=['新','加','減','交','反轉','擴','縮','筆加','筆減','圖層','外'][k];
if(k<4)combine(shape(),k);else if(k===4)invertSel();else if(k===5)growSel([1,2,3,6,17][n(5)]);else if(k===6)growSel(-[1,2,3,6,17][n(5)]);else if(k===7)pen(false);else if(k===8)pen(true);else if(k===9)layerSel();else{if(S.sel){const s=doc.known.size;clearOutside();const o=[...doc.known.values()][s];out.push('清 '+(o?hash(o.s.join('|')):0));undo()}}
if(R()<.15&&S.sel){const q=S.sel.slice();q.f=5;setSel(q)}
out.push(g+' '+t+' '+(S.sel?S.sel.length+'/'+hash(S.sel.join('|'))+'/'+(S.sel.f||0):'無')+' '+(S.undo.length-u))}
return out'''
seed = sys.argv[3] if len(sys.argv) > 3 else '1'; a = []; log = []
size = ['901x703', '640x480', '1027x350'][int(seed) % 3]
for d in sys.argv[1:3]:
    p = Page(d, size, 1)
    try: a.append(p.ws.js(JS.replace('SEED', seed))); log += [x for x in p.ws.log if '連線' not in x]
    finally: p.close()
bad = [(x, y) for x, y in zip(*a) if x != y]
print('種子', seed, size, '比對', len(a[0]), '不同', len(bad), bad[:4], '有選取', sum('無' not in x for x in a[0]), dict(Counter(x.split()[1 if x[0] != '清' else 0] for x in a[0])), log[:2])
