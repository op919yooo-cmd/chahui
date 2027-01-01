/* 正確性測試，在頁面裡執行 */
const px = c => new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer);
const diffPx = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ((a[i] >>> 24) || (b[i] >>> 24))) n++; return n; };
const hashPx = a => { let h = 0; for (let i = 0; i < a.length; i++) h = Math.imul(h, 31) + a[i] | 0; return h; };
const rnd = s => () => (s = Math.imul(s ^ s >>> 15, s | 1) + 0x6D2B79F5 | 0, ((s ^ s >>> 14) >>> 0) / 4294967296);
/* 一般的筆刷操作，新舊版算出來要一樣。part/of：分工 */
window.opHash = (part, of) => {
  const out = {}, W = doc.w, H = doc.h; let n = 0;
  for (const t of TOOLS.filter(t => isBrush(t.id))) for (let i = 0; i < t.subs.length; i++) {
    if (t.subs[i].vx || n++ % of !== part) continue;
    const d = new Doc(W, H, '#ffffff'), r = rnd(n * 77 + 5); d.layer('l1').m = cleanMeta({ n: 'a', o: 1 });
    for (let k = 0; k < 7; k++) {
      const b = slimBrush({ ...t.subs[i].b, sz: [8, 40, 120, 300][k % 4] }), pts = []; let x = r() * W, y = r() * H;
      for (let j = 0; j < 14; j++) { pts.push(...q4([x, y, .2 + r() * .8])); x += (r() - .35) * W * .2; y += (r() - .4) * H * .2; }
      const o = { i: 'chk' + n + '_' + k, t: k + 1, l: 'l1', k: 'b', b, c: ['#3a6ea5', '#c0392b', '#202020'][k % 3], a: k % 2 ? .6 : 1, p: enc(pts, 3) };
      if (k === 3) o.y = { n: 3, m: 1, x: W >> 1, y: H >> 1 };
      if (k === 4) o.s = [enc([W * .2, H * .1, W * .8, H * .3, W * .6, H * .9].map(v => Math.round(v * 2)), 2)];
      if (k === 5) { o.s = [enc([W * .2, H * .1, W * .8, H * .3, W * .6, H * .9].map(v => Math.round(v * 2)), 2)]; o.sf = 20; }
      if (k === 6) o.al = 1;
      d.insert(cleanOp(o));
    }
    const before = hashPx(px(d.layer('l1').cv)); d.setUndo('chk' + n + '_6', 1, 1); d.setUndo('chk' + n + '_5', 1, 1); d.render();
    out[t.subs[i].n] = [before, hashPx(px(d.layer('l1').cv)), hashPx(px(d.comp))];
  }
  return out;
};
/* 實際下筆：途中與收筆後，分格更新＝整張重新合成＝畫面上的畫布；重播紀錄＝畫出來的 */
window.liveCheck = async (part, of) => {
  const bad = [], out = { frames: 0, strokes: 0 }, r = rnd(991 + part), W = doc.w, H = doc.h; let n = 0;
  const send = (t, p) => { const b = view.getBoundingClientRect(), s = toScreen(p[0], p[1]); view.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'pen', button: t === 'pointermove' ? -1 : 0, buttons: 1, pressure: p[2], clientX: b.left + s[0], clientY: b.top + s[1] })); };
  const same = name => { doc.render(); const a = px(doc.comp), b = px(doc.show), q = diffPx(a, b); doc.touch(); doc.render(); const e = diffPx(a, px(doc.comp)); out.frames++; if (q || e) bad.push(name + ' 畫面' + q + ' 合成' + e); };
  S.opt.grid.sn = 0; doc.focus = S.lay;
  for (const t of TOOLS.filter(t => isBrush(t.id))) for (let i = 0; i < t.subs.length; i++) {
    if (t.subs[i].vx || n++ % of !== part) continue;
    setTool(t.id, i); const z = cur().b.sz; cur().b.sz = [14, 60, 200][n % 3];
    S.ruler = n % 4 === 1 ? { t: 'sym', c: 3, x: W >> 1, y: H >> 1, a: 0 } : null;
    S.sel = n % 5 === 2 ? [enc([W * .1, H * .1, W * .9, H * .2, W * .7, H * .95].map(v => Math.round(v * 2)), 2)] : null;
    let x = W * r(), y = H * r(); send('pointerdown', [x, y, .5]); doc.render();
    for (let j = 0; j < 9; j++) { x += (r() - .4) * W * .25; y += (r() - .4) * H * .25; send('pointermove', [x, y, .2 + r() * .8]); doc.render(); if (j % 4 === 3) same(t.subs[i].n + ' 途中'); }
    send(n % 7 === 6 ? 'pointercancel' : 'pointerup', [x, y, .5]); same(t.subs[i].n + ' 收筆'); out.strokes++;
    if (n % 3 === 0) { undo(); same(t.subs[i].n + ' 復原'); redo(); same(t.subs[i].n + ' 重做'); }
    cur().b.sz = z;
  }
  S.ruler = S.sel = null;
  const d = new Doc(W, H, doc.bg); for (const [k, l] of doc.layers) if (l.m) d.layer(k).m = l.m;
  const ops = [...doc.known.values()].map(o => { const q = bareOp(o); q.p = o.p; if (o.u) { q.u = o.u; q.v = o.v; } return q; }).sort(() => r() - .5);
  for (const o of ops) d.insert(o); d.render(); doc.touch(); doc.render();
  out.replay = diffPx(px(d.comp), px(doc.comp)); out.pool = doc.pool.filter(c => px(c).some(v => v)).length; out.ops = ops.length; out.bad = bad.slice(0, 12); out.nbad = bad.length;
  return out;
};
