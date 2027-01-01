# 復原快照：每張都要等於重播到那一筆的圖層；做到一半被打斷、深度復原重做後也要和重播相同。python perf/keycheck.py <資料夾> [種子]
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], '1700x1300', 4)
try:
    print(json.dumps(p.ws.js(r'''const z=s=>new Promise(r=>setTimeout(r,s)),R=rng(%s),px=c=>new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer),df=(a,b)=>{const x=px(a),y=px(b);let n=0;for(let i=0;i<x.length;i++)if(x[i]!==y[i])n++;return n};
await benchFill(2);await z(500);const o={快照比對:0,快照不同:0,圖層不同:0,分段完成:0,中途作廢:0};
if(Doc.prototype.keyBg){const K=Doc.prototype.keyBg;Doc.prototype.keyBg=async function(l){const k=l.keys[l.keys.length-1];await K.call(this,l);const q=l.keys[l.keys.length-1];if(q&&q!==k&&q.c instanceof Tiles)o.分段完成++;else o.中途作廢++}}
const l=layerOf(S.lay),replay=ops=>{const D=new Doc(doc.w,doc.h,''),L=D.layer('x');for(const op of ops)if(!op.u){const q=JSON.parse(JSON.stringify(bareOp(op)));q.l='x';D.apply(L,q)}return L.cv};
const seen=new WeakSet(),chk=()=>{for(const k of l.keys)if(!seen.has(k)){seen.add(k);const c=mk(doc.w,doc.h);drawKey(c.ctx,k);o.快照比對++;if(df(c,replay(l.ops.slice(0,k.n))))o.快照不同++}if(df(l.cv,replay(l.ops)))o.圖層不同++};
const send=(t,x,y)=>{const s=toScreen(x,y),b=view.getBoundingClientRect();view.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:5,pointerType:'pen',button:t==='pointermove'?-1:0,buttons:t==='pointerup'?0:1,pressure:.3+R()*.7,clientX:s[0]+b.left,clientY:s[1]+b.top}))};
const T=[['pen',0],['pencil',0],['brush',1],['erase',0],['air',0]];
for(let r=0;r<5;r++){const[t,i]=T[R()*5|0];setTool(t,i);setSize(8+R()*60);const n=11+(R()*16|0);
 for(let j=0;j<n;j++){let x=R()*1700,y=R()*1300;send('pointerdown',x,y);for(let k=0;k<3;k++){x+=(R()-.5)*500;y+=(R()-.5)*500;send('pointermove',x,y)}send('pointerup',x,y);if(l.due&&R()<.6)doc.keyBg?doc.keyBg(l):0;await z(R()<.5?0:R()*30)}
 await z(R()<.5?40:420);chk();const u=2+(R()*22|0);for(let k=0;k<u;k++){undo();if(R()<.2)await z(5)}if(R()<.5)await z(300);chk();if(R()<.6)for(let k=0;k<u;k++)redo();chk()}
o.筆數=l.ops.length;return o''' % (sys.argv[2] if len(sys.argv) > 2 else 1)), ensure_ascii=False), [x for x in p.ws.log if '連線' not in x and 'nostr' not in x][:3])
finally: p.close()
