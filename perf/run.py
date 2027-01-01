# 用無頭 Chrome 跑固定的效能測試。只用標準函式庫。
# python perf/run.py <網頁資料夾> [--throttle 4] [--size 2894x4093] [--layers 1] [--reps 3] [--js 檔案或程式] [名稱…]
import argparse, base64, functools, http.server, json, os, shutil, socket, struct, subprocess, sys, tempfile, threading, time, urllib.request
CH = [r'C:\Program Files\Google\Chrome\Application\chrome.exe', r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe']
class WS:
    def __init__(s, url):
        host, path = url[5:].split('/', 1); h, p = host.split(':')
        s.k = socket.create_connection((h, int(p)), timeout=600); s.buf = b''; s.id = 0; s.log = []
        s.k.sendall(f'GET /{path} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {base64.b64encode(os.urandom(16)).decode()}\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode())
        while b'\r\n\r\n' not in s.buf: s.buf += s.k.recv(4096)
        s.buf = s.buf.split(b'\r\n\r\n', 1)[1]
    def rd(s, n):
        while len(s.buf) < n: s.buf += s.k.recv(1 << 20)
        r, s.buf = s.buf[:n], s.buf[n:]; return r
    def msg(s):
        out = b''
        while True:
            a, b = s.rd(2); n = b & 127
            if n == 126: n = struct.unpack('>H', s.rd(2))[0]
            elif n == 127: n = struct.unpack('>Q', s.rd(8))[0]
            d = s.rd(n)
            if a & 15 in (0, 1, 2): out += d
            if a & 128 and a & 15 in (0, 1, 2): return json.loads(out)
    def call(s, m, **p):
        s.id += 1; d = json.dumps({'id': s.id, 'method': m, 'params': p}).encode(); n = len(d); k = os.urandom(4)
        h = bytes([129, 128 | (n if n < 126 else 126 if n < 65536 else 127)]) + (b'' if n < 126 else struct.pack('>H', n) if n < 65536 else struct.pack('>Q', n))
        s.k.sendall(h + k + bytes(c ^ k[i & 3] for i, c in enumerate(d)))
        while True:
            r = s.msg()
            if r.get('id') == s.id:
                if 'error' in r: raise RuntimeError(r['error'])
                return r['result']
            if r.get('method') == 'Runtime.exceptionThrown': s.log.append(r['params']['exceptionDetails'].get('exception', {}).get('description', '?')[:300])
            if r.get('method') == 'Runtime.consoleAPICalled' and r['params']['type'] in ('error', 'warning'): s.log.append(str([a.get('value', a.get('description')) for a in r['params']['args']])[:300])
    def js(s, code):
        r = s.call('Runtime.evaluate', expression='(async()=>{' + code + '})()', awaitPromise=True, returnByValue=True)
        if 'exceptionDetails' in r: raise RuntimeError(r['exceptionDetails'].get('exception', {}).get('description'))
        return r['result'].get('value')
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.js': 'text/javascript'}
    def log_message(s, *a): pass
    def end_headers(s): s.send_header('Cache-Control', 'no-store'); super().end_headers()
class Page:
    def __init__(s, root, size, throttle=1, view=(1280, 900), dpr=1, mobile=False, code='perfbench2'):
        http.server.ThreadingHTTPServer.handle_error = lambda *a: None
        s.srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=root)); threading.Thread(target=s.srv.serve_forever, daemon=True).start()
        s.tmp = tempfile.mkdtemp(prefix='chb'); exe = next(p for p in CH if os.path.exists(p))
        s.p = subprocess.Popen([exe, '--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + s.tmp, '--no-first-run', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', '--window-size=%d,%d' % view, 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        f = os.path.join(s.tmp, 'DevToolsActivePort')
        for _ in range(100):
            if os.path.exists(f) and os.path.getsize(f): break
            time.sleep(.1)
        for i in range(20): # Chrome 正在寫這個檔案時會打不開，再試
            time.sleep(.3)
            try: port = open(f).read().split()[0]; break
            except (PermissionError, IndexError):
                if i == 19: raise
        t = [x for x in json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json')) if x['type'] == 'page'][0]
        s.ws = w = WS(t['webSocketDebuggerUrl']); w.call('Runtime.enable'); w.call('Page.enable')
        w.call('Emulation.setDeviceMetricsOverride', width=view[0], height=view[1], deviceScaleFactor=dpr, mobile=mobile)
        w.call('Page.navigate', url=f'http://127.0.0.1:{s.srv.server_port}/index.html#{code}-{size}'); time.sleep(1.5)
        w.k.settimeout(90)
        w.js('for(let i=0;i<900&&(typeof doc==="undefined"||!doc||doc.loading);i++)await new Promise(r=>setTimeout(r,50));S.me.n="bench";for(let i=0;i<20&&!document.querySelector(".dlg");i++)await new Promise(r=>setTimeout(r,50));document.querySelectorAll(".dlg").forEach(d=>d.remove());')
        w.k.settimeout(600)
        w.js(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bench.js'), encoding='utf-8').read())
        if throttle > 1: w.call('Emulation.setCPUThrottlingRate', rate=throttle)
    def shot(s, path): open(path, 'wb').write(base64.b64decode(s.ws.call('Page.captureScreenshot', format='png')['data']))
    def close(s):
        try: s.ws.call('Browser.close')
        except Exception: pass
        try: s.p.wait(8)
        except Exception: s.p.kill()
        s.srv.shutdown(); shutil.rmtree(s.tmp, ignore_errors=True)
if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('root'); a.add_argument('names', nargs='*'); a.add_argument('--throttle', type=float, default=4); a.add_argument('--size', default='2894x4093'); a.add_argument('--layers', type=int, default=1); a.add_argument('--reps', type=int, default=3); a.add_argument('--gpu', action='store_true')
    o = a.parse_args(); names = o.names or ['diag', 'brush', 'mix', 'circle', 'slow', 'huge', 'short', 'zoom', 'undo']; al = []
    for i in range(o.reps):
        g = Page(o.root, o.size, o.throttle)
        try:
            if i == 0: print(g.ws.js('const g=document.createElement("canvas").getContext("webgl"),e=g&&g.getExtension("WEBGL_debug_renderer_info");return navigator.userAgent.match(/Chrome.[0-9]+/)[0]+" "+(g?g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER):"no gl")'))
            g.ws.js('await benchFill(%d)' % o.layers); al.append(g.ws.js('return await bench(%s)' % json.dumps(names)))
            if g.ws.log: print('log', g.ws.log[:5])
        finally: g.close()
    med = lambda v: sorted(v)[len(v) // 2]
    print(f'{o.size} layers={o.layers} throttle={o.throttle:g} reps={o.reps}')
    for n in names: print(f'{n:8}', '  '.join(f'{k}={med([r[n][k] for r in al]):g}' for k in ('med', 'p95', 'max', 'ev', 'up')))
