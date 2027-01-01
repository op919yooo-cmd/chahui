# 新舊版比對。python perf/check.py <新> <舊>；各部分同時跑
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import Page
new, old = sys.argv[1:3]; js = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'check.js'), encoding='utf-8').read(); K = 3
def job(a):
    root, code, size, layers = a; p = Page(root, size)
    try:
        p.ws.js(js.replace('const px', 'window.px').replace('const diffPx', 'window.diffPx').replace('const hashPx', 'window.hashPx').replace('const rnd', 'window.rnd'))
        if layers: p.ws.js('await benchFill(%d)' % layers)
        return p.ws.js(code), [x for x in p.ws.log if '連線' not in x]
    finally: p.close()
J = [(r, 'return opHash(%d,%d)' % (i, K), '1600x1200', 0) for i in range(K) for r in (new, old)] + [(new, 'return await liveCheck(%d,%d)' % (i, 3), s, n) for i, (s, n) in enumerate([('1600x1200', 1), ('1000x1500', 7), ('1300x900', 3)])] + [(new, 'return await liveCheck(%d,3)' % ((i + 1) % 3), '1100x1000', 7) for i in range(3)]
with ThreadPoolExecutor(6) as ex: R = list(ex.map(job, J))
same = tot = 0
for i in range(K):
    a, b = R[i * 2][0], R[i * 2 + 1][0]
    for k in a:
        tot += 1
        if a[k] == b[k]: same += 1
        else: print('不同', k, a[k], b[k])
print('新舊相同的筆刷', same, '/', tot)
for (v, log), j in zip(R, J):
    if log: print('log', log[:4])
for (v, log), j in list(zip(R, J))[K * 2:]: print(j[2], 'layers', j[3], json.dumps(v, ensure_ascii=False))
