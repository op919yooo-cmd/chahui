# 停筆後建立復原快照的停頓：python perf/snap.py <資料夾> [尺寸] [圖層]（降速 4 倍）
# 滿版圖層上畫 12 筆後停手，量停手後的長工作；接著復原 14 步，量每步時間
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '2894x4093', 4)
try:
    print(json.dumps(p.ws.js(r'''const z=s=>new Promise(r=>setTimeout(r,s));await benchFill(%s);await z(2500);let lt=[];new PerformanceObserver(l=>{for(const e of l.getEntries())lt.push(Math.round(e.duration))}).observe({type:'longtask'});
const K=Doc.prototype.key;let km=0;Doc.prototype.key=function(...a){const t=performance.now();try{return K.apply(this,a)}finally{km=Math.max(km,performance.now()-t)}};
const send=(t,x,y)=>{const s=toScreen(x,y),b=view.getBoundingClientRect();view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:5,pointerType:'pen',button:t==='pointermove'?-1:0,buttons:t==='pointerup'?0:1,pressure:.7,clientX:s[0]+b.left,clientY:s[1]+b.top}))};
setTool('pen',0);setSize(20);const l=layerOf(S.lay),W=doc.w,H=doc.h,out={停手後最長工作:[],快照函式最長:[]};
const line=async i=>{const a=i*.7;send('pointerdown',W*(.5+.47*Math.cos(a)),H*(.5+.47*Math.sin(a)));for(let j=1;j<5;j++){send('pointermove',W*(.5+.47*Math.cos(a+j*.5)),H*(.5+.47*Math.sin(a+j*.5)));await z(8)}send('pointerup',W*(.5+.47*Math.cos(a+2)),H*(.5+.47*Math.sin(a+2)))};
let i=0;for(let r=0;r<4;r++){do{await line(i++);await z(20)}while(l.ops.length%%12);await z(150);lt=[];km=0;await z(900);out.停手後最長工作.push(Math.max(0,...lt));out.快照函式最長.push(Math.round(km))}
out.快照數=l.keys.length;const u=[];for(let k=0;k<14;k++){const t=performance.now();undo();u.push(performance.now()-t);await z(60)}out.復原最久=Math.round(Math.max(...u));return out''' % (sys.argv[3] if len(sys.argv) > 3 else 6)), ensure_ascii=False))
finally: p.close()
