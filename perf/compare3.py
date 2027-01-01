# 第 3 節新舊對照圖：python perf/compare3.py <舊> <新>，圖存到 perf/section3/
import base64, io, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFont
from run import Page
HERE = os.path.dirname(os.path.abspath(__file__)) + '/section3/'
JS = r'''const o={},mkd=()=>{const d=new Doc(doc.w,doc.h,'#ffffff');d.layer('l1').m=cleanMeta({n:'a',o:1});d.k=0;return d},add=(d,b,pts,c='#1d1d24')=>d.insert(cleanOp({i:'e'+d.k,t:++d.k,l:'l1',k:'b',b:slimBrush(b),c,a:1,p:enc(pts.flatMap(p=>q4(p)),3)})),
cut=(d,x,y,w,h)=>{d.render();const c=mk(w,h);c.ctx.drawImage(d.comp,-x,-y);return c.toDataURL()},G=TOOL.pen.subs[0].b,
S=(x,y,w,h)=>Array.from({length:60},(_,i)=>{const k=i/59;return[x+w*k,y+h*Math.sin(k*6.283),.08+.92*Math.sin(k*3.1416)**1.3]});
for(const z of [1,3,8,30,100]){const d=mkd(),R=z>50?80:45,p=[];for(let i=0;i<=120;i++)p.push([400.3+R*Math.cos(i/120*6.28319),300.2+R*Math.sin(i/120*6.28319),1]);add(d,{...G,sz:z,ps:0},p);const q=R+z/2;o['c'+z]=cut(d,Math.round(400+q*.72-24),Math.round(300-q*.72-16),40,40)}
for(const[t,i,z]of[['pen',0,8],['pen',1,4],['pen',3,6],['pen',5,26],['erase',0,24]]){const s=TOOL[t].subs[i],d=mkd();if(s.b.er)add(d,{...G,sz:190,ps:0},[[90,100,1],[510,100,1]],'#3a6ea5');const pts=S(40,100,520,55);add(d,{...s.b,sz:z},pts);o['s:'+s.n+' '+z+'px']=cut(d,0,0,600,200)}
const d=mkd(),r=(s=>()=>(s=s*16807%2147483647)/2147483647)(7);
for(let i=0;i<26;i++){const a=-2.9+i*.105,l=150+r()*70,c=(r()-.5)*.9;add(d,{...G,sz:5+r()*3},Array.from({length:24},(_,k)=>{const t=k/23,b=a+c*t;return[300+Math.cos(b)*(70+l*t),300+Math.sin(b)*(60+l*t),Math.sin(t*3.1416)*.9+.08]}))}
const arc=(x,y,a,b,f,g,z)=>add(d,{...G,sz:z},Array.from({length:30},(_,k)=>{const t=k/29,w=f+(g-f)*t;return[x+a*Math.cos(w),y+b*Math.sin(w),.3+.7*Math.sin(t*3.14)]}));
arc(300,310,92,118,.1,3.04,6);for(const x of[258,342]){arc(x,305,22,15,3.5,5.9,9);arc(x,309,9,13,0,6.3,5);arc(x,284,26,10,3.7,5.7,4)}arc(300,372,16,7,.3,2.8,4);
o.art=cut(d,60,60,480,400);return o'''
def go(r):
    p = Page(r, '1600x1200')
    try: return {k: Image.open(io.BytesIO(base64.b64decode(v.split(',')[1]))).convert('RGB') for k, v in p.ws.js(JS).items()}
    finally: p.close()
with ThreadPoolExecutor(2) as x: A, B = x.map(go, sys.argv[1:3])
F = lambda n: ImageFont.truetype('C:/Windows/Fonts/msjh.ttc', n); BG = '#eef0f3'; N = Image.NEAREST
def sheet(w, h, title):
    im = Image.new('RGB', (w, h), BG); d = ImageDraw.Draw(im); d.text((20, 12), title, '#111', F(24)); return im, d
ks = ['c1', 'c3', 'c8', 'c30', 'c100']; im, d = sheet(20 + 5 * 300, 690, '圓的邊緣，放大 7 倍（上：現在　下：試作版）')
for i, k in enumerate(ks):
    d.text((20 + i * 300, 52), k[1:] + 'px', '#111', F(20))
    for j, s in enumerate((A, B)): im.paste(s[k].resize((280, 280), N), (20 + i * 300, 84 + j * 300))
im.save(HERE + '1-circle.png')
ks = [k for k in A if k[0] == 's']; im, d = sheet(1240, 60 + len(ks) * 420, '壓感 S 曲線（左：現在　右：試作版）　上排原寸，下排放大 5 倍')
for i, k in enumerate(ks):
    y = 56 + i * 420; d.text((20, y), k[2:], '#111', F(20))
    bx = (130, 135 if 'px' in k else 0, 250, 171)
    for j, s in enumerate((A, B)):
        im.paste(s[k].crop((0, 20, 590, 180)), (20 + j * 610, y + 30)); im.paste(s[k].crop((110, 120, 228, 156)).resize((590, 180), N), (20 + j * 610, y + 200))
im.save(HERE + '2-scurve.png')
im, d = sheet(1000, 900, '線稿範例：G筆（左：現在　右：試作版）　上排原寸，下排放大 4 倍')
for j, s in enumerate((A, B)): im.paste(s['art'], (15 + j * 490, 56)); im.paste(s['art'].crop((170, 205, 290, 305)).resize((480, 400), N), (15 + j * 490, 476))
im.save(HERE + '3-lineart.png')
