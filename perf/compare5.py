# 第 5 節新舊對照圖：python perf/compare5.py <舊> <新>，圖存到 perf/section5/
import base64, io, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFont
from run import Page
HERE = os.path.dirname(os.path.abspath(__file__)) + '/section5/'
SETS = {'1-pen': ('沾水筆與平塗', [('pen', 2), ('pen', 4), ('brush', 6)]), '2-pencil': ('鉛筆類', [('pencil', i) for i in range(5)]), '3-water': ('水彩與油彩', [('brush', i) for i in range(6)]), '4-air': ('噴槍、網點與軟橡皮', [('air', i) for i in range(4)] + [('deco', 5), ('erase', 1), ('erase', 2)])}
JS = r'''const o={};for(const[t,i]of %s){const s=TOOL[t].subs[i],d=new Doc(620,230,'#ffffff');d.layer('l1').m=cleanMeta({n:'a',o:1});let k=0;const add=(b,p,c,a)=>d.insert(cleanOp({i:'e'+k,t:++k,l:'l1',k:'b',b:slimBrush(b),c,a,p:enc(p.flatMap(q=>q4(q)),3)}));
if(s.b.er)add({...TOOL.pen.subs[0].b,sz:200,ps:0},[[90,115,1],[530,115,1]],'#3a6ea5',1);const big=s.b.sz>90;
add(s.b,Array.from({length:60},(_,i)=>{const k=i/59;return[70+480*k,115+(big?20:55)*Math.sin(k*6.283),.08+.92*Math.sin(k*3.1416)**1.3]}),'#1f4e8c',s.a);d.render();const c=mk(620,230);c.ctx.drawImage(d.comp,0,0);o[s.n]=[c.toDataURL(),Math.round(s.b.sz)]}return o'''
def go(r):
    p = Page(r, '1000x1000'); R = {}
    try:
        for k, (n, l) in SETS.items():
            import json
            R[k] = {a: (Image.open(io.BytesIO(base64.b64decode(v[0].split(',')[1]))).convert('RGB'), v[1]) for a, v in p.ws.js(JS % json.dumps(l)).items()}
        return R
    finally: p.close()
with ThreadPoolExecutor(2) as x: A, B = x.map(go, sys.argv[1:3])
F = lambda n: ImageFont.truetype('C:/Windows/Fonts/msjh.ttc', n)
for k, (title, _) in SETS.items():
    n = list(A[k]); im = Image.new('RGB', (1270, 50 + len(n) * 460), '#eef0f3'); d = ImageDraw.Draw(im); d.text((12, 8), title + '（左：現在　右：試作版）　上排原寸，下排放大 4 倍', '#111', F(22))
    for i, a in enumerate(n):
        y = 46 + i * 460; d.text((12, y), '%s %dpx' % (a, A[k][a][1]), '#111', F(18))
        for j, s in enumerate((A, B)):
            g = s[k][a][0]; im.paste(g, (10 + j * 630, y + 26)); im.paste(g.crop((130, 128, 285, 173)).resize((620, 180), Image.NEAREST), (10 + j * 630, y + 262))
    im.save(HERE + k + '.png')
