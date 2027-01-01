# 縮圖：畫完、復原、換圖層、蒙版後會更新；下筆途中不更新，收筆後補上。python perf/thumb.py <資料夾>
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], '1000x800')
try:
    print(json.dumps(p.ws.js(r'''const z=s=>new Promise(r=>setTimeout(r,s)),o={},ink=c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)n+=d[i];return n},row=(id,q='canvas:not(.mc)')=>document.querySelector(`.lay[data-id="${id}"]`).querySelector(q);
const send=(t,x,y)=>{const s=toScreen(x,y),b=view.getBoundingClientRect();view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:5,pointerType:'pen',button:t==='pointermove'?-1:0,buttons:t==='pointerup'?0:1,pressure:.7,clientX:s[0]+b.left,clientY:s[1]+b.top}))};
const line=async(y,hold)=>{send('pointerdown',200,y);for(let i=1;i<9;i++){send('pointermove',200+i*60,y);await z(10)}if(hold)await hold();send('pointerup',700,y)};
setTool('pen',0);setSize(60);const a=S.lay;await line(300);await z(1500);o.畫完有更新=ink(row(a))>0;
addLayer();const b=S.lay;await z(50);const n0=ink(row(b));await line(500);let mid;await line(600,async()=>{await z(1800);mid=ink(row(b))});o.途中沒更新=mid===n0;await z(1500);const n1=ink(row(b));o.收筆後補上=n1>n0;
const ka=ink(row(a));undo();await z(1500);o.復原有更新=ink(row(b))<n1&&ink(row(a))===ka;redo();await z(1500);o.重做有更新=ink(row(b))===n1;
addMask();await z(300);const mc=()=>row(b,'.mc'),m0=ink(mc());setTool('erase',0);setSize(80);await line(400);await z(1500);o.蒙版有更新=ink(mc())!==m0;
const r=(await Store.rooms()).find(r=>r.id===code);o.房間縮圖=!!r&&r.th.length>500;return o'''), ensure_ascii=False), [x for x in p.ws.log if '連線' not in x and 'nostr' not in x])
finally: p.close()
