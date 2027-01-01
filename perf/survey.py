# 廣泛試用：每種工具與圖層操作各做兩次，找出停住的地方。python perf/survey.py <資料夾> [尺寸] [圖層] [只跑含這些字的項目，用逗號分開]（降速 4 倍，毫秒）
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
a = sys.argv[1:] + [None] * 4
p = Page(a[0], a[1] or '2400x1700', 4)
try:
    r = p.ws.js(r'''await benchFill(LAYERS);const z=s=>new Promise(r=>setTimeout(r,s)),fr=()=>new Promise(requestAnimationFrame);await z(5000);let lt=[];new PerformanceObserver(l=>{for(const e of l.getEntries())lt.push(Math.round(e.duration))}).observe({type:'longtask'});
const W=doc.w,H=doc.h,send=(t,x,y)=>{const s=toScreen(x*W,y*H),b=view.getBoundingClientRect();view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:5,pointerType:'pen',button:t==='pointermove'?-1:0,buttons:t==='pointerup'?0:1,pressure:.6,clientX:s[0]+b.left,clientY:s[1]+b.top}))},med=a=>Math.round([...a].sort((x,y)=>x-y)[a.length>>1]||0);
const only=ONLY,out=[],T=async(n,f)=>{if(only&&!only.some(k=>n.includes(k)))return;const q=[n];for(let k=0;k<2;k++){lt=[];let e='',fs=[];try{const x=await f(k);if(Array.isArray(x))fs=x}catch(x){e=x.message}await z(350);q.push(Math.max(0,...lt),med(fs),e)}out.push(q)};
const drag=(t,i,pts,n=12)=>async()=>{setTool(t,i);await z(60);const F=[];send('pointerdown',...pts[0]);let l=await fr();for(let k=1;k<=n;k++){const u=k/n*(pts.length-1),j=Math.min(pts.length-2,u|0),v=u-j;send('pointermove',pts[j][0]+(pts[j+1][0]-pts[j][0])*v,pts[j][1]+(pts[j+1][1]-pts[j][1])*v);const m=await fr();F.push(m-l);l=m}send('pointerup',...pts[pts.length-1]);return F},tap=(t,i,x,y)=>async()=>{setTool(t,i);await z(60);send('pointerdown',x,y);send('pointerup',x,y)},D=[[.15,.15],[.85,.85]],O=[[.2,.2],[.8,.25],[.75,.8],[.25,.75],[.2,.2]],off=()=>setSel(null);
await T('長方形選取',drag('sel',0,D));await T('選取中畫筆',drag('pen',0,D));await T('反轉選取',()=>invertSel());await T('擴張選取',()=>growSel(6));off();
await T('橢圓選取',drag('sel',1,D));off();await T('套索選取',drag('sel',2,O));off();await T('選取筆',drag('sel',3,O));off();
await T('自動選取 全部',tap('wand',0,.05,.05));off();await T('自動選取 本層',tap('wand',1,.05,.05));off();
await T('填充 全部',tap('fill',0,.05,.05));await T('復原填充',()=>undo());await T('填充 本層',tap('fill',1,.05,.95));undo();await T('套索塗滿',drag('fill',3,O));await T('圍起來填色',drag('fill',4,O));
await T('漸層',drag('grad',0,D));await T('復原漸層',()=>undo());await T('圓形漸層',drag('grad',2,D));undo();await T('直線',drag('fig',0,D));await T('長方形',drag('fig',1,D));await T('集中線',drag('fig',3,D));undo();undo();
await T('移動圖層',drag('move',0,[[.4,.4],[.5,.45]]));await T('復原移動',()=>undo());
await T('變形開始',()=>startTransform());await T('變形拖曳',drag(S.tool,0,[[.5,.5],[.6,.55]]));await T('變形完成',()=>endTransform(true));
await T('不透明度',async()=>{const F=[];let l=await fr();for(let k=0;k<8;k++){editMeta(S.lay,{a:.9-k*.05});const m=await fr();F.push(m-l);l=m}return F});await T('混合模式',()=>editMeta(S.lay,{b:S.lay&&layerOf(S.lay).m.b==='multiply'?'screen':'multiply'}));
await T('隱藏顯示',()=>{const m=layerOf(S.lay).m;editMeta(S.lay,{v:m.v===0?1:0})});await T('新增蒙版',()=>addMask());await T('新增圖層',()=>addLayer());await T('複製圖層',()=>dupLayer());await T('向下合併',()=>mergeDown());await T('復原合併',()=>undo());
await T('選別的圖層',k=>{const a=[...doc.layers.values()].filter(l=>!l.m.mo&&!l.m.del);selectLayer(a[k])});await T('縮放',async()=>{const F=[];let l=await fr();for(let k=0;k<12;k++){zoomAt(k<6?1.1:1/1.1);const m=await fr();F.push(m-l);l=m}return F});await T('手掌平移',drag('hand',0,[[.3,.3],[.6,.5]]));await T('旋轉',drag('hand',1,[[.3,.3],[.6,.5]]));fit();await T('吸管',drag('eye',0,D));
return out'''.replace('LAYERS', a[2] or '5').replace('ONLY', json.dumps(a[3].split(',')) if a[3] else 'null'))
    print('項目：第一次 最長工作／拖曳每幀｜第二次')
    for x in sorted(r, key=lambda x: -max(x[1], x[4])): print(x[0], f'{x[1]}／{x[2]}｜{x[4]}／{x[5]}', x[3] or x[6])
    print([x for x in p.ws.log if '連線' not in x][:3])
finally: p.close()
