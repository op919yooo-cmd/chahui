# 效能分析：python perf/prof.py <資料夾> <尺寸> <測試名稱> — 列出各函式自己花的時間
import json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from collections import Counter
from run import Page
p = Page(sys.argv[1], sys.argv[2], 4)
try:
    w = p.ws; w.js('await benchFill(1)'); w.call('Profiler.enable'); w.call('Profiler.setSamplingInterval', interval=200); w.call('Profiler.start')
    r = w.js('return await bench(%s)' % json.dumps(sys.argv[3:4])); q = w.call('Profiler.stop')['profile']
    N = {n['id']: n for n in q['nodes']}; par = {c: n['id'] for n in q['nodes'] for c in n.get('children', [])}; T = Counter(); C = Counter()
    for i, d in zip(q['samples'], q['timeDeltas']):
        n = N[i]; f = n['callFrame']; T[f['functionName'] or '(anon)'] += d / 1000
        j = i; seen = set()
        while j:
            g = N[j]['callFrame']; k = (g['functionName'] or '(anon)') + ':' + str(g['lineNumber'] + 1)
            if k not in seen: seen.add(k); C[k] += d / 1000
            j = par.get(j)
    print(r); tot = sum(T.values()); print('自己', [(k, round(v)) for k, v in T.most_common(14)], round(tot)); print('含內部', [(k, round(v)) for k, v in C.most_common(26)])
finally: p.close()
