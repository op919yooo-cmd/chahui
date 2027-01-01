# 大面積紙紋對照圖：python perf/paper5.py <舊> <新>（在專案資料夾執行）
import sys,io,base64; sys.path.insert(0,'perf')
from run import Page
from PIL import Image,ImageDraw,ImageFont
from concurrent.futures import ThreadPoolExecutor
def go(d):
    p=Page(d,'1000x1000')
    try: return Image.open(io.BytesIO(base64.b64decode(p.ws.js(r'''const c=mk(620,960);c.ctx.fillStyle='#fff';c.ctx.fillRect(0,0,620,960);let y=0;for(const[t,i,z]of[['pencil',4,300],['pencil',2,300],['brush',3,300]]){const d=new Doc(620,310,'#ffffff');d.layer('l1').m=cleanMeta({n:'a',o:1});d.insert(cleanOp({i:'q',t:1,l:'l1',k:'b',b:slimBrush({...TOOL[t].subs[i].b,sz:z}),c:'#1f4e8c',a:1,p:enc([[0,155,1],[620,155,1]].flatMap(q=>q4(q)),3)}));d.render();c.ctx.drawImage(d.comp,0,y);y+=320}return c.toDataURL()''').split(',')[1]))).convert('RGB')
    finally: p.close()
with ThreadPoolExecutor(2) as x: A,B=x.map(go,sys.argv[1:3])
im=Image.new('RGB',(1270,1010),'#eef0f3'); ImageDraw.Draw(im).text((12,8),'大面積紙紋，原寸（左：現在　右：試作版）　由上到下：粉彩、色鉛筆、水彩紙紋，300px','#111',ImageFont.truetype('C:/Windows/Fonts/msjh.ttc',20)); im.paste(A,(10,44)); im.paste(B,(640,44)); im.save('perf/section5/5-paper.png')
