/* 固定的效能測試，在頁面裡執行。await bench(['diag', …]) 傳回每項的數字（毫秒）
   每幀送 4 個筆的事件（相當於 240Hz 的筆），量相鄰兩幀的間隔，包含合成、上傳與顯示 */
window.bench = async names => {
  const frame = () => new Promise(r => requestAnimationFrame(r)), sleep = ms => new Promise(r => setTimeout(r, ms));
  while (!window.view2 && (typeof doc === 'undefined' || !doc || doc.loading)) await sleep(50);
  const W = doc.w, H = doc.h, med = a => { a = [...a].sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; }, pct = (a, p) => { a = [...a].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * p))] || 0; }, rd = x => Math.round(x * 10) / 10;
  let r = view.getBoundingClientRect(); // 只量一次，測試本身才不會逼頁面重排
  const send = (t, p) => { const s = toScreen(p[0], p[1]); view.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'pen', button: t === 'pointermove' ? -1 : 0, buttons: t === 'pointerup' ? 0 : 1, pressure: p[2] ?? .6, clientX: r.left + s[0], clientY: r.top + s[1] })); };
  /* path(k)：k 從 0 到 1 的位置；n：幀數 */
  const stroke = async (path, n, out) => {
    let last = await frame(); const js = [];
    send('pointerdown', path(0));
    for (let i = 0; i < n; i++) {
      const t = performance.now(); for (let j = 1; j <= 4; j++) send('pointermove', path((i * 4 + j) / (n * 4))); js.push(performance.now() - t);
      const now = await frame(); out.f.push(now - last); last = now;
    }
    const t = performance.now(); send('pointerup', path(1)); out.up.push(performance.now() - t); out.js.push(...js);
    const now = await frame(); out.f.push(now - last);
  };
  const pen = (t, i, sz) => { setTool(t, i); S.v0 = cur().b.sz; setSize(sz); S.opt.grid.sn = 0; S.ruler = null; S.sel = null; };
  const diag = (a, b) => k => [W * (.05 + .9 * (a + (b - a) * k)), H * (.05 + .9 * k), .4 + .5 * Math.sin(k * 9) ** 2];
  const run = {
    diag: async o => { pen('pen', 0, 12); for (let i = 0; i < 3; i++) await stroke(i % 2 ? diag(1, 0) : diag(0, 1), 14, o); }, // 約 14 幀畫完整條對角線
    brush: async o => { pen('pencil', 0, 40); for (let i = 0; i < 2; i++) await stroke(i % 2 ? diag(1, 0) : diag(0, 1), 14, o); },
    mix: async o => { pen('brush', 0, 60); await stroke(diag(0, 1), 16, o); },
    circle: async o => { pen('pen', 0, 12); const r = Math.min(W, H) * .4; for (let i = 0; i < 2; i++) await stroke(k => [W / 2 + r * Math.cos(k * 6.3), H / 2 + r * Math.sin(k * 6.3), .6], 24, o); },
    slow: async o => { pen('pen', 1, 3); await stroke(k => [W * .4 + 160 * k, H * .4 + 40 * Math.sin(k * 6), .5], 50, o); },
    huge: async o => { pen('pen', 0, 500); await stroke(k => [W * (.3 + .4 * k), H * (.3 + .4 * k), .8], 24, o); },
    short: async o => { pen('pen', 0, 8); for (let i = 0; i < 24; i++) await stroke(k => [W * .3 + i * 12 + 60 * k, H * .4 + 90 * k, .6], 3, o); },
    zoom: async o => { let l = await frame(); for (let i = 0; i < 40; i++) { zoomAt(i < 20 ? 1.06 : 1 / 1.06); const n = await frame(); o.f.push(n - l); l = n; } fit(); },
    undo: async o => { let l = await frame(); for (let i = 0; i < 12; i++) { undo(); const n = await frame(); o.f.push(n - l); l = n; } for (let i = 0; i < 12; i++) redo(); await frame(); }
  };
  const R = {};
  for (const n of names) {
    const o = { f: [], js: [], up: [] };
    fit(); await frame(); await sleep(250); await frame();
    await run[n](o);
    R[n] = { med: rd(med(o.f)), p95: rd(pct(o.f, .95)), max: rd(Math.max(...o.f)), ev: rd(med(o.js)), up: rd(med(o.up)), n: o.f.length };
    await sleep(120);
  }
  return R;
};
/* 讓畫布有內容：n 個圖層，每層幾筆 */
window.benchFill = async n => {
  while (typeof doc === 'undefined' || !doc || doc.loading) await new Promise(r => setTimeout(r, 50));
  const q = doc.w, h = doc.h;
  for (let i = 0; i < n; i++) {
    const id = i ? 'Lbench' + i : 'l1';
    if (i) { doc.layer(id).m = cleanMeta({ n: 'b' + i, o: i + 1, a: i % 3 ? 1 : .8, b: i % 4 === 3 ? 'multiply' : 'source-over' }); }
    for (let k = 0; k < 3; k++) { const o = { i: 'bench' + i + '_' + k, t: 1 + i * 10 + k, l: id, k: 'b', b: slimBrush({ ...TOOL.pen.subs[0].b, sz: 90 }), c: ['#3a6ea5', '#c0392b', '#7a9e4b'][k], a: .8 }; o.p = enc([[.1, .2 + k * .2], [.5, .1 + k * .3], [.9, .3 + k * .2]].flatMap(p => q4([p[0] * q, p[1] * h, .8])), 3); doc.insert(o); }
  }
  S.lay = n > 1 ? 'Lbench' + (n >> 1) : 'l1'; layersUI(); doc.touch();
  await new Promise(r => setTimeout(r, 600));
};
