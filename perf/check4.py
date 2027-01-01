# 第 4 節：縮放顯示與新畫布預設。python perf/check4.py <舊> <新>；對照圖存到 perf/section4-zoom.png
import io, base64, json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFont
from run import Page
Z = [1, 2.5, 3, 6, 12, 12.1, 20]
def go(r):
    p = Page(r, '1600x1200'); w = p.ws; out = {}; im = []
    try:
        w.js("const q=Array.from({length:60},(_,i)=>q4([500+i*10,600+120*Math.sin(i/59*6.283),.15+.85*Math.sin(i/59*3.14)])).flat();doc.insert(cleanOp({i:'z',t:1,l:'l1',k:'b',b:slimBrush({...TOOL.pen.subs[0].b,sz:8}),c:'#1d1d24',a:1,p:enc(q,3)}));doc.render();document.querySelector('#over').style.visibility='hidden'")
        for z in Z:
            out[z] = w.js("setView({x:620,y:712,r:0,z:%s});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return getComputedStyle(document.querySelector('#stage canvas')).imageRendering" % z)
            b = w.js("const r=view.getBoundingClientRect();return [r.left+r.width/2-140,r.top+r.height/2-140]")
            im.append(Image.open(io.BytesIO(base64.b64decode(w.call('Page.captureScreenshot', format='png', clip=dict(x=b[0], y=b[1], width=280, height=280, scale=1))['data']))).convert('RGB'))
        out['限制'] = w.js("setView({z:99});const a=S.v.z;setView({z:12});const b=document.querySelector('#stage').className;setView({z:12.01});return [a,b,document.querySelector('#stage').className]")
        out['建立視窗'] = w.js("await roomsDlg();const d=[...document.querySelectorAll('.dlg')].pop(),s=[...d.querySelectorAll('select')][0];const o=[...s.options].map(x=>x.text);const first=s.selectedOptions[0].text;[...d.querySelectorAll('button')].find(b=>b.textContent==='建立').click();await new Promise(r=>setTimeout(r,900));const a=[first,o.length,new Set(o).size,doc.w,doc.h];await openRoom('abcdefghi1-1600x1200');a.push(doc.w,doc.h);return a")
        # 第一次開啟（沒有網址也沒有紀錄）
        w.js("localStorage.clear();1"); w.call('Page.navigate', url='http://127.0.0.1:%d/index.html?first' % p.srv.server_port)
        out['第一次開啟'] = w.js("for(let i=0;i<100&&(typeof doc==='undefined'||!doc||doc.loading);i++)await new Promise(r=>setTimeout(r,50));return [doc.w,doc.h,Math.round(S.v.z*100)+'%']") if not __import__('time').sleep(1.5) else 0
        return out, im, [x for x in w.log if '連線' not in x]
    finally: p.close()
with ThreadPoolExecutor(2) as x: R = list(x.map(go, sys.argv[1:3]))
for n, r in zip(('舊', '新'), R): print(n, json.dumps(r[0], ensure_ascii=False), r[2])
S = Image.new('RGB', (20 + len(Z) * 290, 650), '#eef0f3'); d = ImageDraw.Draw(S); F = ImageFont.truetype('C:/Windows/Fonts/msjh.ttc', 20)
for i, z in enumerate(Z):
    d.text((20 + i * 290, 8), '%g%%' % (z * 100) + ('（上：改前　下：改後）' if not i else ''), '#111', F)
    for j in (0, 1): S.paste(R[j][1][i], (20 + i * 290, 42 + j * 300))
S.save(os.path.dirname(os.path.abspath(__file__)) + '/section4-zoom.png')
