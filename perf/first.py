# 開啟畫布後的第一筆會不會卡：python perf/first.py <資料夾> [尺寸] [圖層數] [工具…]。每種工具都用新開的頁面，量第 1、2、3 筆的最長一幀
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
root = sys.argv[1]; size = sys.argv[2] if len(sys.argv) > 2 else '2894x4093'; n = int(sys.argv[3]) if len(sys.argv) > 3 else 6
JS = r'''window.SL=[];const wrap=(o,n,l)=>{const f=o[n];o[n]=function(...a){const t=performance.now();try{return f.apply(this,a)}finally{const e=performance.now()-t;if(e>12)SL.push([(l||n)+(this&&this.canvas?' '+this.canvas.width+'x'+this.canvas.height:''),Math.round(e)])}}};
for(const k of ['draw','tmp','below','fill','paintStep','copy','insert','key'])if(Doc.prototype[k])wrap(Doc.prototype,k);for(const k of ['flush','peek','drawTo','end','free'])if(Stroke.prototype[k])wrap(Stroke.prototype,k,'Stroke.'+k);
for(const k of ['drawImage','getImageData','putImageData','clearRect','fillRect','fill'])wrap(CanvasRenderingContext2D.prototype,k);
const out=[];for(let i=0;i<3;i++){SL.length=0;const r=await bench([T]);out.push([r[T].max,r[T].p95,SL.slice(0,14)])}return out'''
for t in sys.argv[4:] or ['diag', 'brush', 'mix']:
    p = Page(root, size, 4)
    try:
        p.ws.js('await benchFill(%d);await new Promise(r=>setTimeout(r,2500))' % n)
        for i, r in enumerate(p.ws.js('const T=%s;' % json.dumps(t) + JS)): print(t, '第', i + 1, '輪 最長', r[0], 'p95', r[1], json.dumps(r[2]) if i < 2 else '')
    finally: p.close()
