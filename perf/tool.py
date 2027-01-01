# 第一次換工具要停多久：python perf/tool.py <資料夾> [尺寸]（降速 4 倍）。數字是 setTool 佔用的毫秒與之後最長一幀
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
p = Page(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '2400x1700', 4)
try:
    r = p.ws.js("const WAIT=%d;" % (int(sys.argv[3]) if len(sys.argv) > 3 else 1500) + r'''const z=s=>new Promise(r=>setTimeout(r,s)),fr=()=>new Promise(r=>requestAnimationFrame(r)),o={};await z(WAIT);
const go=async(t,i)=>{let l=await fr();const a=performance.now();i===undefined?setTool(t):setTool(t,i);const d=performance.now()-a;let m=0;for(let k=0;k<12;k++){const n=await fr();m=Math.max(m,n-l);l=n}return[Math.round(d),Math.round(m)]};
for(const t of ['pen','pencil','brush','air','deco','erase','blend'])o[t]={第一次:await go(t)};for(const t in o)o[t].第二次=await go(t);return o''')
    for k, v in r.items(): print(k, json.dumps(v, ensure_ascii=False))
finally: p.close()
