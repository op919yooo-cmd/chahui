/* 面板、選單、對話框與啟動 */
'use strict';

/* ---------- 對話框 ---------- */
function dlg(title, body, btns, o = {}) {
  let open = true;
  const close = () => { if (!open) return; open = false; d.remove(); if (o.close) o.close(); };
  const pri = btns.find(b => b[2]);
  const f = h('form', { onsubmit: e => { e.preventDefault(); if (pri && pri[1](close) !== false) close(); } },
    h('h2', null, title), h('div.bd', null, body),
    h('div.ft', null, btns.map(b => h('button' + (b[2] ? '.pri' : ''), { type: b[2] ? 'submit' : 'button', onclick: b[2] ? null : () => { if (!b[1] || b[1](close) !== false) close(); } }, b[0]))));
  const d = h('div.dlg' + (o.side ? '.side' : ''), { onkeydown: e => { e.stopPropagation(); if (e.key === 'Escape') close(); } }, f);
  document.body.append(d);
  const i = !o.nofocus && f.querySelector('input[type=text],textarea');
  if (i) i.focus();
  return close;
}
function scale(lo, hi, o) { // 滑桿位置與數值的換算；log 用對數刻度，小數值才容易調準
  const step = o.log ? 1 : o.step || 1;
  return { up: x => o.log ? lo * Math.pow(hi / lo, x / 1000) : +x, dn: x => o.log ? 1000 * Math.log(clamp(x, lo, hi) / lo) / Math.log(hi / lo) : x, rd: x => o.log && x < 10 ? Math.round(x * 10) / 10 : +(Math.round(x / step) * step).toFixed(3) };
}
function slider(n, lo, hi, v, on, o = {}) {
  const step = o.step || 1, { up, dn, rd } = scale(lo, hi, o);
  const r = h('input', { type: 'range', min: o.log ? 0 : lo, max: o.log ? 1000 : hi, step: o.log ? 1 : step, 'aria-label': n }), t = h('input', { type: 'number', min: lo, max: hi, step: o.log ? .1 : step, value: rd(v), 'aria-label': n });
  const fill = () => r.style.setProperty('--f', (r.value - r.min) / (r.max - r.min) * 100 + '%');
  r.value = dn(v);
  r.oninput = () => { const x = rd(up(r.value)); t.value = x; fill(); on(x); };
  t.onchange = () => { const x = clamp(+t.value || lo, lo, hi); t.value = x; r.value = dn(x); fill(); on(x); };
  fill();
  return h('label.sl', null, h('span', { title: n }, n), r, t);
}
const check = (n, v, on) => h('label.ck', null, h('input', { type: 'checkbox', checked: !!v, onchange: e => on(e.target.checked) }), n);
const seg = (names, v, on) => { const w = h('div.seg', null, names.map((n, i) => h('button' + (i === v ? '.on' : ''), { type: 'button', onclick: () => { [...w.children].forEach((c, j) => c.classList.toggle('on', j === i)); on(i); } }, n))); return w; };
const pick1 = (opts, v, on) => h('select', { onchange: e => on && on(e.target.value) }, opts.map(([k, n]) => h('option', { value: k, selected: k === v }, n)));
const note = t => h('p', { style: { margin: 0, color: 'var(--dim)' } }, t);
const PAPER = [['#ffffff', '白色'], ['#f6efe0', '米色'], ['#2b2d33', '深灰'], ['', '透明']];

/* 色調曲線編輯器：點曲線新增控制點，拖出框外刪除 */
function curveEd(v, src, on) { // src：統計色階分佈用的畫布
  const N = 256, P = 10, cv = h('canvas.cved', { width: N + P * 2, height: N + P * 2, 'aria-label': '色調曲線' }), c = cv.getContext('2d'), COL = ['#e8e8ea', '#ef6a5f', '#6cc26a', '#6fa0f0'];
  const H = [0, 1, 2, 3].map(() => new Float64Array(256));
  let ch = 0, drag = -1, gone = null;
  const draw = () => {
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.translate(P, P);
    c.fillStyle = '#1d1e21'; c.fillRect(0, 0, N, N);
    const top = Math.max(1, ...[...H[ch]].sort((a, b) => b - a).slice(4, 5)); // 略過最高的幾階，避免大片同色壓扁其他部分
    c.fillStyle = '#4a4d55'; H[ch].forEach((n, i) => { const y = Math.min(1, Math.sqrt(n / top)) * N; c.fillRect(i, N - y, 1, y); });
    c.strokeStyle = '#ffffff22'; c.lineWidth = 1; c.beginPath(); for (let i = 1; i < 4; i++) { c.moveTo(i * 64 + .5, 0); c.lineTo(i * 64 + .5, N); c.moveTo(0, i * 64 + .5); c.lineTo(N, i * 64 + .5); } c.moveTo(0, N); c.lineTo(N, 0); c.stroke();
    const L = curveLut(v[ch]); c.strokeStyle = COL[ch]; c.lineWidth = 2; c.beginPath(); L.forEach((y, x) => x ? c.lineTo(x, 255 - y) : c.moveTo(x, 255 - y)); c.stroke();
    for (let i = 0; i < v[ch].length; i += 2) { c.beginPath(); c.arc(v[ch][i], 255 - v[ch][i + 1], 5, 0, 7); c.fillStyle = i === drag ? '#5b8fe0' : '#fff'; c.fill(); c.strokeStyle = '#17181a'; c.lineWidth = 1.5; c.stroke(); }
  };
  const at = e => { const r = cv.getBoundingClientRect(), k = cv.width / r.width; return [(e.clientX - r.left) * k - P, 255 - ((e.clientY - r.top) * k - P)]; };
  cv.onpointerdown = e => {
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    const [x, y] = at(e), q = v[ch], R = e.pointerType === 'mouse' ? 12 : 22;
    let best = R; drag = -1; gone = null;
    for (let i = 0; i < q.length; i += 2) { const D = Math.hypot(q[i] - x, q[i + 1] - y); if (D < best) { best = D; drag = i; } }
    if (drag < 0) {
      const X = Math.round(clamp(x, 0, 255)); let i = 0;
      while (i < q.length && q[i] < X) i += 2;
      if (q.length >= 32 || q[i] === X) return;
      q.splice(i, 0, X, Math.round(clamp(y, 0, 255))); drag = i;
    }
    draw(); on();
  };
  cv.onpointermove = e => {
    if (drag < 0) return;
    const [x, y] = at(e), q = v[ch], out = x < -30 || y < -30 || x > 285 || y > 285;
    if (gone) { if (out) return; q.splice(drag, 0, ...gone); gone = null; }
    const end = drag === 0 || drag === q.length - 2;
    if (out && !end) { gone = q.splice(drag, 2); draw(); on(); return; }
    q[drag] = Math.round(clamp(x, drag ? q[drag - 2] + 1 : 0, drag < q.length - 2 ? q[drag + 2] - 1 : 255)); q[drag + 1] = Math.round(clamp(y, 0, 255));
    draw(); on();
  };
  cv.onpointerup = cv.onpointercancel = () => { drag = -1; gone = null; draw(); };
  draw();
  bands({ x: 0, y: 0, w: src.width, h: src.height }, b => { const d = src.ctx.getImageData(b.x, b.y, b.w, b.h).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { H[1][d[i]]++; H[2][d[i + 1]]++; H[3][d[i + 2]]++; H[0][Math.round(.299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2])]++; } }).then(draw);
  return [seg(['RGB', '紅', '綠', '藍'], 0, i => { ch = i; drag = -1; draw(); }), cv, note('點曲線新增控制點，拖到框外可刪除。'), h('button', { type: 'button', onclick: () => { v[ch] = [0, 0, 255, 255]; draw(); on(); } }, '重設這條曲線')];
}
const GMS = [['夕陽', ...GM0], ['懷舊', '#2a1a10', '#a9794b', '#fff3da'], ['夜晚', '#050a24', '#2f5aa8', '#d8f0ff'], ['櫻花', '#5a2a4a', '#f08fb0', '#fff4f7'], ['森林', '#10241c', '#5b9a5a', '#f4f7cf'], ['黑白', '#000000', '#808080', '#ffffff']];
function filterCtl(k, v, im, on) { // 各種色調的調整欄位；直接改寫 v
  if (k === 'curve') return curveEd(v, im, on);
  if (k === 'lw') {
    const save = () => { S.opt.lw = v.slice(); saveCfg(); on(); }, keep = check('太細的線保留中心線，不要消失', v[2], x => { v[2] = x ? 1 : 0; save(); });
    keep.hidden = !v[0];
    return [seg(['加粗', '變細'], v[0], i => { v[0] = i; keep.hidden = !i; save(); }), slider('變化量', .5, 10, v[1], x => { v[1] = x; save(); }, { step: .5 }), keep, note('調整目前圖層所有線條的粗細，數值是線的每一側增減幾像素。有選擇範圍時只改範圍內。適合線稿圖層。')];
  }
  const keep = () => { S.opt.fx = { ...S.opt.fx, [k]: v.slice(0, 3) }; saveCfg(); on(); }, sl = (i, n, o) => slider(n, FILTERS[k].p[i][1], FILTERS[k].p[i][2], v[i], x => { v[i] = x; keep(); }, o);
  if (k === 'mb') return [sl(0, '角度'), sl(1, '距離', { log: 1 }), seg(['兩側', '單側'], v[2], i => { v[2] = i; keep(); }), note('0 度是水平，90 度是往上。單側會讓痕跡只往角度的方向延伸。')];
  if (k === 'rb') return [seg(['放射', '旋轉'], v[0], i => { v[0] = i; keep(); }), sl(1, '強度'), note('在畫布上點一下或拖曳，決定中心點。')];
  if (k === 'mo') return [sl(0, '方塊大小', { log: 1 })];
  if (k !== 'gm') return FILTERS[k].p.map((p, i) => slider(p[0], p[1], p[2], v[i], x => { v[i] = x; on(); }));
  const bar = h('div.gmb'), cs = ['暗部', '中間', '亮部'].map((n, i) => h('input', { type: 'color', value: v[i], 'aria-label': n, title: n, oninput: e => { v[i] = e.target.value; draw(); on(); } }));
  const draw = () => { bar.style.background = 'linear-gradient(90deg,' + v.join() + ')'; cs.forEach((c, i) => { c.value = v[i]; }); };
  draw();
  return [bar, h('div.gmc', null, cs), h('div.gmp', null, GMS.map(([n, ...c]) => h('button', { type: 'button', style: { background: 'linear-gradient(90deg,' + c.join() + ')' }, title: n, 'aria-label': n, onclick: () => { c.forEach((x, i) => { v[i] = x; }); draw(); on(); } }))), note('依明暗換成漸層的顏色：左邊是暗部，右邊是亮部。')];
}
function fxInit(k) { // 沿用上次的數值；放射狀模糊的中心預設為選擇範圍或畫布的中央
  const v = filterVals(k, S.opt.fx && S.opt.fx[k]);
  if (k === 'mo') v[0] = Math.round(v[0]);
  if (k === 'rb') { let b = [0, 0, doc.w, doc.h]; if (S.sel) { const p = S.sel.flatMap(polyOf), x = p.map(q => q[0]), y = p.map(q => q[1]), f = (a, g) => a.reduce((m, c) => g(m, c)); b = [f(x, Math.min), f(y, Math.min), f(x, Math.max), f(y, Math.max)]; } v[2] = Math.round((b[0] + b[2]) / 2); v[3] = Math.round((b[1] + b[3]) / 2); }
  return v;
}
const adjInit = k => ['mb', 'rb', 'mo'].includes(k) ? fxInit(k) : k === 'curve' ? [0, 1, 2, 3].map(() => [0, 0, 255, 255]) : k === 'gm' ? GM0.slice() : k === 'lw' ? filterVals('lw', S.opt.lw) : FILTERS[k].p.map(p => p[3]);
function adjPick() {
  const close = dlg('新增色調補償圖層', [note('會影響下方所有圖層，原圖不變，之後隨時可以再調整。有選擇範圍時，只套用在範圍內。'), h('div.adjs', null, ADJ.map(k => h('button', { type: 'button', onclick: () => { close(); adjDlg(k); } }, FILTERS[k].n)))], [['取消']], { nofocus: true });
}
function adjDlg(k, l0) { // l0：修改已有的色調補償圖層
  if (doc.loading || T || (l0 && lockedIn([l0]))) return;
  const D = doc, F = l0 ? l0.m.aj : null, kind = l0 ? F.k : k, v = l0 ? JSON.parse(JSON.stringify(F.v)) : adjInit(kind), m0 = l0 && l0.m, sel = S.sel;
  const img = doc.comp, id = l0 ? l0.id : 'L' + rid(9), M = 'M' + rid(9);
  let ok = false, q = 0, shut = false;
  if (!l0) { // 預覽只在自己的畫面上，按確定才送出
    const l = doc.layer(id), x = doc.layer(M);
    l.m = spotMeta({ n: FILTERS[kind].n, aj: { k: kind, v } }); x.m = cleanMeta({ n: '蒙版', mo: id });
    if (sel) { doc.apply(x, { i: 'x', k: 'f', c: '#000000', ...hideBy(sel) }); x.rev++; }
  }
  const run = () => { if (doc !== D) return; const l = doc.layer(id); l.m = { ...l.m, aj: { k: kind, v: JSON.parse(JSON.stringify(v)) } }; doc.touchSoon(); }, later = () => { cancelAnimationFrame(q); q = requestAnimationFrame(run); };
  D.warm().then(() => { if (!shut) run(); });
  dlg(FILTERS[kind].n, [...filterCtl(kind, v, img, later), kind === 'gray' || kind === 'inv' ? note('這種色調沒有可以調整的數值，可以用圖層的不透明度改變強度。') : null], [['取消'], ['確定', () => { ok = true; }, 1]], { side: true, nofocus: true, close: () => {
    cancelAnimationFrame(q); shut = true;
    if (doc !== D) return;
    if (l0) { const now = doc.layer(id).m; doc.layer(id).m = { ...now, aj: m0.aj }; if (ok && JSON.stringify(m0.aj.v) !== JSON.stringify(v)) { const st = []; editMeta(id, { aj: { k: kind, v } }, st); pushUndo(st); } doc.touchSoon(); layersUI(); return; }
    doc.layers.delete(id); doc.layers.delete(M); doc.touchSoon();
    if (!ok) return;
    const st = [], L = makeLayer({ n: FILTERS[kind].n, aj: { k: kind, v } }, st), m = cleanMeta({ n: '蒙版', mo: L });
    putMeta(M, m); st.push({ l: M, a: { ...m, del: 1 }, b: m });
    if (sel) { putOp(M, 'f', { c: '#000000', ...hideBy(sel) }, st); st.push({ sa: S.sel, sb: null }); S.sel = null; ovDirty = true; }
    pushUndo(st); layersUI(); propsUI();
  } });
}
function filterDlg(k) { // 計算都在背景：拖曳時看縮小版，停下來 200 毫秒後算原尺寸，套用時直接沿用
  if (doc.busy) return afterFx(() => filterDlg(k));
  const l = can();
  if (!l || T) return;
  const F = FILTERS[k], CU = k === 'curve', v = adjInit(k), D = doc, W = D.w, H = D.h, op = mkOp('fl', { n: k, fv: v });
  if (!F.p.length && !CU && k !== 'gm') { commit(op); return; }
  const s = op.s, sf = op.sf || 0, seed = hash(op.i), local = ['lw', 'noise', 'sharp'].includes(k), blurry = ['blur', 'mb', 'rb'].includes(k);
  let ok = false, off = false, A = null, B = null, base = null, want = 0, shown = 0, run = false, full = null, tid = 0, mask = null, was = null;
  const key = () => JSON.stringify(v), copy = () => JSON.parse(key());
  const open = () => { // 讀出圖層內容交給背景；圖層被別人改過就重讀
    if (base && base.rev === l.rev) return base.ready;
    if (A) A.kill();
    drop();
    const a = A = new FxLine(), rev = l.rev, r = l.box.empty ? null : l.box.int(W, H);
    base = { rev };
    return base.ready = (async () => {
      await D.warm();
      if (sf && !mask) mask = await softMaskBg(s, sf, W, H, a);
      if (!await sendBase([a], l.cv, r, () => (!off || (full && full.kept)) && A === a && l.rev === rev)) throw new Error('已取消');
      return a;
    })();
  };
  const drop = () => { clearTimeout(tid); if (full && full.line && !full.kept) full.line.kill(); full = null; B = null; };
  const show = (q, cv) => {
    if (off || doc !== D) return;
    const o = q && { x: q.x, y: q.y, w: q.k ? W : q.w, h: q.k ? H : q.h, k: q.k, cv }, all = new Rect();
    D.over = { l: l.id, draw: (x, r) => { blit(x, l.cv, r); const p = o && meet(r, o); if (p) putOut(x, o, p, s, mask, D.T); } };
    for (const p of [was, o]) if (p) { all.a = Math.min(all.a, p.x); all.b = Math.min(all.b, p.y); all.c = Math.max(all.c, p.x + p.w); all.d = Math.max(all.d, p.y + p.h); }
    was = o; D.touchSoon(all);
  };
  const ask = async (line, t, sel) => { const q = await line.ask({ t, W, H, k, v: copy(), seed, sel }); return q; };
  const quick = async () => { // 一次只算一個，算完如果數值又變了，就直接算最新的
    if (run) return;
    run = true;
    try {
      while (!off && shown !== want) {
        const n = want, a = await open(), e = eyeRect(), see = meet(e, { x: 0, y: 0, w: W, h: H }) || { x: 0, y: 0, w: W, h: H };
        const near = local || (!blurry && see.w * see.h <= FXMAX); // 看得到的範圍不大，或縮小會失真的濾鏡：只算看得到的地方，用原尺寸
        let sel = near ? see : null;
        if (sel && s) { const q = selRect(s, sf, W, H); sel = q && meet(sel, q); }
        const q = near && !sel ? null : await ask(a, near ? 'full' : 'small', sel);
        if (off) return;
        if (full && full.done && full.n >= n) { shown = n; continue; } // 原尺寸的結果已經在畫面上
        const cv = q && await (q.k ? putBands : putTiles)(q.d, q, () => !off);
        if (off) return;
        shown = n; show(q, cv);
      }
    } catch (e) { if (!off) console.warn('濾鏡預覽', e); } finally { run = false; }
  };
  const exact = () => { // 原尺寸；另外開一條，數值一變就能立刻中止
    if (full && full.key === key() && full.rev === l.rev) return full;
    drop();
    const f = full = { key: key(), rev: l.rev, n: want, v: copy() };
    f.res = (async () => {
      const a = await open();
      if (f !== full && !f.kept) throw new Error('已取消');
      const b = f.line = new FxLine(), c = new MessageChannel();
      a.post({ t: 'give', to: c.port1 }, [c.port1]);
      await b.ask({ t: 'port', port: c.port2 }, [c.port2]);
      const q = await b.ask({ t: 'full', W, H, k, v: f.v, seed, sel: s && selRect(s, sf, W, H) }), cv = q && await putTiles(q.d, q, () => f.kept || f === full);
      b.kill();
      if (q && !cv) throw new Error('已取消');
      f.done = true;
      const o = q && { x: q.x, y: q.y, w: q.w, h: q.h, cv };
      if (f === full && !off) show(o, cv);
      return o;
    })();
    f.res.catch(() => {});
    return f;
  };
  const later = () => { want++; drop(); quick(); tid = setTimeout(exact, 200); };
  later();
  if (k === 'rb') { const pin = d => { v[2] = Math.round(clamp(d[0], -2e4, 2e4)); v[3] = Math.round(clamp(d[1], -2e4, 2e4)); fxPin = [v[2], v[3]]; ovDirty = true; }; pin([v[2], v[3]]); fxMove = d => { pin(d); later(); }; }
  dlg(F.n, filterCtl(k, v, l.cv, later), [['取消'], ['套用', () => { ok = true; }, 1]],
    { side: true, nofocus: true, close: () => {
      clearTimeout(tid); fxMove = fxPin = null; ovDirty = true;
      ok = ok && doc === D && !(CU && v.every(c => c.join() === '0,0,255,255'));
      const f = ok && exact(), see = D.over;
      if (f) { f.kept = true; f.res.catch(() => {}).then(() => { if (A) A.kill(); if (f.line) f.line.kill(); }); } else { off = true; drop(); if (A) A.kill(); }
      off = true;
      if (D.over && D.over.l === l.id) D.over = null;
      if (!f) { D.touchSoon(); return; }
      op._pre = { rev: f.rev, res: f.res }; op._show = see; // 算好之前先留著預覽
      op.t = tick(); commit(op);
    } });
}
function featherDlg() { // 選擇範圍的邊緣漸漸變淡
  if (!S.sel) { toast('請先建立選擇範圍。'); return; }
  if (doc.loading || T) return;
  const D = doc, s0 = S.sel;
  let f = s0.f || 20, ok = false, q = 0;
  const run = () => { // 用顏色深淺表示會選到多少
    if (doc !== D) return;
    const c = mk(doc.w, doc.h), x = c.ctx;
    if (f) { const m = softMask(s0, f, doc.w, doc.h); x.drawImage(m.cv, m.x, m.y); } else x.fill(selPath(s0), 'evenodd');
    x.globalCompositeOperation = 'source-in'; x.fillStyle = '#3d7ff0'; x.fillRect(0, 0, doc.w, doc.h);
    selInk = c; ovDirty = true;
  };
  run();
  dlg('邊界暈開', [slider('暈開範圍', 0, 200, f, v => { f = Math.round(v); cancelAnimationFrame(q); q = requestAnimationFrame(run); }), note('之後的填色、畫筆、清除、濾鏡和變形，都會在邊緣漸漸變淡。設為 0 就恢復清楚的邊緣。')],
    [['取消'], ['確定', () => { ok = true; }, 1]], { side: true, nofocus: true, close: () => {
      cancelAnimationFrame(q); selInk = null; ovDirty = true;
      if (!ok || doc !== D || S.sel !== s0 || f === (s0.f || 0)) return;
      const n = s0.slice(); if (f) n.f = f;
      setSel(n); syncCmd();
    } });
}
function borderDlg() {
  if (!S.sel) { toast('請先建立選擇範圍。'); return; }
  if (!can() || T) return;
  const O = S.opt;
  let op = null, ok = false, q = 0;
  const run = () => { op = borderOp(O.bdw, O.bdp); if (op) preview([op]); else noPreview(); }, later = () => { saveCfg(); cancelAnimationFrame(q); q = requestAnimationFrame(run); };
  run();
  dlg('選擇範圍加框', [slider('線條寬度', 1, 100, O.bdw, v => { O.bdw = Math.round(v); later(); }, { log: 1 }), seg(['外側', '置中', '內側'], O.bdp, v => { O.bdp = v; later(); }), note('使用目前的描繪色。')],
    [['取消'], ['確定', () => { ok = true; }, 1]], { side: true, nofocus: true, close: () => { cancelAnimationFrame(q); noPreview(); if (!ok) return; op = borderOp(O.bdw, O.bdp); if (op) { commit(op); histColor(color()); } else toast('沒有可以加框的地方。'); } });
}
function textDlg(d, h0) { // h0：重新編輯已放好的文字
  const O = S.opt, D = doc, old = h0 && h0.op, bal = !old && balloonAt(d), ve = old ? old.ve : cur().ve, ta = h('textarea', { rows: 3, placeholder: '輸入文字' });
  if (bal) { const b = polyOf(bal.m.bl[0]), x = b.map(p => p[0]), y = b.map(p => p[1]); d = [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2]; } // 點在對話框裡：放在正中央
  const f = old ? { x: old.x, z: old.z, ff: old.ff, bo: !!old.bo, an: old.an || 0, lh: old.lh || 1.3, ol: old.ol ? old.ol[0] : 0, oc: old.ol ? old.ol[1] : O.oc, px: old.px, py: old.py } : { x: '', z: O.fz, ff: O.ff, bo: O.bo, an: bal ? 1 : O.ta, lh: O.lh, ol: O.ol, oc: O.oc, px: Math.round(d[0]), py: Math.round(d[1]) };
  let ok = false, now = false, t = layerOf(S.lay);
  while (t && t.m.fo) t = kidsOf(t.id).filter(l => l.m.v && !l.m.aj).pop();
  if (t && t.m.aj) t = doc.order().reverse().find(l => !l.m.fo && !l.m.aj && l.m.v);
  const tr = old && textTrial(h0.l, old), form = o => {
    const q = { ...o, x: ta.value, px: f.px, py: f.py, z: f.z, ff: f.ff };
    for (const k of ['bo', 've', 'an', 'lh', 'ol']) delete q[k];
    return Object.assign(q, f.bo ? { bo: 1 } : {}, ve ? { ve: 1, vf: 1 } : {}, f.an ? { an: f.an } : {}, f.lh !== 1.3 ? { lh: f.lh } : {}, f.ol ? { ol: [f.ol, f.oc] } : {});
  };
  const make = () => old ? form(now ? { ...old, c: old.c === '' ? '' : color() || S.col[0] } : old) : mkOp('t', form({ c: color() || S.col[0] }));
  const upd = () => { if (doc !== D) return; if (tr) tr.show(make()); else if (S.mk && editMask()) preview([make()]); else if (t) preview([{ ...make(), l: t.id, c: color() || S.col[0] }]); };
  const set = (k, o) => v => { f[k] = v; if (!old && !(k === 'an' && bal)) { O[o] = v; saveCfg(); } upd(); };
  ta.value = f.x; ta.oninput = upd;
  textMove = p => { if (old) { const a = matPt(h0.M, f.px, f.py), q = matPt(matInv(h0.M), p[0], p[1]); if (a) { f.px = Math.round(q[0] * 10) / 10; f.py = Math.round(q[1] * 10) / 10; } } else { f.px = Math.round(p[0]); f.py = Math.round(p[1]); } upd(); };
  dlg(old ? '編輯文字' : ve ? '直書文字' : '橫書文字', [ta,
    h('label', null, '字型', pick1([['sans', '黑體'], ['serif', '明體'], ['hand', '楷書'], ['round', '圓體']], f.ff, set('ff', 'ff'))),
    slider('大小', 8, 400, f.z, set('z', 'fz'), { log: 1 }), slider('行距 %', 80, 300, f.lh * 100, v => set('lh', 'lh')(v / 100)),
    seg(ve ? ['靠上', '置中', '靠下'] : ['靠左', '置中', '靠右'], f.an, set('an', 'ta')),
    slider('邊緣', 0, 40, f.ol, set('ol', 'ol')), h('label', null, '邊緣顏色', pick1([['#ffffff', '白色'], ['#000000', '黑色'], ...(['#ffffff', '#000000'].includes(f.oc) ? [] : [[f.oc, '原本的顏色']]), ['sub', '目前的輔助顏色']], f.oc, v => set('oc', 'oc')(v === 'sub' ? S.col[1] : v))),
    check('粗體', f.bo, set('bo', 'bo')), old ? check('換成目前的主要顏色', false, v => { now = v; upd(); }) : null,
    note(old ? '點一下畫布可以換位置。把文字清空再更新，就會刪除這段文字。' : '點一下畫布可以換位置。')],
    [['取消'], [old ? '更新' : '放上文字', () => { if (!old && !ta.value.trim()) return false; ok = true; }, 1]], { side: true, close: () => {
      textMove = null;
      if (doc !== D) return;
      if (tr) tr.off(); else noPreview();
      if (!ok) return;
      if (old) { textSwap(h0, make()); return; }
      const st = [];
      if (!(S.mk && editMask())) makeLayer({ n: textName(ta.value) }, st);
      commit(make(), st); pushUndo(st); propsUI();
    } });
  const at = old ? matPt(h0.M, f.px, f.py) : d;
  if (toScreen(at[0], at[1])[0] > view.clientWidth / 2) ta.closest('.dlg').classList.add('lf'); // 視窗放在文字的另一側，不要擋住
  if (old) ta.select();
}
async function roomsDlg() {
  const list = await Store.rooms().catch(() => []), name = h('input', { type: 'text', placeholder: '例如：週五茶繪', maxLength: 40 }), join = h('input', { type: 'text', placeholder: '貼上邀請連結或房間代碼' });
  const sizes = [['2400 × 1700（預設）', 2400, 1700], ['1600 × 1200（橫幅插畫，較輕）', 1600, 1200], ['1920 × 1080（桌布）', 1920, 1080], ['1200 × 1600（直幅插畫）', 1200, 1600], ['1080 × 1920（手機）', 1080, 1920], ['1500 × 1500（方形）', 1500, 1500], ['1000 × 750（輕量，適合舊平板）', 1000, 750], ['1754 × 2480（A4・210 dpi）', 1754, 2480], ['2150 × 3035（B5・300 dpi）', 2150, 3035], ['2480 × 3508（A4・300 dpi）', 2480, 3508], ['2894 × 4093（A4・350 dpi）', 2894, 4093], ['自訂尺寸…', 0, 0]];
  const dim = (n, v) => h('input', { type: 'number', min: 64, max: 8000, value: v, 'aria-label': n, oninput: () => hint() }), cw = dim('寬', 2000), ch = dim('高', 2000), own = h('div.own', { hidden: true }, cw, '×', ch, 'px'), big = note(''), pair = () => { const s = sizes[+sz.value]; return s[1] ? [s[1], s[2]] : [Math.round(+cw.value), Math.round(+ch.value)]; };
  const hint = () => { const [a, b] = pair(), n = a * b; own.hidden = !!sizes[+sz.value][1]; big.hidden = true; if (!okCode('abcdefghij-' + a + 'x' + b)) { big.hidden = false; big.textContent = '每邊至少 64，寬乘高最多 ' + MAXPX / 1e4 + ' 萬像素。'; } else if (n > 5e6) { big.hidden = false; big.textContent = '大畫布比較吃記憶體：每個圖層約 ' + Math.round(n * 4 / 1e6) + ' MB。平板建議選 A4・210 dpi 以下，一起畫的朋友也要用最新版。'; } };
  const sz = pick1(sizes.map((s, i) => [String(i), s[0]]), '0'), bg = pick1(PAPER, '#ffffff');
  const go = (id, init) => { close(); openRoom(id, init); };
  const rm = r => h('button.rm', { type: 'button', title: '從這台裝置刪除', onclick: e => { const b = e.currentTarget; if (b.dataset.y) Store.delRoom(r.id).then(() => b.parentNode.remove()); else { b.dataset.y = 1; b.textContent = '確定刪除？'; } } }, '×');
  const close = dlg('茶繪畫布', [
    list.length ? note('這台裝置上的畫布') : null,
    list.length ? h('div.rooms', null, list.map(r => h('div', null, h('button', { type: 'button', onclick: () => go(r.id) }, h('img', { src: r.th || '', alt: '' }), r.n || '未命名'), r.id === code ? null : rm(r)))) : null,
    h('label', null, '加入朋友的茶繪', join),
    h('button', { type: 'button', onclick: () => { const c = join.value.trim().split('#').pop().trim(); if (okCode(c)) go(c); else toast('代碼不正確。格式像 abcd1234ef-1600x1200。'); } }, '加入'),
    h('label', null, '建立新畫布', name), h('label', null, '尺寸', sz), own, big, h('label', null, '紙張顏色', bg)
  ], [['關閉'], ['建立', () => { const s = pair(); if (!okCode(newCode(...s))) { hint(); toast('畫布尺寸不正確。'); return false; } setTimeout(() => openRoom(newCode(...s), { n: name.value.trim() || '未命名茶繪', bg: bg.value })); }, 1]], { nofocus: true });
  sz.addEventListener('change', hint); hint();
}
/* 變更畫布尺寸（裁切或加大）與影像解析度（整張縮放）。box：依選擇範圍裁切 [寬, 高, 位移] */
function sizeDlg(box, scale) {
  if (doc.busy) return afterFx(() => sizeDlg(box, scale));
  const W0 = doc.w, H0 = doc.h, num = (n, v, f) => h('input', { type: 'number', min: 1, max: 8000, value: v, 'aria-label': n, oninput: f });
  let ax = 1, ay = 1; // 九宮格：原本的圖要靠在哪裡
  const cw = num('寬', box ? box[0] : W0, () => show(0)), ch = num('高', box ? box[1] : H0, () => show(1)), pc = num('縮放比例', 100, () => show(2)), pv = h('canvas', { width: 440, height: 300 }), msg = note(''), go = () => [Math.round(+cw.value), Math.round(+ch.value)];
  const off = () => { const [w, hh] = go(); return box ? [box[2], box[3]] : [Math.round((w - W0) * ax / 2), Math.round((hh - H0) * ay / 2)]; };
  const ok = () => okCode('abcdefghij-' + go().join('x'));
  const show = k => {
    if (scale) { if (k === 0) ch.value = Math.round(cw.value * H0 / W0); else if (k === 1) cw.value = Math.round(ch.value * W0 / H0); else if (k === 2) { cw.value = Math.round(W0 * pc.value / 100); ch.value = Math.round(H0 * pc.value / 100); } if (k < 2) pc.value = Math.round(cw.value / W0 * 1000) / 10; }
    const [w, hh] = go(), good = ok(), x = pv.getContext('2d'), [ox, oy] = scale ? [0, 0] : off(), iw = scale ? w : W0, ih = scale ? hh : H0;
    msg.textContent = good ? (w * hh > 5e6 ? '大畫布比較吃記憶體：每個圖層約 ' + Math.round(w * hh * 4 / 1e6) + ' MB。' : '') + '會建立一張新的畫布，圖層都保留，原本的畫布不變。文字會變成一般圖案；一起畫的朋友需要重新邀請。' : '每邊至少 64，寬乘高最多 ' + MAXPX / 1e4 + ' 萬像素。';
    x.clearRect(0, 0, 440, 300);
    if (!(w > 0 && hh > 0)) return;
    const L = Math.min(0, ox), U = Math.min(0, oy), z = Math.min(420 / (Math.max(w, ox + iw) - L), 280 / (Math.max(hh, oy + ih) - U)), mx = (440 - (Math.max(w, ox + iw) - L) * z) / 2 - L * z, my = (300 - (Math.max(hh, oy + ih) - U) * z) / 2 - U * z;
    x.fillStyle = doc.bg || '#ffffff'; x.fillRect(mx, my, w * z, hh * z);
    x.imageSmoothingQuality = 'high'; x.drawImage(doc.comp, mx + ox * z, my + oy * z, iw * z, ih * z);
    x.fillStyle = '#17181ab0'; x.beginPath(); x.rect(0, 0, 440, 300); x.rect(mx, my, w * z, hh * z); x.fill('evenodd'); // 會被裁掉的部分變暗
    x.strokeStyle = '#5b8fe0'; x.lineWidth = 2; x.strokeRect(mx, my, w * z, hh * z);
  };
  const grid = h('div.anc', { role: 'group', 'aria-label': '原本的圖放在' }, [0, 1, 2].flatMap(j => [0, 1, 2].map(i => h('button' + (i === 1 && j === 1 ? '.on' : ''), { type: 'button', 'aria-label': ['上', '中', '下'][j] + ['左', '中', '右'][i], onclick: e => { ax = i; ay = j; [...grid.children].forEach(b => b.classList.toggle('on', b === e.currentTarget)); show(); } }))));
  const swap = h('button', { type: 'button', onclick: () => { const v = cw.value; cw.value = ch.value; ch.value = v; show(); } }, '寬高互換');
  dlg(scale ? '變更影像解析度' : box ? '依選擇範圍裁切' : '變更畫布尺寸', [h('div.own', null, cw, '×', ch, 'px', scale ? [pc, '%'] : box ? null : swap), box || scale ? null : h('div.ancr', null, h('span', null, '原本的圖放在'), grid), pv, msg], [['取消'], ['建立新畫布', () => {
    const [w, hh] = go();
    if (!ok()) { toast('畫布尺寸不正確。'); return false; }
    if (w === W0 && hh === H0 && !box) { toast('尺寸沒有改變。'); return false; }
    const [ox, oy] = scale ? [0, 0] : off();
    setTimeout(() => resizeCopy(w, hh, ox, oy, scale ? [w / W0, hh / H0] : [1, 1]));
  }, 1]], { nofocus: true });
  if (box) cw.disabled = ch.disabled = true;
  doc.render(); // 預覽要用最新的畫面
  show();
}
function inviteDlg() {
  const u = h('input', { type: 'text', value: link(), readOnly: true, onclick: e => e.target.select() });
  const manual = () => { u.select(); toast('請手動複製連結。'); };
  dlg('邀請茶繪', [note('把連結傳給朋友，打開就能一起畫，不需要帳號。'), u,
    note('拿到連結的人都能看、畫、改圖層。筆劃由參加者的裝置直接互傳，彼此可能看得到 IP 位址，請只分享給信任的人。'),
    note('作品存在每位參加者的裝置上。新朋友加入時，至少要有一位已有畫布的人在線上。')],
  [['關閉'], ['複製連結', () => { if (navigator.clipboard) navigator.clipboard.writeText(link()).then(() => toast('已複製連結。'), manual); else manual(); return false; }, 1]], { nofocus: true });
}
function meDlg() {
  const n = h('input', { type: 'text', value: S.me.n, maxLength: 24, placeholder: '你的暱稱' });
  let c = S.me.c;
  const mark = () => [...row.children].forEach((b, i) => { b.style.outline = MYCOL[i] === c ? '3px solid #fff' : ''; });
  const row = h('div.seg', null, MYCOL.map(k => h('button', { type: 'button', style: { background: k, height: '34px' }, 'aria-label': k, onclick: () => { c = k; mark(); } })));
  mark();
  dlg('暱稱與游標顏色', [h('label', null, '暱稱', n), row], [['取消'], ['儲存', () => { S.me = { n: n.value.trim().slice(0, 24), c }; ls.set('me', S.me); presAt = 0; sendPres(); facesUI(); }, 1]]);
}
function nameDlg() {
  const n = h('input', { type: 'text', value: room.n, maxLength: 40 }), b = pick1(PAPER, room.bg);
  dlg('畫布內容', [h('label', null, '名稱', n), h('label', null, '紙張顏色', b), note(`尺寸 ${doc.w} × ${doc.h} px，共 ${doc.known.size} 個操作`)], [['取消'], ['儲存', () => setRoom({ n: n.value.trim() || '未命名茶繪', bg: b.value }), 1]]);
}
function renameDlg(id) {
  const l = doc.layer(id), n = h('input', { type: 'text', value: l.m.n, maxLength: 60 });
  dlg('變更圖層名稱', [n], [['取消'], ['儲存', () => editMeta(id, { n: n.value.trim() || l.m.n }), 1]]);
  n.select();
}
function keysDlg() {
  const k = [['P N B A E', '沾水筆、鉛筆、毛筆、噴槍、橡皮擦'], ['J G U F T', '色彩混合、填充、漸層、圖形、文字'], ['M W K L', '選取、自動選取、移動圖層、尺規'], ['O', '物件：選取畫好的線條再修改'], ['按住上面的鍵', '暫時換成那個工具，放開就換回'], ['筆尾橡皮擦', '翻過觸控筆就能擦除（需要筆本身支援）'], ['[ ]', '筆刷變小、變大'], ['Ctrl + Alt + 拖曳', '往右變大、往左變小，直接看著圓圈調整筆刷大小'], ['Shift + G / H', '吸附格線 / 顯示格線'], ['X / C', '切換主副色 / 切換透明色'], ['Alt 或右鍵', '暫時使用吸管'], ['Shift + 點擊', '從上一筆的終點拉直線'], ['空白鍵 + 拖曳', '移動畫布（加 Shift 為旋轉）'], ['滾輪', '縮放（Shift 旋轉、Alt 調整筆刷大小）'], ['Ctrl+Z / Ctrl+Y', '復原、重做（只影響你自己的操作）'], ['Ctrl+T', '放大・縮小・旋轉'], ['Ctrl+A / D / Shift+I', '全選、取消選取、反轉選取'], ['Ctrl+E', '與下方圖層合併'], ['Tab', '隱藏或顯示面板'], ['Ctrl + 拖曳變形的控制點', '改成自由變形，可個別移動四個角'], ['網格變形中拖曳', '拖格點改變形狀，拖空白處移動整體；Ctrl + Z 退回一步'], ['Shift + L', '暫停或啟用尺規'], ['Ctrl + Shift + 點畫面', '選取點到的圖層'], ['Ctrl / Shift + 點圖層', '選取多個圖層（平板可點圖層前的方格）'], ['雙指', '縮放、旋轉、移動畫布'], ['雙指 / 三指輕點', '復原 / 重做'], ['觸控筆', '用過一次後，單指只會移動畫布，避免手掌誤觸']];
  dlg('快速鍵與手勢', h('div.keys', null, k.flatMap(([a, b]) => [h('b', null, a), h('span', null, b)])), [['關閉', () => {}, 1]]);
}
function curveDlg() { dlg('筆壓設定', [note('數值越小，輕輕畫就會變粗；越大則需要更用力。'), slider('筆壓曲線', .3, 3, S.opt.curve, v => { S.opt.curve = v; saveCfg(); }, { step: .05 })], [['完成', () => {}, 1]], { nofocus: true }); }
/* 依畫的順序重建畫布。已經合併掉的圖層，在合併之前仍然看得到 */
function replayer(draft) {
  const src = doc, set = new Set();
  const take = l => l.ops.forEach(o => { if (!o.u && !set.has(o)) { set.add(o); if (o.fr) take(src.layer(o.fr)); if (o.ma) take(src.layer(o.ma)); } }); // 合併來源與蒙版也要重播
  src.order().forEach(l => { take(l); if (l.mask) take(l.mask); });
  const ops = [...set].sort((a, b) => opLess(a, b) ? -1 : 1), d = new Doc(src.w, src.h, src.bg), last = new Map();
  for (const l of src.layers.values()) if (l.m) d.layer(l.id).m = { ...l.m, ...(l.m.dr && !draft ? { v: 0 } : {}) };
  d.key = d.keep = () => {}; // 重播不需要快照
  ops.forEach((o, i) => { for (const k of [o.k === 'mg' && o.fr, o.k === 'am' && o.ma]) if (k && src.layer(k).m && src.layer(k).m.del) last.set(k, i); });
  for (const k of last.keys()) delete d.layer(k).m.del;
  let n = 0;
  return {
    d, ops, get n() { return n; },
    next() { const o = ops[n]; d.insert({ ...o }); for (const k of [o.fr, o.ma]) if (k && last.get(k) === n) { d.layer(k).m.del = 1; d.touch(); } n++; }
  };
}
function replayDlg() {
  if (doc.busy) return afterFx(() => replayDlg());
  const P = replayer(true), d = P.d, ops = P.ops;
  if (!ops.length) { toast('還沒有可以重播的筆劃。'); return; }
  const bar = h('input', { type: 'range', min: 0, max: ops.length, value: 0, disabled: true, 'aria-label': '進度' }), per = Math.max(1, ops.length / 1200);
  let acc = 0, stop = false;
  Object.assign(d.comp.style, { width: '100%', maxHeight: '60vh', objectFit: 'contain', background: '#55575c' });
  dlg('縮時重播', [d.comp, bar], [['匯出影片…', videoDlg], ['關閉', () => {}, 1]], { close: () => { stop = true; } });
  (function step() {
    if (stop) return;
    const t0 = performance.now();
    acc = Math.min(acc + per, per * 3);
    while (acc >= 1 && P.n < ops.length && performance.now() - t0 < 30) { P.next(); acc--; }
    d.render(); bar.value = P.n; bar.style.setProperty('--f', P.n / ops.length * 100 + '%');
    if (P.n < ops.length) setTimeout(step, ops.length < 200 ? 70 : 16);
  })();
}

/* ---------- 縮時影片 ---------- */
const FPS = 30;
function mp4(W, H, conf, list) { // 只有一條 H.264 影像軌的 MP4；索引放在前面，可以邊下載邊播
  const u = (v, n = 4) => Array.from({ length: n }, (_, i) => Math.floor(v / 2 ** (8 * (n - 1 - i))) % 256), z = n => Array(n).fill(0), str = t => [...t].map(c => c.charCodeAt(0));
  const box = (t, ...kids) => { const b = kids.flat(); return [...u(b.length + 8), ...str(t), ...b]; }, N = list.length, mat = [...u(65536), ...z(12), ...u(65536), ...z(12), ...u(0x40000000)], C = conf.colorSpace || {};
  const pri = { bt709: 1, bt470bg: 5, smpte170m: 6 }[C.primaries] || 1, tra = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }[C.transfer] || 1, mx = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6 }[C.matrix] ?? 1;
  const keys = list.flatMap((c, i) => c.key ? [i + 1] : []), size = list.reduce((n, c) => n + c.d.length, 0), d = conf.description, avcc = [...new Uint8Array(d.buffer || d, d.byteOffset || 0, d.byteLength)];
  const moov = at => box('moov',
    box('mvhd', z(12), u(FPS), u(N), u(65536), u(256, 2), z(10), mat, z(24), u(2)),
    box('trak', box('tkhd', u(3), z(8), u(1), z(4), u(N), z(16), mat, u(W * 65536), u(H * 65536)),
      box('mdia', box('mdhd', z(12), u(FPS), u(N), u(0x55c4, 2), z(2)), box('hdlr', z(8), str('vide'), z(12), str('video'), z(1)),
        box('minf', box('vmhd', u(1), z(8)), box('dinf', box('dref', z(4), u(1), box('url ', u(1)))),
          box('stbl', box('stsd', z(4), u(1), box('avc1', z(6), u(1, 2), z(16), u(W, 2), u(H, 2), u(0x480000), u(0x480000), z(4), u(1, 2), z(32), u(24, 2), u(65535, 2), box('avcC', avcc), box('colr', str('nclx'), u(pri, 2), u(tra, 2), u(mx, 2), [C.fullRange ? 128 : 0]))),
            box('stts', z(4), u(1), u(N), u(1)), box('stss', z(4), u(keys.length), keys.flatMap(k => u(k))), box('stsc', z(4), u(1), u(1), u(N), u(1)),
            box('stsz', z(8), u(N), list.flatMap(c => u(c.d.length))), box('stco', z(4), u(1), u(at)))))));
  const head = box('ftyp', str('isom'), u(512), str('isomiso2avc1mp41')), m = moov(head.length + moov(0).length + 8);
  return new Blob([new Uint8Array([...head, ...m, ...u(size + 8), ...str('mdat')]), ...list.map(c => c.d)], { type: 'video/mp4' });
}
async function h264(W, H) { // 找出這台裝置可用的編碼設定
  if (typeof VideoEncoder === 'undefined') return null;
  const big = Math.ceil(W / 16) * Math.ceil(H / 16) > 8192;
  for (const p of ['6400', '4d00', '42e0']) for (const hw of ['no-preference', 'prefer-software']) {
    const c = { codec: 'avc1.' + p + (big ? '32' : '28'), width: W, height: H, framerate: FPS, bitrate: Math.round(W * H * FPS * .13), hardwareAcceleration: hw, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch { /* 換下一個設定 */ }
  }
  return null;
}
async function makeVideo(o, tell, job) { // o：秒數、長邊、比例
  const P = replayer(false), d = P.d, n = P.ops.length, N = o.sec * FPS, D = N - 2 * FPS, ev = v => Math.max(2, Math.round(v / 2) * 2); // 最後兩秒停在完成圖
  const ar = o.ar || d.w / d.h, W = ev(ar >= 1 ? o.px : o.px * ar), H = ev(ar >= 1 ? o.px / ar : o.px), c = h('canvas', { width: W, height: H }), x = c.getContext('2d', { alpha: false }), k = Math.min(W / d.w, H / d.h), w = d.w * k, hh = d.h * k, part = mk(d.w, d.h);
  let shown = false;
  x.imageSmoothingQuality = 'high';
  const draw = f => { // 畫出第 f 格；筆劃比格數少時，一筆會慢慢畫出來
    const at = Math.min(n, n * f / D), i = Math.floor(at + 1e-9), q = P.ops[i], t = at - i;
    while (P.n < i) P.next();
    if (d.over) { d.over = null; d.touch(); }
    if (q && q.k === 'b' && t > .01 && n < D / 2) {
      const a = dec(q.p, 3), m = Math.max(1, Math.round(a.length / 3 * t)), l = d.layer(q.l);
      part.ctx.clearRect(0, 0, d.w, d.h); part.ctx.drawImage(l.cv, 0, 0);
      d.apply({ cv: part }, { ...q, p: enc(Array.from(a).slice(0, m * 3), 3) });
      d.over = { l: l.id, draw: (g, r) => blit(g, part, r) }; d.touch();
    }
    if (!d.render() && shown) return; // 畫面沒變就不用重畫
    shown = true;
    x.fillStyle = d.bg || '#ffffff'; x.fillRect(0, 0, W, H); x.drawImage(d.comp, (W - w) / 2, (H - hh) / 2, w, hh);
  };
  const conf = await h264(W, H);
  if (conf) {
    const list = [];
    let meta = null, bad = null;
    const e = new VideoEncoder({ output: (p, m) => { if (m && m.decoderConfig) meta = m.decoderConfig; const b = new Uint8Array(p.byteLength); p.copyTo(b); list.push({ d: b, key: p.type === 'key' }); }, error: q => { bad = q; } });
    try {
      e.configure(conf);
      for (let f = 0, t0 = performance.now(); f < N && !job.stop; f++) {
        draw(f);
        const v = new VideoFrame(c, { timestamp: Math.round(f * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
        try { e.encode(v, { keyFrame: f % (FPS * 2) === 0 }); } finally { v.close(); }
        while (e.encodeQueueSize > 4 && !bad && !job.stop) await breathe();
        if (bad) throw bad;
        if (performance.now() - t0 > 24) { tell((f + 1) / N); await breathe(); t0 = performance.now(); }
      }
      if (job.stop) return null;
      await e.flush();
      if (bad) throw bad;
      return mp4(W, H, meta, list);
    } finally { if (e.state !== 'closed') e.close(); }
  }
  const type = typeof MediaRecorder === 'undefined' ? '' : ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
  if (!type || !c.captureStream) throw new Error('這個裝置不支援匯出影片');
  draw(0);
  const r = new MediaRecorder(c.captureStream(FPS), { mimeType: type, videoBitsPerSecond: Math.round(W * H * FPS * .13) }), got = [], done = new Promise((y, z) => { r.onstop = y; r.onerror = q => z(q.error || new Error('錄影失敗')); }); // 沒有編碼器時改成邊播邊錄
  r.ondataavailable = q => { if (q.data.size) got.push(q.data); };
  r.start(1000);
  for (let t0 = performance.now(), f = 0; f < N && !job.stop;) { f = Math.min(N, (performance.now() - t0) / 1000 * FPS); shown = false; draw(f); tell(f / N); await new Promise(y => setTimeout(y, 1000 / FPS)); }
  r.stop(); await done;
  return job.stop ? null : new Blob(got, { type: type.split(';')[0] });
}
function videoDlg() {
  if (doc.busy) return afterFx(() => videoDlg());
  const V = S.opt.vid, AR = [0, 1, 9 / 16, 16 / 9], job = { stop: false }, bar = h('progress', { max: 1, value: 0, hidden: true, 'aria-label': '匯出進度' }), msg = note('從第一筆到完成，最後兩秒停在完成圖。草稿圖層不會出現在影片裡。');
  if (!replayer(false).ops.length) { toast('還沒有可以匯出的筆劃。'); return; }
  const SEC = [15, 30, 60], PX = [1280, 1920], opts = h('div.vop', null, h('p', null, '影片長度'), seg(['15 秒', '30 秒', '60 秒'], V.s, v => { V.s = v; saveCfg(); }), h('p', null, '畫質'), seg(['標準（1280）', '高（1920）'], V.p, v => { V.p = v; saveCfg(); }), h('p', null, '畫面比例'), seg(['原比例', '1:1', '9:16', '16:9'], V.r, v => { V.r = v; saveCfg(); }));
  let busy = false;
  const close = dlg('匯出縮時影片', [opts, msg, bar], [['取消', () => {}], ['匯出影片', () => {
    if (busy) return false;
    busy = true; bar.hidden = false; opts.inert = true; opts.style.opacity = .5; msg.textContent = '正在製作影片，請不要關閉這個視窗…';
    makeVideo({ sec: SEC[V.s], px: PX[V.p], ar: AR[V.r] }, p => { bar.value = p; }, job).then(async b => { if (!b) return; bar.value = 1; await saveBlob(fname() + '_縮時.' + (b.type === 'video/mp4' ? 'mp4' : 'webm'), b); close(); }).catch(e => { console.warn('影片匯出失敗', e); if (job.stop) return; busy = false; bar.hidden = true; opts.inert = false; opts.style.opacity = ''; msg.textContent = '匯出失敗，請改用較低的畫質再試一次。'; });
    return false;
  }, 1]], { close: () => { job.stop = true; } });
}

/* ---------- 選單與命令列 ---------- */
const flipView = () => setView({ f: -S.v.f, r: -S.v.r });
const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => toast('這個裝置不支援全螢幕。'));
const noRuler = () => { S.ruler = null; ovDirty = true; syncCmd(); saveRuler(); if (S.tool === 'ruler') propsUI(); };
const snapRuler = () => { const R = S.ruler; if (!R) { toast('還沒有放尺規。'); return; } R.off = R.off ? 0 : 1; ovDirty = true; syncCmd(); saveRuler(); if (S.tool === 'ruler') propsUI(); toast(R.off ? '尺規已暫停，可以自由畫。' : '尺規已啟用。', 1400); };
/* 格線 */
const gridSet = p => { Object.assign(S.opt.grid, p); ovDirty = true; saveCfg(); syncCmd(); if (PL) PL.dirty = true; };
const gridShow = () => gridSet(S.opt.grid.on ? { on: 0 } : { on: 1 });
const gridSnap = () => { const n = S.opt.grid.sn ? 0 : 1; gridSet(n ? { sn: 1, on: 1 } : { sn: 0 }); toast(n ? '吸附格線已開啟：筆刷沿著格線走，圖形和選取對齊格點。' : '吸附格線已關閉。', 1800); };
function gridDlg() {
  const o = { ...S.opt.grid }, was = { ...o }, px = (n, k, lo, hi) => h('label.gr', null, n, h('input', { type: 'number', min: lo, max: hi, value: o[k], oninput: e => { const v = Math.round(+e.target.value); if (v >= lo && v <= hi) { o[k] = v; gridSet({ [k]: v }); } } }));
  let ok = false;
  dlg('格線設定', [px('間隔（px）', 's', 4, 2000), px('分割數', 'n', 1, 20), check('顯示格線', o.on, v => gridSet({ on: v ? 1 : 0 })), check('吸附格線', o.sn, v => gridSet({ sn: v ? 1 : 0 })), note('格線只有自己看得到，不會出現在作品裡。')], [['取消'], ['完成', () => { ok = true; }, 1]], { side: 1, nofocus: true, close: () => { if (!ok) gridSet(was); } });
}
const MENUS = {
  '檔案': [['新增／開啟茶繪…', roomsDlg, 'Ctrl+O'], ['畫布內容…', nameDlg], 0, ['開啟 PSD…', () => $('#psdf').click()], ['匯入圖片…', () => $('#file').click()], 0, ['匯出 PNG', () => exportAs('png'), 'Ctrl+S'], ['匯出 PNG（透明背景）', () => exportAs('tpng')], ['匯出 JPG', () => exportAs('jpg')], ['匯出 PSD（保留圖層）', () => exportAs('psd')], 0, ['縮時重播…', replayDlg], ['匯出縮時影片…', videoDlg]],
  '編輯': [['復原', undo, 'Ctrl+Z'], ['重做', redo, 'Ctrl+Y'], 0, ['剪下', () => copy(true), 'Ctrl+X'], ['複製', () => copy(), 'Ctrl+C'], ['貼上', () => paste(), 'Ctrl+V'], 0, ['清除', clearLayer, 'Delete'], ['填滿', fillAll, 'Alt+Delete'], 0, ['放大・縮小・旋轉', () => startTransform(true), 'Ctrl+T'], ['自由變形（透視）', () => startTransform('free')], ['網格變形', () => startTransform('mesh')], 0, ['將圖案登錄為筆刷…', tipDlg], ['將圖案登錄為素材', regMat], ['素材…', matDlg, 'Shift+M'], 0, ['變更畫布尺寸…', () => sizeDlg()], ['變更影像解析度…', () => sizeDlg(null, true)], ['依選擇範圍裁切…', cropToSel], 0, ...['hsl', 'bc', 'lv', 'curve', 'cb', 'gm', 'post', 'inv', 'thr', 'gray', 'l2a'].map(k => [FILTERS[k].n + (FILTERS[k].p.length || k === 'curve' || k === 'gm' ? '…' : ''), () => filterDlg(k), { curve: 'Ctrl+M', hsl: 'Ctrl+U', inv: 'Ctrl+I' }[k]])],
  '圖層': [['新增圖層', () => addLayer(), 'Ctrl+Shift+N'], ['新增圖層資料夾', () => addFolder()], ['建立資料夾並放入圖層', () => addFolder(true)], ['新增色調補償圖層…', adjPick], 0, ['複製圖層', dupLayer], ['變更名稱…', () => renameDlg(S.lay)], ['刪除圖層', delLayer], 0, ['與下方圖層合併／合併資料夾／合併選到的圖層', mergeDown, 'Ctrl+E'], 0, ['用下一圖層剪裁', () => togg('cl')], ['建立圖層蒙版（隱藏選擇範圍外）', () => addMask()], ['建立圖層蒙版（隱藏選擇範圍）', () => addMask(true)], ['啟用／停用蒙版', toggleMask], ['套用蒙版到圖層', () => dropMask(true)], ['刪除蒙版', () => dropMask()], 0, ['圖層顏色（開／關）', toggleTint], ['網點（開／關）', toggleTone], ['邊界效果（開／關）', toggleEdge], ['鎖定透明像素', () => togg('al')], ['設為參照圖層', () => togg('rf')], ['設為底稿（不匯出）', () => togg('dr')], ['鎖定圖層', () => togg('lk')]],
  '選擇範圍': [['全選', allSel, 'Ctrl+A'], ['取消選擇', deselect, 'Ctrl+D'], ['反轉選擇範圍', invertSel, 'Ctrl+Shift+I'], 0, ['擴大 3 px', () => growSel(3)], ['縮小 3 px', () => growSel(-3)], ['邊界暈開…', featherDlg], ['從圖層建立選擇範圍', layerSel], 0, ['選擇範圍加框…', borderDlg]],
  '濾鏡': ['lw', 'blur', 'mb', 'rb', 'sharp', 'mo', 'noise'].map(k => [FILTERS[k].n + '…', () => filterDlg(k)]),
  '顯示': [['放大', () => zoomAt(1.25), 'Ctrl++'], ['縮小', () => zoomAt(.8), 'Ctrl+-'], ['全頁顯示', fit, 'Ctrl+0'], ['實際像素 100%', () => setView({ z: 1 }), 'Ctrl+1'], 0, ['左右反轉顯示', flipView], ['參考圖視窗', () => refToggle(), 'Shift+R'], ['重設旋轉', () => setView({ r: 0 })], ['步驟記錄', histShow], 0, ['隱藏／顯示面板', () => document.body.classList.toggle('zen'), 'Tab'], ['全螢幕', full], 0, ['暫停／啟用尺規', snapRuler, 'Shift+L'], ['移除尺規', noRuler], 0, [() => (S.opt.grid.on ? '隱藏' : '顯示') + '格線', gridShow, 'Shift+H'], [() => (S.opt.grid.sn ? '關閉' : '開啟') + '吸附格線', gridSnap, 'Shift+G'], ['格線設定…', gridDlg]],
  '茶繪': [['邀請朋友…', inviteDlg], ['暱稱與游標顏色…', meDlg]],
  '說明': [['快速鍵與手勢', keysDlg], ['筆壓設定…', curveDlg], ['輔助工具詳細…', detailDlg], ['分享與匯入筆刷…', () => subShare()], ['重設所有筆刷', () => { JSON.parse(PRESET).forEach((s, i) => { TOOLS[i].subs = [...s, ...TOOLS[i].subs.filter(x => x.cus)]; }); setTool(S.tool); toast('內建筆刷已重設，自訂筆刷保持不變。'); }]]
};
let pop = null;
function closePop() { if (pop) { pop.el.remove(); pop.b.classList.remove('on'); pop = null; } }
function openMenu(n, b) {
  closePop();
  const r = b.getBoundingClientRect(), el = h('div.pop', { style: { left: Math.max(0, Math.min(r.left, innerWidth - 270)) + 'px', top: r.bottom + 'px' } }, MENUS[n].map(i => i ? h('button', { onclick: () => { closePop(); i[1](); } }, typeof i[0] === 'function' ? i[0]() : i[0], i[2] ? h('kbd', null, i[2]) : null) : h('hr')));
  document.body.append(el); b.classList.add('on'); pop = { el, b, n };
}
addEventListener('pointerdown', e => { if (pop && !e.target.closest('.pop,#menus')) closePop(); }, true);

const CMD = [
  ['new', '新增／開啟', 'M5 3h9l5 5v13H5zM14 3v5h5M12 11v6M9 14h6', roomsDlg], ['save', '匯出 PNG', 'M12 4v11M7.5 10.5 12 15l4.5-4.5M4 19h16', () => exportAs('png')], 0,
  ['undo', '復原', 'M8 5 4 9l4 4M4 9h9.5a5.5 5.5 0 0 1 0 11H8', undo], ['redo', '重做', 'M16 5l4 4-4 4M20 9h-9.5a5.5 5.5 0 0 0 0 11H16', redo], 0,
  ['clear', '清除圖層', 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13', clearLayer], ['xf', '放大・縮小・旋轉', 'M6 6h12v12H6zM4 4h4v4H4zM16 4h4v4h-4zM4 16h4v4H4zM16 16h4v4h-4z', () => startTransform(true)], 0,
  ['desel', '取消選擇', 'M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M9 9l6 6M15 9l-6 6', deselect], ['inv', '反轉選擇範圍', 'M4 4h16v16H4zM9 9h6v6H9zM4 4l5 5M20 4l-5 5M4 20l5-5M20 20l-5-5', invertSel], 0,
  ['fit', '全頁顯示', 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', fit], ['flip', '左右反轉顯示', 'M12 3v18M9 7l-6 10h6zM15 7l6 10h-6z', flipView], ['sym', '左右對稱尺', 'M12 3v18M8.5 7C5 8 4 11 5.5 16M15.5 7c3.5 1 4.5 4 3 9', () => { if (S.ruler) noRuler(); else { S.ruler = { t: 'sym', c: 1, x: doc.w / 2, y: doc.h / 2, a: 0 }; ovDirty = true; syncCmd(); saveRuler(); } }],
  ['grid', '吸附格線（Shift+G）', 'M4 9h16M4 15h16M9 4v16M15 4v16', gridSnap], ['ref', '參考圖視窗（Shift+R）', 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 4M15.500 9.500h.01', () => refToggle()]
];
/* ---------- 步驟記錄 ---------- */
const histLater = debounce(histUI, 40);
function histUI() {
  const p = $('#hpan'), box = $('#hist');
  if (!p || p.classList.contains('shut')) return;
  const now = S.undo.length, all = [{ n: '開始' }, ...S.undo, ...[...S.redo].reverse()];
  while (box.children.length > all.length) box.lastChild.remove();
  while (box.children.length < all.length) { const i = box.children.length; box.append(h('button', { type: 'button', onclick: () => histGo(i) })); }
  all.forEach((e, i) => { // 只改有變的列，步驟多時才不會拖慢
    const b = box.children[i], c = i === now ? 'on' : i > now ? 'off' : '', n = e.n || '編輯';
    if (b.textContent !== n) b.textContent = n;
    if (b.className !== c) b.className = c;
    if (c === 'on') b.setAttribute('aria-current', 'step'); else if (b.hasAttribute('aria-current')) b.removeAttribute('aria-current');
  });
  const b = box.children[now], y = b.offsetTop - box.offsetTop;
  if (y < box.scrollTop) box.scrollTop = y; else if (y + b.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = y + b.offsetHeight - box.clientHeight;
}
function histShow() { const p = $('#hpan'); if (p.classList.contains('shut')) p.querySelector('header').click(); histUI(); p.scrollIntoView({ block: 'nearest' }); }
function syncCmd() {
  const b = id => $('#c-' + id);
  if (!b('undo')) return;
  b('undo').disabled = !S.undo.length; b('redo').disabled = !S.redo.length; histLater();
  b('desel').disabled = b('inv').disabled = !S.sel; b('sym').classList.toggle('on', !!S.ruler); b('grid').classList.toggle('on', !!S.opt.grid.sn);
  $('#status').children[1].textContent = S.ruler ? (S.ruler.off ? '尺規已暫停' : '尺規使用中') : S.sel ? '選取範圍使用中' + (S.sel.f ? '（邊界暈開 ' + S.sel.f + ' px）' : '') : '';
}

/* ---------- 選取範圍啟動列 ---------- */
const LAUNCH = [
  ['取消選擇', 'M5 7V5h2M17 5h2v2M19 17v2h-2M7 19H5v-2M9 9l6 6M15 9l-6 6', deselect],
  ['反轉選擇範圍', 'M4 4h16v16H4zM9 9h6v6H9zM4 4l5 5M20 4l-5 5M4 20l5-5M20 20l-5-5', invertSel],
  ['擴大選擇範圍', 'M9 9h6v6H9zM5 9V5h4M15 5h4v4M19 15v4h-4M9 19H5v-4', () => growSel(3)],
  ['縮小選擇範圍', 'M4 4h16v16H4zM8 11h3V8M13 8v3h3M16 13h-3v3M11 16v-3H8', () => growSel(-3)],
  ['邊界暈開', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1.100 1.100M17.300 17.300l1.100 1.100M5.600 18.400l1.100-1.100M17.300 6.700l1.100-1.100', () => featherDlg()], 0,
  ['清除', 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13', clearLayer],
  ['清除選擇範圍外', 'M4 4h16v16H4zM8.500 8.500h7v7h-7zM4 9l5-5M4 20l4.500-4.500M15.500 8.500 20 4M15 20l5-5', clearOutside], 0,
  ['剪下並貼到新圖層', 'M7 16.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M17 16.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M8.500 17 16 3M15.500 17 8 3', () => selToLayer(true)],
  ['複製並貼到新圖層', 'M8 8h12v12H8zM4 16V4h12', () => selToLayer(false)],
  ['放大・縮小・旋轉', 'M6 6h12v12H6zM4 4h4v4H4zM16 4h4v4h-4zM4 16h4v4H4zM16 16h4v4h-4z', () => startTransform(true)],
  ['填滿', 'M10 4 3.500 10.500a1.500 1.500 0 0 0 0 2l5 5a1.500 1.500 0 0 0 2 0L17 11zM4 12h12M20 14c1.300 2 1.700 2.800 1.700 3.700a1.700 1.700 0 0 1-3.400 0c0-.9.4-1.700 1.700-3.700', () => { fillAll(); histColor(color()); }]
];
let slb = null, slSel = null, slBox = null;
function launchUI() {
  const on = !!S.sel && !act && !T && !lasso && !gest;
  if (!on) { if (slb && !slb.hidden) slb.hidden = true; return; }
  if (!slb) view.append(slb = h('div', { id: 'slb' }, LAUNCH.map(b => b ? h('button', { title: b[0], 'aria-label': b[0], svg: b[1], onclick: b[2] }) : h('hr'))));
  slb.hidden = false;
  if (slSel !== S.sel) {
    slSel = S.sel; slBox = [1e9, 1e9, -1e9, -1e9];
    for (const s of S.sel) { const a = dec(s, 2); for (let i = 0; i < a.length; i += 2) { const x = clamp(a[i] / 2, 0, doc.w), y = clamp(a[i + 1] / 2, 0, doc.h); slBox = [Math.min(slBox[0], x), Math.min(slBox[1], y), Math.max(slBox[2], x), Math.max(slBox[3], y)]; } }
  }
  const I = QB.in || { l: 0, r: 0, b: 0 }, [a, b, c, d] = slBox, q = [toScreen(a, b), toScreen(c, b), toScreen(c, d), toScreen(a, d)], xs = q.map(p => p[0]), ys = q.map(p => p[1]), w = slb.offsetWidth, H = slb.offsetHeight;
  const x = clamp((Math.min(...xs) + Math.max(...xs)) / 2 - w / 2, 6 + I.l, Math.max(6 + I.l, viewW - w - 6 - I.r)), y = clamp(Math.max(...ys) + 10, 6, Math.max(6, viewH - H - 8 - I.b)), t = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  if (slb.style.transform !== t) slb.style.transform = t;
}

/* ---------- 工具面板 ---------- */
function panel(id, title, ...kids) {
  const shut = ls.get('shut', { qpan: true });
  const p = h('section.pan' + (shut[id] ?? id === 'hpan' ? '.shut' : ''), { id }, h('header', { onclick: () => { const s = ls.get('shut', { qpan: true }); s[id] = p.classList.toggle('shut'); ls.set('shut', s); navDirty = true; if (id === 'hpan') histUI(); } }, title, h('em')), h('div', null, kids));
  return p;
}
function setTool(id, sub) {
  if (T && T.box && id !== S.tool) endTransform(true);
  if (PL && ![ 'hand', 'zoom', 'eye' ].includes(id) && (id !== PL.t || (sub !== undefined && sub !== PL.sub))) plEnd(false); // 換成別的工具就完成目前的線
  S.tool = id;
  if (sub !== undefined) S.sub[id] = sub;
  document.querySelectorAll('#tools button').forEach(b => b.classList.toggle('on', b.dataset.t === id));
  view.style.cursor = { hand: 'grab', move: 'move', text: 'text', zoom: 'zoom-in' }[id] || 'crosshair';
  subsUI(); showSub(); propsUI(); saveCfg(); ovDirty = true;
}
const strokePrev = new Map();
let prevDoc = null;
const prevKey = s => JSON.stringify(s.b) + (s.vp || 0);
function prevDraw(s) { // 畫好筆觸縮圖放進快取
  const key = prevKey(s);
  let c = strokePrev.get(key);
  if (c) return c;
  const d = prevDoc || (prevDoc = new Doc(208, 52, '')), b = { ...s.b, er: 0 }, l = { cv: mk(208, 52) }, pts = [], x = l.cv.ctx, wet = b.k === 'blur' || b.k === 'smudge' || b.k === 'liq';
  b.sz = wet ? 34 : Math.min(b.sz * (b.sc ? 1 : 1.6), b.sc ? 44 : b.k === 'pen' ? 13 : 26);
  if (b.ti) { b.ti = 20; b.to = 40; }
  if (wet) for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? '#e8e9ec' : '#7d828c'; x.fillRect(12 + i * 21, 12, 21, 28); }
  for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push(...q4([16 + t * 176, 26 - Math.sin(t * 6.283) * 11, wet ? .8 : (Math.sin(t * Math.PI) * .9 + .08) * (1 - (s.vp || 0) / 100 * SPEED_MAX * Math.sin(t * Math.PI) ** 2)])); }
  d.apply(l, { i: 'prev', k: 'b', b, c: '#e8e9ec', a: Math.max(s.a, .8), p: '', _p: pts });
  strokePrev.set(key, c = l.cv);
  if (strokePrev.size > 200) strokePrev.delete(strokePrev.keys().next().value);
  return c;
}
/* 還沒畫過的縮圖排隊，一次畫一張。一種工具的縮圖全部一起畫，換工具時會停 0.1～0.3 秒 */
const prevQ = [], prevOld = new WeakMap(); // prevOld：調整設定時先放舊的縮圖，才不會閃
let prevAt = 0, prevT = 0;
const prevSoon = ms => { if (!prevT) prevT = setTimeout(prevStep, ms); };
function prevStep() {
  prevT = 0;
  if (act || performance.now() - prevAt < 300) { prevSoon(100); return; } // 正在畫或剛碰過畫布：先讓開
  const t0 = performance.now();
  let q;
  while (performance.now() - t0 < 8 && (q = prevQ.shift())) { // 已經不在畫面上的略過，之後會在空檔補畫
    if (!q.o.isConnected) continue;
    const c = prevDraw(q.s), x = q.o.getContext('2d');
    x.clearRect(0, 0, 208, 52); x.drawImage(c, 0, 0); prevOld.set(q.s, c);
  }
  if (prevQ.length) { prevSoon(0); return; }
  const s = doc && !doc.loading && TOOLS.flatMap(t => t.subs).find(s => s.b && !strokePrev.has(prevKey(s)) && !prevDone.has(s));
  if (s) { prevDone.add(s); prevDraw(s); prevSoon(60); } else if (!doc || doc.loading) prevSoon(300);
}
const prevDone = new WeakSet();
addEventListener('pointerdown', e => { if (e.target.closest('#view')) prevAt = performance.now(); }, true);
function brushPrev(s) { // 筆觸縮圖
  const o = h('canvas', { width: 208, height: 52 }), c = strokePrev.get(prevKey(s)), w = c || prevOld.get(s);
  if (w) o.getContext('2d').drawImage(w, 0, 0);
  if (c) prevOld.set(s, c); else { prevQ.push({ o, s }); prevSoon(0); }
  return o;
}
function subsUI() {
  const t = TOOL[S.tool];
  $('#span header').firstChild.textContent = '輔助工具［' + t.n + '］';
  $('#span .subs').replaceChildren(...t.subs.map((s, i) => h('button' + (s.b ? '' : '.one') + (i === (S.sub[t.id] || 0) ? '.on' : ''), { onclick: () => setTool(t.id, i) }, h('span', null, s.n), s.b ? brushPrev(s) : null)));
  const i = S.sub[t.id] || 0, s = t.subs[i], bt = $('#span .sbt');
  bt.hidden = !s.b;
  if (s.b) [...bt.children].forEach(b => { if (b.dataset.c) b.disabled = !s.cus; });
}
/* 複製、改名、重設、刪除輔助工具 */
function subCopy() {
  const t = TOOL[S.tool], s = cur();
  if (!s.b) { toast('請先選擇筆刷類工具。'); return; }
  if (s.vx) { toast('向量橡皮擦不能複製。'); return; }
  if (t.subs.filter(x => x.cus).length >= 40) { toast('每種工具最多 40 個自訂筆刷。'); return; }
  const n = h('input', { type: 'text', value: s.n + ' 2', maxLength: 30 });
  dlg('複製輔助工具', [n, note('會以目前的設定建立自己的筆刷，之後怎麼調都不影響原本的筆刷。')], [['取消'], ['建立', () => { t.subs.push(cleanSub({ n: n.value.trim() || s.n, b: s.b, a: s.a, st: s.st, vp: s.vp })); setTool(t.id, t.subs.length - 1); showSub(); }, 1]]);
  n.select();
}
/* 把畫好的圖案登錄成筆刷 */
function tipFrom() { // 目前圖層（或選擇範圍內）的內容
  const l = layerOf(S.lay);
  if (!l || doc.loading || T) return null;
  if (l.m.fo || l.m.aj) { toast('請先選擇有圖案的圖層。'); return null; }
  const c = mk(doc.w, doc.h);
  if (S.sel && !S.sel.f) c.ctx.clip(selPath(S.sel), 'evenodd');
  c.ctx.drawImage(l.cv, 0, 0);
  if (S.sel && S.sel.f) softKeep(c.ctx, softMask(S.sel, S.sel.f, doc.w, doc.h), { x: 0, y: 0, w: doc.w, h: doc.h });
  const t = makeTip(c.ctx.getImageData(0, 0, doc.w, doc.h));
  if (!t) toast(S.sel ? '選擇範圍裡沒有內容。' : '這個圖層沒有內容。請先在圖層上畫好圖案。');
  return t;
}
function tipDlg() {
  if (doc.busy) return afterFx(() => tipDlg());
  const t = tipFrom();
  if (!t) return;
  const D = TOOL.deco, n = h('input', { type: 'text', value: '我的圖案', maxLength: 30, 'aria-label': '筆刷名稱' }), pv = h('div.pv'), sp = +t.wide.toFixed(3);
  if (D.subs.filter(x => x.cus).length >= 40) { toast('每種工具最多 40 個自訂筆刷。'); return; }
  const KIND = [['印章', { sz: 160, sp: sp * 1.15, ps: 0 }, 0], ['緞帶', { sz: 80, sp, ps: 0, fa: 1 }, 30], ['噴灑', { sz: 90, sp: .28, ps: .2, sc: .6, ct: 2, pz: .4, jt: .5, ra: 1 }, 0], ['筆觸', { sz: 40, sp: .08, fl: .6, ps: .7, po: .4, ra: 1 }, 15]];
  const HINT = ['點一下蓋一個，拖曳會隔一點距離連續蓋。', '圖案首尾相接，並沿著筆的方向轉動，適合蕾絲、花邊、鎖鏈。', '大小和角度隨機撒開，適合樹葉、花瓣、雪花。', '圖案密集疊成線條，適合自製粉筆、乾筆的質感。'], tip = note('');
  let k = 0;
  const make = () => cleanSub({ n: n.value.trim() || '我的圖案', b: { ...KIND[k][1], tip: 'img', im: t.im }, a: 1, st: KIND[k][2] });
  const show = () => { pv.replaceChildren(brushPrev(make())); tip.textContent = HINT[k]; };
  show();
  dlg('將圖案登錄為筆刷', [pv, n, seg(KIND.map(q => q[0]), 0, i => { k = i; show(); }), tip, note('會用目前的描繪色畫出來，圖案越深的地方越濃。建立後放在「裝飾」工具，其他設定都能再調整。')],
    [['取消'], ['建立', () => { D.subs.push(make()); setTool('deco', D.subs.length - 1); showSub(); saveCfg(); }, 1]], { nofocus: true });
}
/* 素材 */
async function regMat() {
  if (doc.busy) return afterFx(() => regMat());
  const b = layerCut();
  if (!b) { toast('目前圖層沒有可以登錄的內容。'); return false; }
  const ok = await addMat(b.c, layerOf(S.lay).m.n);
  if (ok) toast('已登錄為素材。從「編輯 → 素材」就能貼到任何畫布。');
  return ok;
}
const tileFit = (im, z, how, gap) => { // 一格的大小；排起來太大時自動縮小
  const n = [1, 2, 4][how], f = k => [Math.max(2, Math.round(im.width * k)), Math.max(2, Math.round(im.height * k))];
  let k = z / 100;
  while (k > .01) { const [w, hh] = f(k); if ((w + gap) * (hh + gap) * n <= TILE_MAX && w <= 8000 && hh <= 8000) break; k *= .9; }
  return f(k);
};
async function tileDlg(m) { // 把素材重複鋪滿畫面（或選擇範圍）
  const im = await matImg(m);
  if (!im) return;
  const D = doc, O = S.opt.tile, sel = S.sel, v = view.getBoundingClientRect(), mid = toDoc(v.width / 2, v.height / 2).map(Math.round);
  let ok = false, q = 0, t = layerOf(S.lay); // 預覽畫在看得見的圖層上
  while (t && t.m.fo) t = kidsOf(t.id).filter(l => l.m.v && !l.m.aj).pop();
  if (!t || t.m.aj || !t.m.v) t = doc.order().reverse().find(l => !l.m.fo && !l.m.aj && l.m.v);
  const make = (l, pic, w, hh) => ({ i: 'tile', t: 0, l, k: 'im', r: [mid[0] - Math.round(w / 2), mid[1] - Math.round(hh / 2), w, hh], tl: [O.a, O.h, O.g], _im: pic, ...(sel ? { s: sel.slice(), ...(sel.f ? { sf: sel.f } : {}) } : {}) });
  const run = () => { if (doc === D && t) preview([make(t.id, im, ...tileFit(im, O.z, O.h, O.g))]); }, later = () => { saveCfg(); cancelAnimationFrame(q); q = requestAnimationFrame(run); };
  run();
  dlg('鋪滿素材［' + m.n + '］', [slider('大小（%）', 2, 400, O.z, x => { O.z = x; later(); }, { log: 1 }), slider('角度', -180, 180, O.a, x => { O.a = x; later(); }), slider('間距（px）', 0, 500, O.g, x => { O.g = Math.round(x); later(); }), seg(['格狀', '交錯', '鏡射'], O.h, x => { O.h = x; later(); }), note(sel ? '只會鋪在選擇範圍裡，放在新的圖層。' : '會鋪滿整張畫布，放在新的圖層。先建立選擇範圍，就能只鋪一部分。')],
    [['取消'], ['確定', () => { ok = true; }, 1]], { side: true, nofocus: true, close: async () => {
      cancelAnimationFrame(q); if (doc === D) noPreview();
      if (!ok || doc !== D || doc.loading) return;
      const [w, hh] = tileFit(im, O.z, O.h, O.g), k = mk(Math.min(w, im.width), Math.min(hh, im.height));
      k.ctx.imageSmoothingQuality = 'high'; k.ctx.drawImage(im, 0, 0, k.width, k.height); // 縮小後再送出，資料比較小
      const op = make('', null, w, hh); delete op._im; op.d = k.toDataURL('image/png');
      await loadImg(op);
      if (doc !== D || doc.loading || !op._im) return;
      const st = []; op.l = addLayer(m.n, st); op.i = opId(); op.t = tick();
      commit(op, st); st.n = '鋪滿素材'; pushUndo(st);
    } });
}
let matOpen = false, matHow = 0;
async function matDlg() {
  if (!Store.db) { toast('這個瀏覽器無法使用本機儲存，不能使用素材。'); return; }
  if (matOpen) return;
  matOpen = true;
  const box = h('div.mats'), find = h('input', { type: 'search', placeholder: '搜尋名稱', 'aria-label': '搜尋素材', oninput: () => draw() }), hint = note('');
  let list = [], edit = false;
  const load = async () => { list = await Store.mats().catch(() => []); draw(); };
  const draw = () => {
    const q = find.value.trim().toLowerCase(), a = list.filter(m => !q || m.n.toLowerCase().includes(q));
    find.hidden = list.length < 9 && !q;
    hint.textContent = !list.length ? '還沒有素材。在圖層上畫好圖案（或用選擇範圍圈起來），再按「登錄目前圖層」。' : !a.length ? '找不到符合的素材。' : edit ? '改好名稱後會自動儲存。' : (matHow ? '點一下重複鋪滿畫面，接著可以調整大小和排列。' : '點一下貼到畫面中央，接著可以調整大小和角度。') + '素材只存在這台裝置。';
    box.replaceChildren(...a.map(m => {
      const img = h('img', { src: m.th, alt: '' });
      if (!edit) return h('button', { type: 'button', title: m.n + '（' + m.w + ' × ' + m.h + '）', onclick: () => { close(); (matHow ? tileDlg : useMat)(m); } }, img, h('span', null, m.n));
      const name = h('input', { type: 'text', value: m.n, maxLength: 40, 'aria-label': '素材名稱', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } }, onchange: () => { m.n = name.value.trim() || m.n; name.value = m.n; Store.putMat(m).catch(() => toast('無法儲存名稱。')); } });
      return h('div', null, img, name, h('button', { type: 'button', onclick: e => { const b = e.currentTarget; if (!b.dataset.y) { b.dataset.y = 1; b.textContent = '確定刪除？'; return; } Store.delMat(m.id).then(load, () => toast('無法刪除。')); } }, '刪除'));
    }));
    eb.textContent = edit ? '完成整理' : '整理'; eb.disabled = !list.length;
  };
  const eb = h('button', { type: 'button', onclick: () => { edit = !edit; draw(); } }, '整理');
  const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async () => {
    let n = 0;
    for (const f of [...file.files].slice(0, 50)) {
      let b; try { b = await createImageBitmap(f); } catch { continue; }
      const k = Math.min(1, Math.sqrt(MAXPX / (b.width * b.height))), c = mk(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k)));
      c.ctx.imageSmoothingQuality = 'high'; c.ctx.drawImage(b, 0, 0, c.width, c.height);
      if (!await addMat(c, f.name.replace(/\.\w+$/, ''))) break;
      n++;
    }
    file.value = ''; if (n) toast('已加入 ' + n + ' 個素材。'); load();
  } });
  const close = dlg('素材', [seg(['貼上一個', '鋪滿畫面'], matHow, i => { matHow = i; draw(); }), find, box, hint, h('div.grr', null, h('button', { type: 'button', onclick: async () => { if (await regMat()) load(); } }, '登錄目前圖層'), h('button', { type: 'button', onclick: () => file.click() }, '從圖片加入'), eb), file], [['關閉']], { side: true, nofocus: true, close: () => { matOpen = false; } });
  load();
}
/* 分享與匯入筆刷 */
function addSubs(list) { // 已經有一模一樣的就不重複加；回傳實際加入的數量
  let n = 0, same = 0, full = 0, at = null;
  for (const [id, s] of list) {
    const t = TOOL[id], i = t.subs.findIndex(x => x.cus && packSubs([[id, x]]) === packSubs([[id, s]]));
    if (i >= 0) { same++; at = at || [id, i]; continue; }
    if (t.subs.filter(x => x.cus).length >= 40) { full++; continue; }
    t.subs.push(s); n++; at = [id, t.subs.length - 1];
  }
  if (at) { setTool(...at); showSub(); }
  toast([n ? '已加入 ' + n + ' 個筆刷' : '', same ? same + ' 個已經有了' : '', full ? full + ' 個放不下（每種工具最多 40 個）' : ''].filter(Boolean).join('，') + '。');
  return n;
}
const subCard = ([id, s]) => h('div.bc', null, h('span', null, TOOL[id].n + '・' + s.n), brushPrev(s));
const chatText = m => { const a = /^CHB1\.[\w-]+$/.test(m) ? unpackSubs(m) : []; return a.length ? '分享了筆刷「' + a[0][1].n + '」' : m; };
function subShare(tab) {
  const now = S.tool, s = cur(), one = s.b ? [[now, s]] : [], all = TOOLS.filter(t => isBrush(t.id)).flatMap(t => t.subs.filter(x => x.cus).map(x => [t.id, x]));
  const box = h('div.bd.in'), ft = (...b) => h('div.ft.in', null, b);
  let close = null;
  const out = k => {
    const list = k ? all : one, code = list.length ? packSubs(list) : '', ta = h('textarea', { rows: 3, readOnly: true, value: code, 'aria-label': '筆刷代碼', onclick: e => e.target.select() });
    const manual = () => { ta.select(); toast('請長按或按 Ctrl+C 複製選取的代碼。'); };
    box.replaceChildren(seg(['目前的筆刷', '全部自訂筆刷（' + all.length + '）'], k, out));
    if (!list.length) { box.append(note(k ? '還沒有自訂筆刷。按「複製輔助工具」就能用目前的設定建立一個。' : '請先選擇筆刷類工具。')); return; }
    box.append(h('div.bcs', null, list.map(subCard)), ta, ft(
      k ? null : h('button', { type: 'button', onclick: () => { if (code.length > 2e4) { toast('這個筆刷的代碼太長，請改用複製代碼。'); return; } close(); sayText(code); toast('已傳到茶繪聊天，朋友點一下就能加入。'); } }, '傳到聊天'),
      h('button', { type: 'button', onclick: () => saveBlob((k ? '茶繪筆刷' : s.n.replace(/[\\/:*?"<>|]/g, '_')) + '.chb.txt', new Blob([code], { type: 'text/plain' })) }, '存成檔案'),
      h('button.pri', { type: 'button', onclick: () => { if (navigator.clipboard) navigator.clipboard.writeText(code).then(() => toast('已複製筆刷代碼，貼給朋友或另一台裝置就能匯入。'), manual); else manual(); } }, '複製代碼')));
  };
  const inn = text => {
    const list = h('div.bcs'), add = h('button.pri', { type: 'button', disabled: true, onclick: () => { close(); addSubs(got); } }, '加入'), ta = h('textarea', { rows: 3, placeholder: '貼上筆刷代碼（CHB1. 開頭）', 'aria-label': '貼上筆刷代碼', oninput: () => read() }), f = h('input', { type: 'file', accept: '.txt,.chb,text/plain', hidden: true, onchange: async () => { if (f.files[0]) { ta.value = f.files[0].size < 3e5 ? await f.files[0].text() : ''; read(); } } });
    let got = [];
    const read = () => { got = unpackSubs(ta.value); list.replaceChildren(...(got.length ? got.slice(0, 60).map(subCard) : ta.value.trim() ? [note('看不懂這段代碼，請確認有完整複製。')] : [])); add.disabled = !got.length; add.textContent = got.length ? '加入 ' + got.length + ' 個筆刷' : '加入'; };
    ta.value = text || '';
    box.replaceChildren(ta, f, list, ft(window.ChahuiApp ? null : h('button', { type: 'button', onclick: () => f.click() }, '選擇檔案…'), add));
    read();
  };
  const go = i => i ? inn(typeof tab === 'string' ? tab : '') : out(one.length ? 0 : 1);
  close = dlg('分享與匯入筆刷', [seg(['分享', '匯入'], tab ? 1 : 0, go), box], [['關閉']], { nofocus: true });
  go(tab ? 1 : 0);
}
const showSub = () => { const b = $('#span .subs .on'); if (b) b.scrollIntoView({ block: 'nearest' }); };
function subRename() {
  const s = cur(), n = h('input', { type: 'text', value: s.n, maxLength: 30 });
  dlg('變更輔助工具名稱', [n], [['取消'], ['儲存', () => { s.n = n.value.trim() || s.n; subsUI(); propsUI(); saveCfg(); }, 1]]);
  n.select();
}
function subReset() {
  const t = TOOL[S.tool], s = cur(), o = JSON.parse(JSON.stringify(original(t, S.sub[t.id] || 0)));
  s.b = o.b; s.a = o.a; s.st = o.st; s.vp = o.vp || 0; setTool(t.id); toast('「' + s.n + '」已回到初始設定。');
}
function subDelete() {
  const t = TOOL[S.tool], i = S.sub[t.id] || 0, s = t.subs[i];
  if (!s.cus) return;
  dlg('刪除「' + s.n + '」？', [note('只會刪除這個筆刷，已經畫好的內容不受影響。')], [['取消'], ['刪除', () => { t.subs.splice(i, 1); setTool(t.id, Math.min(i, t.subs.length - 1)); }, 1]]);
}
/* 輔助工具詳細 */
const TIPN = { round: '圓形', chalk: '粗糙', bristle: '鬃毛', star: '星星', sakura: '櫻花', leaf: '葉子', heart: '愛心', bubble: '泡泡', img: '自訂圖案' }, TEXN = { '': '無', grain: '紙紋', canvas: '畫布', tone: '網點' };
function detailDlg() {
  const s = cur(), id = S.tool;
  if (!s.b || s.vx) { toast(s.vx ? '向量橡皮擦的設定都在工具屬性裡。' : '請先選擇筆刷類工具。'); return; }
  const back = JSON.stringify({ b: s.b, a: s.a, st: s.st, vp: s.vp || 0 }), box = h('div.det'), pv = h('div.pv');
  let ok = false;
  const show = () => { pv.replaceChildren(brushPrev(s)); ovDirty = true; }, chg = again => { show(); propsUI(); prevLater(); if (again) fill(); };
  const fill = () => {
    const b = s.b, k = b.k, liq = k === 'liq', wet = k === 'blur' || k === 'smudge' || liq, pen = k === 'pen', mix = k === 'mix', out = [];
    const sl = (n, q, lo, hi, m = 100, o = {}) => out.push(slider(n, lo, hi, (b[q] ?? BD[q]) * m, v => { b[q] = v / m; chg(); }, o)), head = t => out.push(h('h3', null, t));
    head('筆刷尺寸'); sl('筆刷尺寸', 'sz', 1, 800, 1, { log: 1 }); sl('筆壓：尺寸', 'ps', 0, 100);
    out.push(slider('速度：筆壓', 0, 100, s.vp || 0, v => { s.vp = v; chg(); }), note('畫得越快，筆壓越輕。滑鼠和手指沒有筆壓，也能畫出粗細變化。效果會跟著「筆壓：尺寸」和「筆壓：濃度」。'));
    head('墨水');
    if (!wet && !mix) out.push(slider('不透明度', 1, 100, s.a * 100, v => { s.a = v / 100; chg(); }));
    if (!pen) { sl(wet ? '強度' : mix ? '顏料濃度' : '筆刷濃度', 'fl', 1, 100); sl('筆壓：濃度', 'po', 0, 100); }
    if (mix) { sl('混色', 'mx', 0, 100); sl('色彩延伸', 'ln', 0, 100); }
    if (!wet && !mix && !b.er) sl('水彩邊界', 'we', 0, 100);
    if (!pen && !liq) {
      head('筆尖');
      out.push(h('label', null, '形狀', pick1(Object.entries(TIPN).filter(([k]) => k !== 'img' || b.im), b.tip || 'round', v => { b.tip = v; chg(true); })));
      if ((b.tip || 'round') === 'round') sl('硬度', 'hd', 0, 100);
      out.push(h('button', { type: 'button', onclick: () => { const t = tipFrom(); if (t) { b.tip = 'img'; b.im = t.im; chg(true); } } }, '用目前圖層的圖案當筆尖'));
      if (!wet) { sl('厚度', 'ro', 5, 100); sl('方向', 'an', -180, 180, 1); out.push(check('跟著筆的方向轉動', b.fa, v => { b.fa = v ? 1 : 0; chg(); })); }
      head('筆觸'); sl('間隔', 'sp', 3, 300);
      if (!wet && !mix) {
        sl('角度隨機', 'ra', 0, 100); sl('尺寸隨機', 'jt', 0, 100); sl('顏色變化', 'cj', 0, 100);
        out.push(check('噴灑效果', b.sc > 0, v => { b.sc = v ? .5 : 0; b.ct = v ? 5 : 1; b.pz = v ? .3 : 1; chg(true); }));
        if (b.sc > 0) { sl('噴灑範圍', 'sc', 5, 300); sl('粒子尺寸', 'pz', 1, 100); sl('粒子密度', 'ct', 1, 30, 1); }
      }
    }
    if (!wet && !mix) {
      head('紙質');
      out.push(h('label', null, '材質', pick1(Object.entries(TEXN), b.tx || '', v => { b.tx = v; if (v && !b.ta) b.ta = .7; chg(true); })));
      if (b.tx) sl('濃度', 'ta', 0, 100);
      head('起筆與收筆'); sl('起筆', 'ti', 0, 300, 1); sl('收筆', 'to', 0, 300, 1);
    }
    head('修正'); out.push(slider('手震修正', 0, 100, s.st, v => { s.st = v; chg(); }));
    box.replaceChildren(...out);
  };
  fill(); show();
  dlg('輔助工具詳細［' + s.n + '］', [pv, box], [['取消'], ['確定', () => { ok = true; }, 1]], { side: true, nofocus: true, close: () => { if (!ok) Object.assign(s, JSON.parse(back)); saveCfg(); if (S.tool === id) setTool(id); } });
}
const prevLater = debounce(subsUI, 350);
/* 漸層組：拖曳色標、點空白處新增 */
const gradCss = c => 'linear-gradient(90deg,' + c.map(s => s[1] + ' ' + s[0] / 10 + '%').join() + '),repeating-conic-gradient(#888 0 25%,#ccc 0 50%) 0 0/10px 10px';
function gradAt(c, p) { // 某個位置的顏色
  let i = c.findIndex(s => s[0] >= p);
  if (i < 0) return c[c.length - 1][1];
  if (!i) return c[0][1];
  const [a, x] = c[i - 1], [b, y] = c[i], t = b > a ? (p - a) / (b - a) : 1, v = (s, k) => s.length > 1 + k * 2 ? parseInt(s.slice(1 + k * 2, 3 + k * 2), 16) : 255;
  return '#' + [0, 1, 2, 3].map(k => Math.round(v(x, k) + (v(y, k) - v(x, k)) * t).toString(16).padStart(2, '0')).join('');
}
let gradSel = 0;
function gradCtl() {
  const G = S.opt.gr, bar = h('div.grb', { 'aria-label': '漸層顏色' }), box = h('div.grs'), ed = h('div.gre');
  const alpha = s => s[1].length > 7 ? parseInt(s[1].slice(7), 16) / 255 : 1, hx = a => a >= 1 ? '' : Math.round(a * 255).toString(16).padStart(2, '0');
  const draw = () => {
    bar.style.background = gradCss(G.c);
    bar.replaceChildren(...G.c.map((s, i) => h('i' + (i === gradSel ? '.on' : ''), { style: { left: s[0] / 10 + '%', background: s[1].slice(0, 7) } })));
  };
  const edit = () => {
    gradSel = clamp(gradSel, 0, G.c.length - 1);
    const s = G.c[gradSel], put = () => { draw(); saveCfg(); };
    const inp = h('input', { type: 'color', value: s[1].slice(0, 7), 'aria-label': '色標顏色', oninput: e => { s[1] = e.target.value + hx(alpha(s)); put(); } });
    ed.replaceChildren(h('div.grr', null, inp, h('button', { type: 'button', onclick: () => { s[1] = (color() || S.col[0]) + hx(alpha(s)); put(); edit(); } }, '用描繪色'), h('button', { type: 'button', disabled: G.c.length < 3, onclick: () => { G.c.splice(gradSel, 1); put(); edit(); } }, '刪除')),
      slider('色標透明度', 0, 100, Math.round(alpha(s) * 100), v => { s[1] = s[1].slice(0, 7) + hx(v / 100); put(); }));
    draw();
  };
  const use = c => { G.c = c.map(s => s.slice()); gradSel = 0; saveCfg(); edit(); };
  const sets = () => box.replaceChildren(...GRADS.map(([n, c]) => h('button', { type: 'button', title: n, 'aria-label': n, style: { background: gradCss(c) }, onclick: () => use(c) })),
    ...S.opt.grs.map((c, i) => h('button', { type: 'button', title: '自訂 ' + (i + 1), 'aria-label': '自訂漸層 ' + (i + 1), style: { background: gradCss(c) }, onclick: () => use(c) })));
  const pos = e => { const r = bar.getBoundingClientRect(); return clamp(Math.round((e.clientX - r.left) / r.width * 1000), 0, 1000); };
  let held = null;
  bar.onpointerdown = e => {
    e.preventDefault();
    const p = pos(e), w = bar.getBoundingClientRect().width;
    let k = -1, d = e.pointerType === 'touch' ? 16 : 9;
    G.c.forEach((s, i) => { const q = Math.abs(s[0] - p) * w / 1000; if (q < d || (q === d && i === gradSel)) { d = q; k = i; } });
    if (k < 0) {
      if (G.c.length >= 16) { toast('最多 16 個色標。'); return; }
      const c = gradAt(G.c, p), s = [p, c.endsWith('ff') && c.length > 7 ? c.slice(0, 7) : c];
      G.c.push(s); G.c.sort((a, b) => a[0] - b[0]); k = G.c.indexOf(s);
    }
    gradSel = k; held = G.c[k];
    try { bar.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
    edit(); saveCfg();
  };
  bar.onpointermove = e => { if (!held) return; held[0] = pos(e); G.c.sort((a, b) => a[0] - b[0]); gradSel = G.c.indexOf(held); draw(); };
  bar.onpointerup = bar.onpointercancel = () => { if (!held) return; held = null; edit(); saveCfg(); };
  sets(); edit();
  const mine = () => S.opt.grs.findIndex(c => JSON.stringify(c) === JSON.stringify(G.c));
  return [box, bar, ed, h('div.grr', null,
    h('button', { type: 'button', onclick: () => { if (mine() >= 0) { toast('這組漸層已經存過了。'); return; } if (S.opt.grs.length >= 24) { toast('最多存 24 組，請先刪除用不到的。'); return; } S.opt.grs.push(G.c.map(s => s.slice())); saveCfg(); sets(); toast('已存成自訂漸層。', 1600); } }, '儲存這組'),
    h('button', { type: 'button', onclick: () => { const i = mine(); if (i < 0) { toast('請先點選要刪除的自訂漸層。'); return; } S.opt.grs.splice(i, 1); saveCfg(); sets(); } }, '刪除自訂')),
  seg(['不重複', '重複', '折返'], G.rp, v => { G.rp = v; saveCfg(); }), check('反轉方向', G.rv, v => { G.rv = v ? 1 : 0; saveCfg(); }), slider('不透明度', 1, 100, G.a * 100, v => { G.a = v / 100; saveCfg(); }), note('點漸層條新增顏色，左右拖曳色標可以移動。')];
}
function objCtl(s) {
  const U = S.opt.pu, out = s.pu ? [slider('影響範圍', 10, 2000, U.r, v => { U.r = v; saveCfg(); }, { log: 1 }), check('固定兩端', U.f, v => { U.f = v ? 1 : 0; saveCfg(); })] : [], how = s.pu ? '拖曳線條上的一點，把線拉到想要的位置。抓住端點就能移動端點。' : '點一下線條選取，拖曳就能移動。在同一個地方再點一次，會換成下面的線。';
  if (!OB) return [...out, note(how), note('沾水筆、鉛筆、毛筆、裝飾筆和圖形工具畫的線都可以選。')];
  const b = normBrush(OB.op.b), a = OB.op.a ?? 1;
  out.push(slider('線條尺寸', 1, 800, b.sz, v => obEdit(o => { o.b.sz = v; }), { log: 1 }), slider('不透明度', 1, 100, Math.round(a * 100), v => obEdit(o => { o.a = v / 100; })),
    h('div.grr', null, h('button', { type: 'button', onclick: () => { const c = color(); if (!c) { toast('請先選擇顏色，透明色不能用在這裡。'); return; } obDone(); if (OB && !lockedIn([OB.l])) { obSwap({ ...OB.op, c }); histColor(c); } } }, '套用顏色'), h('button', { type: 'button', onclick: () => { obDone(); obDup(); } }, '複製'), h('button', { type: 'button', onclick: () => { obDone(); obDel(); } }, '刪除')),
    h('button', { type: 'button', onclick: () => { obDone(); if (!OB) return; S.ruler = shapeRuler(obSeen(OB.op).map(p => matPt(OB.m, p[0], p[1]).slice(0, 2))); saveRuler(); syncCmd(); ovDirty = true; toast('已做成尺規，換成筆刷就能沿著它畫。'); } }, '做成尺規'), note(how));
  return out;
}
function propsUI() {
  const t = S.tool, s = cur(), O = S.opt, out = [], sv = f => v => { f(v); saveCfg(); };
  $('#ppan header').firstChild.textContent = '工具屬性［' + s.n + '］';
  if (s.b) {
    const b = s.b, liq = b.k === 'liq', wet = b.k === 'blur' || b.k === 'smudge' || liq, pen = b.k === 'pen', mix = b.k === 'mix', P = { p: 1 };
    const B = (n, k, lo, hi, o = {}) => { const q = o.p ? 100 : 1; out.push(slider(n, lo, hi, (b[k] ?? BD[k]) * q, sv(v => { b[k] = v / q; if (k === 'sz') sizesUI(); ovDirty = true; prevLater(); }), o)); };
    B('筆刷尺寸', 'sz', 1, 800, { log: 1 });
    if (s.vx) out.push(seg(['擦到交點', '只擦碰到', '整條線'], O.vm, sv(v => { O.vm = v; })), note('一筆一筆地擦除線條。「擦到交點」會把畫過頭的線，從碰到的地方一路擦到與其他線的交點。拖曳時標成紅色的部分，放開後就會消失。'));
    else {
    if (!wet && !mix) out.push(slider('不透明度', 1, 100, s.a * 100, sv(v => { s.a = v / 100; })));
    if (!pen) B(mix ? '顏料濃度' : wet ? '強度' : '筆刷濃度', 'fl', 1, 100, P);
    if (!pen && !liq && (b.tip || 'round') === 'round') B('硬度', 'hd', 0, 100, P);
    if (mix) { B('混色', 'mx', 0, 100, P); B('色彩延伸', 'ln', 0, 100, P); }
    if (b.tx) B('紙質濃度', 'ta', 0, 100, P);
    if (b.we) B('水彩邊界', 'we', 1, 100, P);
    if (b.sc) { B('粒子尺寸', 'pz', 1, 100, P); B('粒子密度', 'ct', 1, 30); }
    if (!pen && !liq) B('間隔', 'sp', 3, 300, P);
    out.push(slider('手震修正', 0, 100, s.st, sv(v => { s.st = v; })));
    B('筆壓：尺寸', 'ps', 0, 100, P); out.push(slider('速度：筆壓', 0, 100, s.vp || 0, sv(v => { s.vp = v; prevLater(); })));
    if (!pen) B('筆壓：濃度', 'po', 0, 100, P);
    if (!wet && !mix) { B('起筆', 'ti', 0, 300); B('收筆', 'to', 0, 300); }
    }
  }
  if (s.b && s.b.k === 'liq') out.push(note(['拖曳來推動線條和顏色，只影響目前圖層。', '畫過的地方會往外撐大。', '畫過的地方會往內縮小。'][s.b.lq || 0]));
  if (t === 'fill' && s.rf === 'gap') out.push(slider('筆刷尺寸', 1, 800, O.gsz, sv(v => { O.gsz = v; ovDirty = true; }), { log: 1 }), slider('容許誤差', 0, 100, O.tol, sv(v => { O.tol = v; })), slider('區域縮放', 0, 20, O.grow, sv(v => { O.grow = v; })), note('在漏塗的小空隙上塗過去，只會補上空隙，不會塗到其他地方。'));
  else if (t === 'fill' && s.rf === 'enc') out.push(slider('容許誤差', 0, 100, O.tol, sv(v => { O.tol = v; })), slider('縫隙閉合', 0, 20, O.gap, sv(v => { O.gap = v; })), slider('區域縮放', 0, 20, O.grow, sv(v => { O.grow = v; })), check('只看參照圖層的線稿', O.encr, sv(v => { O.encr = v; })), note('把要上色的部分整個圈起來，裡面線條封閉的區域會一次填滿，已經上色的地方不變。'));
  else if ((t === 'fill' && s.rf !== 'lasso') || t === 'wand') out.push(slider('容許誤差', 0, 100, O.tol, sv(v => { O.tol = v; })), slider('縫隙閉合', 0, 20, O.gap, sv(v => { O.gap = v; })), slider('區域縮放', 0, 20, O.grow, sv(v => { O.grow = v; })), check('只處理相鄰像素', O.cont, sv(v => { O.cont = v; })));
  if (t === 'fill' && ['all', 'cur', 'ref'].includes(s.rf) && O.cont) out.push(note('按住拖曳，可以連續填滿經過的區域。'));
  if (t === 'sel' && s.pen) out.push(slider('筆刷尺寸', 1, 800, O.spz, sv(v => { O.spz = v; ovDirty = true; }), { log: 1 }), check('筆壓影響尺寸', !!O.spp, sv(v => { O.spp = v ? 1 : 0; })), note(s.pen === 1 ? '畫過的地方會加入選擇範圍。' : '畫過的地方會移出選擇範圍。'));
  else if (t === 'sel' || t === 'wand') { out.push(seg(['新選擇', '追加', '刪除', '交集'], O.smode, sv(v => { O.smode = v; }))); if (s.pl) out.push(note('點一下加一個節點，點綠色的第一點（或按 Enter）就完成選取。')); }
  if (t === 'fig' && !s.pl && !s.ng && S.sub.fig > 6) {
    const B = O.bl;
    if (S.sub.fig === 7) out.push(seg(['橢圓', '圓角', '爆炸', '雲朵'], B.s, sv(v => { B.s = v; })));
    else {
      out.push(seg(['尖尾巴', '泡泡'], B.t, sv(v => { B.t = v; propsUI(); })), slider('尾巴粗細', 8, 160, B.w, sv(v => { B.w = v; })));
      if (!B.t) out.push(slider('彎曲', -100, 100, B.c, sv(v => { B.c = v; })));
    }
    out.push(slider('框線粗細', 0, 30, B.b, sv(v => { B.b = v; })));
    out.push(note(S.sub.fig === 7 ? '拖曳出對話框，會放在新的圖層。接著用「文字」工具輸入，文字也會自動放在新的圖層。' : '從對話框裡面拖曳到說話的人，就會接上尾巴。'));
  } else if (t === 'fig' && !s.pl && !s.ng && S.sub.fig > 4) {
    const P = O.pn;
    out.push(slider('框線粗細', 0, 40, P.b, sv(v => { P.b = v; })));
    if (S.sub.fig === 6) out.push(slider('格子間隔', 0, 120, P.g, sv(v => { P.g = v; })));
    out.push(note(S.sub.fig === 5 ? '拖曳出一格。畫在格子的圖層裡，超出框線的部分會自動隱藏。' : '在格子上拖曳一條線，就會切成兩格。按住 Shift 可以切得水平或垂直，原本的內容留在較大的那格。'));
  } else if (t === 'fig' && !s.pl && !s.ng && S.sub.fig > 2) {
    const L = O.ln;
    out.push(slider('線條數量', 10, 300, L.n, sv(v => { L.n = v; })), slider('線條粗細', 1, 100, L.w, sv(v => { L.w = v; }), { log: 1 }), slider('亂數', 0, 100, L.j, sv(v => { L.j = v; })), slider('不透明度', 1, 100, O.fig.a * 100, sv(v => { O.fig.a = v / 100; })));
    out.push(note(S.sub.fig === 3 ? '從中心往外拖曳，決定中間留白的大小。先選取範圍，就只畫在範圍內。' : '沿著線條的方向拖曳，拖曳距離就是線的長度。先選取範圍，就只畫在範圍內。'));
  } else if (t === 'fig') { const f = O.fig; out.push(slider('線條寬度', 1, 200, f.sz, sv(v => { f.sz = v; }), { log: 1 }), slider('不透明度', 1, 100, f.a * 100, sv(v => { f.a = v / 100; }))); if (S.sub.fig) out.push(seg(['線條', '填滿', '線與填滿'], O.fm, sv(v => { O.fm = v; if (PL) PL.dirty = true; }))); if (S.sub.fig === 1) out.push(slider('圓角', 0, 100, f.rd || 0, sv(v => { f.rd = v; }))); if (s.ng) out.push(slider('邊數', 3, 20, f.ng || 6, sv(v => { f.ng = v; })), note('拖曳出大小，按住 Shift 就是正多邊形。')); if (!S.sub.fig || s.pl) out.push(slider('起筆', 0, 400, f.ti || 0, sv(v => { f.ti = v; if (PL) PL.dirty = true; })), slider('收筆', 0, 400, f.to || 0, sv(v => { f.to = v; if (PL) PL.dirty = true; }))); if (s.pl) out.push(note('點一下加一個節點，拖曳節點可以移動。點綠色的第一點會閉合，再點一次最後一點（或按 Enter）就完成。' + (s.pl === 2 ? '點中間的節點可以切換成尖角。' : ''))); }
  if (t === 'obj') out.push(...objCtl(s));
  if (t === 'grad' && s.gs) out.push(...gradCtl());
  if (t === 'text') out.push(slider('文字大小', 8, 400, O.fz, sv(v => { O.fz = v; }), { log: 1 }), note('在畫布上點一下輸入文字，會放在新的圖層。點放好的文字可以重新編輯，拖曳可以移動。'));
  if (t === 'ruler') {
    const R = S.ruler, V = R && R.t === 'per' ? R.v : [], re = f => v => { f(v); ovDirty = true; saveRuler(); };
    if (V.length > 1) out.push(slider('消失點距離', 20, 1000, Math.round((V[1][0] - V[0][0]) / 2 / doc.w * 100), re(v => { const m = (R.v[0][0] + R.v[1][0]) / 2, w = doc.w * v / 100; R.v[0][0] = m - w; R.v[1][0] = m + w; }), { log: 1 }));
    if (V.length > 2) out.push(slider('上下消失點', 50, 1000, Math.round(Math.abs(V[2][1] - V[0][1]) / doc.h * 100), re(v => { R.v[2][1] = R.v[0][1] + (R.v[2][1] < R.v[0][1] ? -1 : 1) * doc.h * v / 100; }), { log: 1 }), check('仰視（消失點在上方）', V[2][1] < V[0][1], re(() => { R.v[2][1] = 2 * R.v[0][1] - R.v[2][1]; })));
    if (R && R.p) out.push(h('div.grr', null, h('button', { type: 'button', onclick: () => { R.p = R.p.slice(0, -1); if (!R.p.length) noRuler(); else { [R.x, R.y] = R.p[0]; ovDirty = true; saveRuler(); } } }, '刪除上一點'), h('button', { type: 'button', onclick: noRuler }, '重新放')));
    if (R && R.t === 'crv' && (R.p ? R.p.length > 2 : !R.cl)) out.push(check('頭尾相連', !!R.cl, re(v => { if (v) R.cl = 1; else delete R.cl; })));
    const how = { crv: '點畫布放置節點，會連成平滑的曲線。拖曳節點可以調整，按住曲線拖曳可以移動整條。', fre: '直接畫一條線，放開後就變成尺規。', box: '拖曳出長方形（按住 Shift 是正方形）。拖曳中央的圓點可以移動。', ell: '拖曳出橢圓（按住 Shift 是正圓）。拖曳中央的圓點可以移動。' }[s.r];
    if (how) out.push(note(how), note('在尺規附近下筆，線條會沿著尺規走；離遠一點就是自由作畫。')); else out.push(note(s.r === 'per' ? '點畫布放置視平線，拖曳圓點調整消失點。畫線時會自動沿著最接近的方向。' : '在畫布上點一下放置尺規，拖曳圓點可以移動它。'));
    if (R) out.push(check('吸附到尺規', !R.off, () => snapRuler()), h('button', { onclick: noRuler }, '移除尺規'));
  }
  if (t === 'move') out.push(check('點畫面選取圖層', O.auto, sv(v => { O.auto = v; })), note('拖曳移動目前圖層或選取範圍。勾選後，點到哪個圖層就選取並移動它。'));
  const tip = { hand: '拖曳移動或旋轉畫布。', zoom: '點擊或左右拖曳來縮放。', eye: '點畫布取得顏色。', grad: '在畫布上拖曳漸層方向。', fill: '沿著要填滿的區域圈一圈。' }[t];
  if (!out.length && tip) out.push(note(tip));
  $('#ppan .props').replaceChildren(...out);
  sizesUI();
}
const SIZES = [1, 2, 3, 5, 8, 12, 17, 25, 40, 60, 80, 100, 150, 200, 300, 400, 600, 800];
function sizesUI() {
  const s = cur();
  $('#zpan').hidden = !s.b;
  if (s.b) $('#zpan .sizes').replaceChildren(...SIZES.map(z => { const d = clamp(z / 2, 2, 22) + 'px'; return h('button' + (Math.abs(s.b.sz - z) < .3 ? '.on' : ''), { onclick: () => { s.b.sz = z; propsUI(); saveCfg(); ovDirty = true; } }, h('i', { style: { width: d, height: d } }), String(z)); }));
}
function setSize(v) { const s = cur(); v = clamp(Math.round(v * 10) / 10, 1, 800); if (s.b) s.b.sz = v; else S.opt[penKey()] = v; }
function sizeStep(d) { const z = tipSize(); if (!z) return; setSize(d > 0 ? Math.max(z + 1, z * 1.12) : Math.min(z - 1, z / 1.12)); propsUI(); saveCfg(); ovDirty = true; }

/* ---------- 畫布上的快速控制列：粗細與不透明度 ---------- */
/* 數值直接讀寫目前的筆刷，不另外存一份；面板、快速鍵、換筆刷造成的改變由 qbSync 每幀比對 */
const QB = { el: null, rows: [], ring: null, ringT: 0, key: '', hold: null, drag: null, ...ls.get('qbar', { shut: false, side: 'left' }) };
const figLine = () => S.tool === 'fig' && !!(cur().pl || cur().ng || !(S.sub.fig > 2));
const QROW = [
  { n: '粗細', u: 'px', lo: 1, log: 1, hi: () => figLine() ? 200 : 800, has: () => isBrush(S.tool) || !!penKey() || figLine(),
    get: () => figLine() ? S.opt.fig.sz : isBrush(S.tool) ? cur().b.sz : S.opt[penKey()],
    set: v => { if (figLine()) { S.opt.fig.sz = v; if (PL) PL.dirty = true; } else setSize(v); qbRing(); },
    step: (x, d) => { // 10 以下 0.1、10～100 為 1、超過 100 為 5；跨過界線時先停在界線上
      if (d > 0) return x < 10 ? Math.min(10, x + .1) : x < 100 ? Math.min(100, x + 1) : x + 5;
      return x > 100 ? Math.max(100, x - 5) : x > 10 ? Math.max(10, x - 1) : x - .1;
    } },
  { n: '不透明度', u: '%', lo: 1, hi: () => 100, has: () => figLine() || (isBrush(S.tool) && !cur().vx && !['blur', 'smudge', 'liq', 'mix'].includes(cur().b.k)),
    get: () => Math.round((figLine() ? S.opt.fig.a : cur().a) * 100),
    set: v => { if (figLine()) { S.opt.fig.a = v / 100; if (PL) PL.dirty = true; } else cur().a = v / 100; },
    step: (x, d) => x + d }
];
const qbSave = () => ls.set('qbar', { shut: QB.shut, side: QB.side });
const qbDone = () => { propsUI(); saveCfg(); }; // 調整途中只改數值，放開後才重建面板並儲存
function qbPut(q, v) { q.set(clamp(Math.round(v * 10) / 10, q.lo, q.hi())); ovDirty = true; qbSync(); }
function qbRing() { // 在畫布中央顯示實際大小
  const d = QROW[0].get() * S.v.z, r = QB.ring;
  r.style.width = r.style.height = d + 'px'; r.hidden = false;
  clearTimeout(QB.ringT); QB.ringT = setTimeout(() => { r.hidden = true; }, 800);
}
function qbStop() { const H = QB.hold; if (!H) return; QB.hold = null; clearTimeout(H.t); qbDone(); }
function qbHold(q, d, e) { // 按下立即改一格，按住 400 毫秒後連續調整並逐漸加快
  qbStop();
  const H = QB.hold = { id: e.pointerId, t: 0, n: 0 }, go = () => { const x = q.get(); qbPut(q, q.step(x, d)); return q.get() !== x; };
  const run = () => {
    if (QB.hold !== H) return;
    for (let i = H.n++ > 45 ? 3 : 1; i; i--) if (!go()) { qbStop(); return; }
    H.t = setTimeout(run, Math.max(30, 140 * Math.pow(.9, H.n)));
  };
  go(); H.t = setTimeout(run, 400);
}
function qbRow(q) {
  const S1 = (t, d) => {
    const b = h('button', { type: 'button', 'aria-label': (d > 0 ? '增加' : '減少') + q.n }, t), inside = e => { const r = b.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
    b.addEventListener('pointerdown', e => { if (e.button) return; try { b.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } qbHold(q, d, e); });
    b.addEventListener('pointermove', e => { if (QB.hold && QB.hold.id === e.pointerId && !inside(e)) qbStop(); });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, e => { if (QB.hold && QB.hold.id === e.pointerId) qbStop(); });
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); qbPut(q, q.step(q.get(), d)); qbDone(); } });
    return b;
  };
  const less = S1('−', -1), more = S1('＋', 1), bar = h('i.qt', { tabIndex: 0, role: 'slider', 'aria-label': q.n, 'aria-valuemin': q.lo }, h('b')), num = h('input', { type: 'number', inputMode: 'decimal', min: q.lo, step: q.log ? .1 : 1, 'aria-label': q.n + '數值' });
  const at = e => {
    const r = bar.getBoundingClientRect(), v = QB.el.classList.contains('bot') ? (e.clientX - r.left - 9) / (r.width - 18) : (r.bottom - e.clientY - 9) / (r.height - 18), m = scale(q.lo, q.hi(), { log: q.log });
    qbPut(q, m.rd(m.up(clamp(v, 0, 1) * (q.log ? 1000 : q.hi() - q.lo) + (q.log ? 0 : q.lo))));
  };
  bar.addEventListener('pointerdown', e => { if (e.button || QB.drag) return; try { bar.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } QB.drag = { id: e.pointerId }; at(e); });
  bar.addEventListener('pointermove', e => { if (QB.drag && QB.drag.id === e.pointerId) at(e); });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) bar.addEventListener(k, e => { if (QB.drag && QB.drag.id === e.pointerId) { QB.drag = null; qbDone(); } });
  bar.addEventListener('keydown', e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); qbPut(q, q.step(q.get(), d)); qbDone(); });
  num.onchange = () => { const v = parseFloat(num.value); if (isFinite(v)) { qbPut(q, q.log ? v : Math.round(v)); qbDone(); } QB.key = ''; qbSync(); };
  num.onfocus = () => num.select();
  num.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') num.blur(); };
  num.onblur = () => setTimeout(qbPlace, 300); // 螢幕鍵盤收起後再重新排列
  const el = h('div.qr', { role: 'group', 'aria-label': q.n }, less, h('div.qm', null, h('small', null, q.n), bar), more, h('label.qn', null, num, h('span', null, q.u)));
  return { q, el, less, more, bar, num };
}
function qbSync() {
  if (!QB.el) return;
  const on = QROW.map(q => q.has()), v = QROW.map((q, i) => on[i] ? q.get() : 0), tool = S.tool + S.sub[S.tool], key = tool + '|' + v + '|' + on;
  if (key === QB.key) return;
  if (QB.tool !== tool) { QB.tool = tool; QB.drag = null; if (QB.hold) { clearTimeout(QB.hold.t); QB.hold = null; } } // 換了工具就停止調整，不改到別支筆
  QB.key = key;
  QB.rows.forEach((r, i) => {
    if (r.el.hidden === on[i]) { r.el.hidden = !on[i]; QB.lay = ''; }
    if (!on[i]) return;
    const q = r.q, hi = q.hi(), m = scale(q.lo, hi, { log: q.log }), x = m.rd(v[i]), f = q.log ? m.dn(v[i]) / 1000 : (v[i] - q.lo) / (hi - q.lo);
    r.bar.style.setProperty('--f', clamp(f, 0, 1)); r.bar.setAttribute('aria-valuemax', hi); r.bar.setAttribute('aria-valuenow', x); r.bar.setAttribute('aria-valuetext', x + q.u);
    r.num.max = hi; if (document.activeElement !== r.num || QB.drag || QB.hold) r.num.value = Math.round(v[i] * 10) / 10;
    r.less.setAttribute('aria-disabled', v[i] <= q.lo); r.more.setAttribute('aria-disabled', v[i] >= hi);
  });
  if (!QB.lay) qbPlace();
}
function qbPlace() { // 手機直向放底部，其他放側邊；同時告訴其他工具列要讓開多少
  const E = QB.el;
  if (!E || (document.activeElement && E.contains(document.activeElement) && document.activeElement.tagName === 'INPUT')) return; // 輸入數值時螢幕鍵盤會改變版面，先不動
  const W = view.clientWidth, H = view.clientHeight, n = QB.rows.filter(r => !r.el.hidden).length, bot = innerWidth <= 620 && H > W;
  E.hidden = !n; QB.lay = 'ok';
  E.className = (QB.shut ? 'shut ' : '') + (bot ? 'bot' : 'side ' + QB.side + (n > 1 && H < 600 ? ' two' : ''));
  QB.fold.setAttribute('aria-label', QB.shut ? '展開粗細與不透明度' : '收合粗細與不透明度'); QB.fold.title = QB.fold.getAttribute('aria-label'); QB.fold.setAttribute('aria-expanded', !QB.shut);
  QB.swap.setAttribute('aria-label', QB.side === 'left' ? '移到右側' : '移到左側'); QB.swap.title = QB.swap.getAttribute('aria-label');
  const in_ = QB.in = { l: 0, r: 0, b: 0 };
  if (n) { if (bot) in_.b = E.offsetHeight + 8; else in_[QB.side === 'left' ? 'l' : 'r'] = E.offsetWidth + 8; }
  for (const k in in_) view.style.setProperty('--q' + k, in_[k] + 'px');
}
function qbBuild() {
  QB.rows = QROW.map(qbRow);
  QB.fold = h('button.qf', { type: 'button', svg: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 5.500v5M9 13.500v5', onclick: () => { QB.shut = !QB.shut; qbSave(); qbPlace(); } });
  QB.swap = h('button.qs', { type: 'button', svg: 'M4 9h14l-3.500-3.500M20 15H6l3.500 3.500', onclick: () => { QB.side = QB.side === 'left' ? 'right' : 'left'; qbSave(); qbPlace(); } });
  QB.el = h('div', { id: 'qbar', role: 'toolbar', 'aria-label': '粗細與不透明度' }, h('div.qh', null, QB.fold, QB.swap), QB.rows.map(r => r.el));
  QB.ring = h('div', { id: 'qring', hidden: true });
  for (const k of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'dblclick']) QB.el.addEventListener(k, e => e.stopPropagation()); // 不傳到畫布：不會畫出筆跡，也不會縮放
  QB.el.addEventListener('pointerenter', () => { hover = null; ovDirty = true; });
  QB.el.addEventListener('mousedown', e => { if (e.target.tagName !== 'INPUT') { e.preventDefault(); if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur(); } }); // 不搶走鍵盤焦點，空白鍵仍是移動畫布
  QB.el.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', qbStop); document.addEventListener('visibilitychange', () => { if (document.hidden) qbStop(); });
  view.append(QB.ring, QB.el);
  new ResizeObserver(qbPlace).observe(view);
  qbSync(); qbPlace();
}

/* ---------- 顏色 ---------- */
let hsv = [0, 0, 0], hc = [];
const RING = 184, SQ = { a: 45, n: 94 };
function setColor(c, from) {
  if (S.ci === 2) S.ci = 0;
  S.col[S.ci] = c;
  if (from) takeHsv(c);
  colorUI(); saveCfg();
}
function takeHsv(c) { const n = rgb2hsv(...hex2rgb(c)); if (!n[1]) n[0] = hsv[0]; hsv = n; }
function useColor(i) { S.ci = i; if (i < 2) takeHsv(S.col[i]); colorUI(); }
function colorUI() {
  $('.sw .c0').style.background = S.col[0]; $('.sw .c1').style.background = S.col[1];
  ['.c0', '.c1', '.ct'].forEach((q, i) => $('.sw ' + q).classList.toggle('on', S.ci === i));
  const c = S.ci === 2 ? S.col[0] : S.col[S.ci], x = $('#wheel').getContext('2d'), m = RING / 2, { a, n } = SQ, hue = `hsl(${hsv[0]} 100% 50%)`;
  $('.hex i').style.background = S.ci === 2 ? 'transparent' : c;
  if (document.activeElement !== $('.hex input')) $('.hex input').value = c;
  x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, RING, RING);
  const g = x.createConicGradient(0, m, m), s = x.createLinearGradient(a, 0, a + n, 0), v = x.createLinearGradient(0, a, 0, a + n);
  for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, `hsl(${i * 30} 100% 50%)`);
  x.lineWidth = 15; x.strokeStyle = g; x.beginPath(); x.arc(m, m, 82, 0, 7); x.stroke();
  s.addColorStop(0, '#fff'); s.addColorStop(1, hue); v.addColorStop(0, '#00000000'); v.addColorStop(1, '#000');
  x.fillStyle = s; x.fillRect(a, a, n, n); x.fillStyle = v; x.fillRect(a, a, n, n);
  const dot = (px, py) => { x.beginPath(); x.arc(px, py, 5.5, 0, 7); x.lineWidth = 3; x.strokeStyle = '#000'; x.stroke(); x.lineWidth = 1.6; x.strokeStyle = '#fff'; x.stroke(); }, r = hsv[0] * Math.PI / 180;
  dot(m + Math.cos(r) * 82, m + Math.sin(r) * 82); dot(a + hsv[1] * n, a + (1 - hsv[2]) * n);
  mixUI(c);
}
/* 中間色：四角放顏色，中間是它們混合的結果。近似色：以目前的顏色為中心，往兩個方向慢慢變化 */
const MX = { t: 0, c: ['#fff1e6', '#d98468', '#7cbcec', '#46307c'], x: 0, y: 2, r: 50, h: 0, base: '', pick: '', at: null }, MIX = { n: 9, m: 7, y: 34, h: 116, cw: 40, ch: 28 }, NEAR = { n: 9, m: 9, y: 0, h: 150 }, AXES = ['色相', '彩度', '明度'];
function mixAt(u, v) { const q = MX.c.map(hex2rgb), w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v]; return rgb2hex(...[0, 1, 2].map(k => q.reduce((n, c, i) => n + c[k] * w[i], 0))); }
function nearAt(u, v) { // u、v 為 -1～1，0 是原本的顏色
  const c = rgb2hsv(...hex2rgb(MX.base)), to = (p, t) => t > 0 ? p + (1 - p) * t : p * (1 + t);
  if (!c[1]) c[0] = MX.h; // 灰色沒有色相，沿用設定中心時的色相
  for (const [ax, d] of [[MX.x, u], [MX.y, v]]) {
    const t = d * MX.r / 100;
    if (ax === 0) c[0] = (c[0] + t * 180 + 360) % 360;
    else if (ax === 1) c[1] = to(c[1], t);
    else { c[2] = to(c[2], t); if (t > 0) c[1] *= 1 - t * .7; } // 變亮時也稍微變淡，純色才有得選
  }
  return rgb2hex(...hsv2rgb(...c));
}
const mixCell = (i, j) => MX.t === 1 ? mixAt(i / (MIX.n - 1), j / (MIX.m - 1)) : i === 4 && j === 4 ? MX.base : nearAt(i / 4 - 1, 1 - j / 4);
function mixUI(c) {
  if (c !== MX.pick) { MX.base = c; MX.h = hsv[0]; MX.pick = ''; MX.at = null; } // 從別的地方換了顏色，才更新中心
  if (!MX.t) return;
  const cv = $('#mixc'), G = MX.t === 1 ? MIX : NEAR, x = cv.getContext('2d'), w = RING / G.n, k = G.h / G.m, H = MX.t === 1 ? RING : NEAR.h;
  if (cv.height !== H * 2) cv.height = H * 2;
  x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, RING, H);
  for (let j = 0; j < G.m; j++) for (let i = 0; i < G.n; i++) { x.fillStyle = mixCell(i, j); const a = Math.round(i * w * 2) / 2, b = Math.round(j * k * 2) / 2; x.fillRect(a, G.y + b, Math.round((i + 1) * w * 2) / 2 - a, Math.round((j + 1) * k * 2) / 2 - b); }
  if (MX.t === 1) {
    MX.c.forEach((q, i) => { const a = i % 2 ? RING - G.cw : 0, b = i > 1 ? RING - G.ch : 0; x.fillStyle = q; x.fillRect(a, b, G.cw, G.ch); x.strokeStyle = '#6b6e76'; x.lineWidth = 1; x.strokeRect(a + .5, b + .5, G.cw - 1, G.ch - 1); });
    x.fillStyle = '#9a9da8'; x.font = '11px "Noto Sans TC","Microsoft JhengHei UI",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('點四角放入', RING / 2, 8); x.fillText('目前的顏色', RING / 2, 21); x.textAlign = 'start';
  }
  const p = MX.at || (MX.t === 2 ? [4, 4] : null);
  if (p) for (const [q, o] of [['#000', 1], ['#fff', 2]]) { x.strokeStyle = q; x.lineWidth = 1.2; x.strokeRect(p[0] * w + o, G.y + p[1] * k + o, w - o * 2, k - o * 2); }
}
const mixSave = () => ls.set('mix', { t: MX.t, c: MX.c, x: MX.x, y: MX.y, r: MX.r });
function mixTab(t) { MX.t = t; MX.at = null; if (MX.pick) { MX.base = S.col[S.ci === 2 ? 0 : S.ci]; MX.h = hsv[0]; MX.pick = ''; } $('#kpan').dataset.t = t; document.querySelectorAll('#kpan .ktab').forEach((b, i) => b.classList.toggle('on', i === t)); mixSave(); colorUI(); }
function mixInit(cv) {
  const o = ls.get('mix', {});
  if (Array.isArray(o.c) && o.c.length === 4 && o.c.every(isColor)) MX.c = o.c;
  for (const [k, hi] of [['t', 2], ['x', 2], ['y', 2], ['r', 100]]) if (Number.isInteger(o[k]) && o[k] >= 0 && o[k] <= hi) MX[k] = o[k];
  let on = false;
  const pos = e => { const r = cv.getBoundingClientRect(), k = RING / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
  const pick = e => { const G = MX.t === 1 ? MIX : NEAR, [x, y] = pos(e), i = clamp(Math.floor(x / RING * G.n), 0, G.n - 1), j = clamp(Math.floor((y - G.y) / G.h * G.m), 0, G.m - 1), c = mixCell(i, j); MX.at = [i, j]; MX.pick = c; setColor(c, true); };
  cv.onpointerdown = e => {
    e.preventDefault();
    const [x, y] = pos(e);
    if (MX.t === 1 && (y < MIX.y - 3 || y > MIX.y + MIX.h + 3)) {
      const i = (x < MIX.cw + 6 ? 0 : x > RING - MIX.cw - 6 ? 1 : -9) + (y > RING / 2 ? 2 : 0);
      if (i >= 0) { MX.c[i] = S.col[S.ci === 2 ? 0 : S.ci]; mixSave(); MX.at = null; colorUI(); }
      return;
    }
    try { cv.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
    on = true; pick(e);
  };
  cv.onpointermove = e => { if (on) pick(e); }; cv.onpointerup = cv.onpointercancel = () => { on = false; };
}
function mixCtl() { // 近似色的兩個方向與變化幅度
  const ax = (n, k) => h('select', { title: n, 'aria-label': n, onchange: e => { const o = k === 'x' ? 'y' : 'x', v = +e.target.value; if (MX[o] === v) MX[o] = MX[k]; MX[k] = v; mixSave(); MX.at = null; $('.mixr').replaceWith(mixCtl()); mixUI(MX.pick); } }, AXES.map((a, i) => h('option', { value: i, selected: i === MX[k] }, (k === 'x' ? '↔ ' : '↕ ') + a)));
  return h('div.mixr', null, ax('左右方向', 'x'), ax('上下方向', 'y'), h('input', { type: 'range', min: 10, max: 100, value: MX.r, title: '變化幅度', 'aria-label': '變化幅度', oninput: e => { MX.r = +e.target.value; mixSave(); MX.at = null; mixUI(MX.pick); } }));
}
const PAL = ['#ffffff', '#e4e4e8', '#c2c4cc', '#9a9da8', '#6f7280', '#4b4d59', '#2f303a', '#1d1d24', '#5a3825', '#8a5a3a', '#b98a60', '#e0bc92', '#fff1e6', '#ffe0cc', '#fbc9ae', '#f0a98a', '#d98468', '#b8604c', '#8c3f38', '#5c2830', '#f7b8c4', '#ee7f98', '#d94a6c', '#a82a50', '#ffd9a0', '#ffb84d', '#f58a2c', '#d95f1e', '#fff2a8', '#ffdf4d', '#e6b422', '#a67c12', '#dcf0b0', '#a9d468', '#6aa84a', '#38703c', '#bfeadf', '#6cc9b8', '#2f9488', '#1d5f62', '#c4e4fa', '#7cbcec', '#3f86cf', '#2a5496', '#dccdf5', '#a98be0', '#7552b8', '#46307c'];
function palUI() { const b = c => h('button', { style: { background: c }, title: c, 'aria-label': c, onclick: () => setColor(c, true) }); $('.pal.a').replaceChildren(...PAL.map(b)); $('.pal.h').replaceChildren(...hc.map(b)); }
function histColor(c) { if (!c || hc[0] === c) return; hc = [c, ...hc.filter(x => x !== c)].slice(0, 12); ls.set('hc', hc); palUI(); }

/* ---------- 圖層面板 ---------- */
const EYE = 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.500 12 18.500 2.5 12 2.5 12M12 9.3a2.7 2.7 0 1 0 0 5.400 2.7 2.7 0 0 0 0-5.400';
const LB = [['cl', '用下一圖層剪裁', 'M9 4h11v9H9zM4 9v11h11v-4M4 9h2'], ['al', '鎖定透明像素', 'M4 4h8v8H4zM12 12h8v8h-8zM12 4h8v8M4 12v8h8'], ['rf', '設為參照圖層（填充用）', 'M12 3l2 6h6l-5 4 2 7-5-4-5 4 2-7-5-4h6z'], ['dr', '設為底稿（不匯出）', 'M5 19l3-1L18.5 7.5l-2-2L6 16zM4 21.500h16'], ['lk', '鎖定圖層', 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3']];
let layTimer = 0, layDrag = false;
function layersUI() { if (!layTimer) layTimer = requestAnimationFrame(() => { layTimer = 0; drawLayers(); }); }
function setTone(i, v) { const l = layerOf(S.lay); if (!l || !l.m.tn) return; const tn = l.m.tn.slice(); tn[i] = v; S.opt.tn = tn; saveCfg(); editPicked({ tn }); }
function showLayer(l) { // 展開所在的資料夾並捲到看得見的地方
  doc.tree();
  for (let p = l.up; p; p = p.up) folded.delete(p.id);
  layersUI();
  requestAnimationFrame(() => { const r = [...document.querySelectorAll('#layers .lay')].find(k => k.dataset.id === l.id); if (r) r.scrollIntoView({ block: 'nearest' }); });
}
function drawLayers() {
  if (!doc || layDrag) return;
  pickTop();
  const l = layerOf(S.lay), P = $('.lprop'), box = $('#layers'), top = box.scrollTop;
  if (!l) return;
  if (P.dataset.l !== S.lay || !P.contains(document.activeElement)) {
    P.dataset.l = S.lay;
    P.replaceChildren(
      l.m.aj ? h('button.ajb', { type: 'button', onclick: () => adjDlg(0, layerOf(S.lay)) }, '調整「' + FILTERS[l.m.aj.k].n + '」…') : h('div.r', null, h('select', { 'aria-label': '合成模式', onchange: e => { const v = e.target.value; e.target.blur(); editPicked({ b: v }); } }, (l.m.fo ? [['pass', '通過'], ...BLENDS] : BLENDS).map(b => h('option', { value: b[0], selected: l.m.b === b[0] }, b[1])))),
      slider('不透明度', 0, 100, Math.round(l.m.a * 100), v => editPicked({ a: v / 100 })),
      h('div.lbt', null, LB.filter(b => !l.m.fo || b[0] !== 'al').map(([k, n, ic]) => h('button' + (l.m[k] ? '.on' : ''), { title: n, 'aria-label': n, svg: ic, onclick: e => { e.currentTarget.blur(); togg(k); } })),
        l.m.aj ? null : h('button' + (l.m.ef ? '.on' : ''), { title: '邊界效果（在內容外圍加外框，不改變原圖；資料夾也可以用）', 'aria-label': '邊界效果', svg: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9', onclick: e => { e.currentTarget.blur(); toggleEdge(); } }),
        l.m.fo || l.m.aj ? null : [h('button' + (l.m.lc ? '.on' : ''), { title: '圖層顏色（草稿變色，不改變原圖）', 'aria-label': '圖層顏色', svg: 'M4 4h16v16H4zM4 14l10-10M4 20 20 4M10 20 20 10', onclick: e => { e.currentTarget.blur(); toggleTint(); } }),
          h('button' + (l.m.tn ? '.on' : ''), { title: '網點（越深的地方點越大，不改變原圖）', 'aria-label': '網點', svg: 'M5 5h.01M12 5h.01M19 5h.01M5 12h.01M12 12h.01M19 12h.01M5 19h.01M12 19h.01M19 19h.01', onclick: e => { e.currentTarget.blur(); toggleTone(); } }),
          l.m.lc ? h('input.lcc', { type: 'color', value: l.m.lc, title: '選擇圖層顏色', 'aria-label': '選擇圖層顏色', oninput: e => { S.opt.lc = e.target.value; saveCfg(); editMeta(l.id, { lc: e.target.value }); } }) : null]),
      ...(l.m.ef ? [slider('外框粗細', 1, 60, l.m.ef[0], v => setEdge(0, v)), h('label.efc', null, h('span', null, '外框顏色'), h('input', { type: 'color', value: l.m.ef[1], 'aria-label': '外框顏色', oninput: e => setEdge(1, e.target.value) }))] : []),
      ...(l.m.tn ? [slider('網點間距', 3, 60, l.m.tn[0], v => setTone(0, v), { step: .5 }), slider('網點角度', 0, 90, l.m.tn[1], v => setTone(1, v))] : []));
  }
  const ms = multi();
  box.replaceChildren(...layRows().map(k => {
    const cv = k.m.fo ? h('span.fi' + (folded.has(k.id) ? '.shut' : ''), { title: '點一下收合或展開，拖曳可調整順序', svg: 'M9 10l3 3 3-3M3 19V5h6l2 2.500h10V19z' }) : k.m.aj ? h('span.fi.aj', { title: '色調補償圖層：點兩下調整，拖曳可調整順序', svg: 'M12 3.500a8.500 8.500 0 1 0 0 17zM12 3.500a8.500 8.500 0 0 1 0 17M12 8h7M12 12h8.500M12 16h7' }) : h('canvas', { width: 80, height: 64, title: '拖曳可調整順序' }), info = [Math.round(k.m.a * 100) + '% ' + (k.m.aj ? '色調補償' : k.m.b === 'pass' ? '通過' : BLENDS.find(b => b[0] === k.m.b)[1]), k.m.lk && '鎖定', k.m.al && '透明鎖', k.m.rf && '參照', k.m.dr && '底稿', k.m.ef && '外框', k.m.lc && '圖層顏色', k.m.tn && '網點'].filter(Boolean).join('・');
    const mc = k.mask ? h('canvas.mc' + (k.id === S.lay && (S.mk || k.m.aj) ? '.on' : '') + (k.mask.m.v ? '' : '.off'), { width: 80, height: 64, title: '圖層蒙版：點一下編輯。畫＝顯示，擦＝隱藏', onclick: e => { e.stopPropagation(); S.lay = k.id; S.mk = true; layersUI(); propsUI(); } }) : null;
    if (mc) thumb(k.mask, mc);
    const row = h('div.lay' + (mc ? '.hm' : '') + (k.id === S.lay ? '.on' : ms.includes(k.id) ? '.ms' : '') + (k.m.cl ? '.clip' : ''), { onclick: e => { if (e.ctrlKey || e.metaKey) { pickMulti(k.id); return; } if (e.shiftKey) { pickMulti(k.id, layRows().map(q => q.id)); return; } if (ms.length) setMulti([]); if (S.lay === k.id && !S.mk) return; S.mk = false; S.lay = k.id; presAt = 0; sendPres(); layersUI(); }, ondblclick: () => k.m.aj ? adjDlg(0, k) : renameDlg(k.id) },
      h('button' + (k.m.v ? '' : '.off'), { title: '顯示／隱藏', 'aria-label': '顯示／隱藏', svg: EYE, onclick: e => { e.stopPropagation(); editMeta(k.id, { v: k.m.v ? 0 : 1 }); } }),
      h('button.ck' + (k.id === S.lay || ms.includes(k.id) ? '.on' : ''), { title: '多選圖層（可一起移動、變形、合併、刪除）', 'aria-label': '選取圖層 ' + k.m.n, onclick: e => { e.stopPropagation(); pickMulti(k.id); } }, h('i')), cv, mc,
      h('div', null, h('b', null, k.m.n), h('small', null, info)),
      h('span.who', null, [...peers.values()].filter(p => p.l === k.id).map(p => h('i', { style: { background: p.c }, title: p.n }))));
    row.dataset.id = k.id;
    if (k.d) row.style.paddingLeft = Math.min(k.d, 6) * 14 + 'px';
    cv.onpointerdown = e => dragLayer(e, k.id);
    if (!k.m.fo && !k.m.aj) thumb(k, cv);
    return row;
  }));
  box.scrollTop = top;
}
const folded = new Set(ls.get('fold', []));
const layRows = () => doc.order().reverse().filter(l => { for (let p = l.up; p; p = p.up) if (folded.has(p.id)) return false; return true; });
function fold(id) { if (!folded.delete(id)) folded.add(id); ls.set('fold', [...folded].slice(-200)); layersUI(); }
function thumb(l, cv) { cv.of = l; cv.rev = l.rev; // 縮圖放在記憶體（willReadFrequently）：放顯示卡的話，每次都要先把整張圖層搬過去
  const c = cv.getContext('2d', { willReadFrequently: true }), k = Math.min(80 / doc.w, 64 / doc.h); c.clearRect(0, 0, 80, 64); c.drawImage(l.cv, (80 - doc.w * k) / 2, (64 - doc.h * k) / 2, doc.w * k, doc.h * k); if (l.m.lc) tintOn(c, l.m.lc, { x: 0, y: 0, w: 80, h: 64 }, () => c.drawImage(l.cv, (80 - doc.w * k) / 2, (64 - doc.h * k) / 2, doc.w * k, doc.h * k)); }
function thumbs() { // 只重畫內容有變的圖層
  const up = (l, cv) => { if (cv.of !== l || cv.rev !== l.rev) thumb(l, cv); };
  document.querySelectorAll('.lay').forEach(r => { const l = doc.layers.get(r.dataset.id); if (l && l.m && !l.m.fo && !l.m.aj) up(l, r.querySelector('canvas:not(.mc)')); if (l && l.mask && r.querySelector('.mc')) up(l.mask, r.querySelector('.mc')); });
}
function dragLayer(e, id) {
  const el = e.currentTarget, rows = [...document.querySelectorAll('.lay')], self = doc.layer(id), kin = self.m.fo ? inside(id).map(l => l.id) : [], rs = rows.filter(r => r.dataset.id !== id && !kin.includes(r.dataset.id)), y0 = e.clientY;
  let to = -1;
  e.preventDefault();
  el.setPointerCapture(e.pointerId); layDrag = true;
  el.onpointermove = v => {
    if (Math.abs(v.clientY - y0) < 6 && to < 0) return;
    to = rs.findIndex(r => { const b = r.getBoundingClientRect(); return v.clientY < b.top + b.height / 2; });
    if (to < 0) to = rs.length;
    rows.forEach(r => r.classList.remove('drop', 'dropb')); if (rs[to]) rs[to].classList.add('drop'); else if (rs[to - 1]) rs[to - 1].classList.add('dropb');
  };
  el.onpointerup = el.onpointercancel = v => { layDrag = false; el.onpointermove = null; if (to >= 0 && v.type === 'pointerup') { doc.tree(); moveOrder(id, to, rs.map(r => doc.layer(r.dataset.id)), i => folded.has(i)); } else if (self.m.fo && v.type === 'pointerup') fold(id); layersUI(); };
}

/* ---------- 導航器 ---------- */
function navBox() { const c = $('#nav'), w = c.clientWidth, H = c.clientHeight, k = Math.min((w - 12) / doc.w, (H - 12) / doc.h); return { c, w, H, k, x: (w - doc.w * k) / 2, y: (H - doc.h * k) / 2 }; }
function drawNav() {
  const b = navBox(), d = devicePixelRatio || 1;
  if (!b.w) return;
  if (b.c.width !== Math.round(b.w * d)) { b.c.width = Math.round(b.w * d); b.c.height = Math.round(b.H * d); }
  const x = b.c.getContext('2d');
  x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, b.w, b.H);
  x.imageSmoothingQuality = 'medium'; x.drawImage(doc.show || doc.comp, b.x, b.y, doc.w * b.k, doc.h * b.k);
  x.strokeStyle = '#e05a5a'; x.lineWidth = 1.5; x.beginPath();
  for (const p of [[0, 0], [viewW, 0], [viewW, viewH], [0, viewH]]) { const q = toDoc(...p); x.lineTo(b.x + q[0] * b.k, b.y + q[1] * b.k); }
  x.closePath(); x.stroke();
}
function navUI() {
  const z = $('#nz'), r = $('#nr'), dg = Math.round(S.v.r * 180 / Math.PI);
  if (!z) return;
  z.value = Math.log(S.v.z); z.nextSibling.textContent = Math.round(S.v.z * 100) + '%'; r.value = dg; r.nextSibling.textContent = dg + '°';
  for (const e of [z, r]) e.style.setProperty('--f', (e.value - e.min) / (e.max - e.min) * 100 + '%');
}

/* ---------- 聊天與名單 ---------- */
function sys(t) { const c = $('#chat'); c.append(h('p.sys', null, t)); c.scrollTop = 1e9; }
function chatUI() {
  const c = $('#chat');
  c.replaceChildren(...[...chat.values()].sort((a, b) => a.t - b.t).slice(-300).map(m => h('p', null, h('b', { style: { color: m.c } }, m.n), '：', chatBody(m.m), h('time', null, new Date(m.t).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })))));
  if (!chat.size) c.append(h('p.sys', null, '邀請朋友進來，一邊畫一邊聊天。'));
  c.scrollTop = 1e9;
}
const chatBody = m => { // 聊天裡的筆刷代碼顯示成可以點的筆刷
  const a = /^CHB1\.[\w-]+$/.test(m) ? unpackSubs(m) : [];
  return a.length ? h('button.bcb', { type: 'button', title: '加入這個筆刷', onclick: () => addSubs(a) }, ...a.slice(0, 1).map(subCard), h('small', null, '點一下加入我的筆刷')) : m;
};
function say(i) { const m = i.value.trim(); if (m) { sayText(m); i.value = ''; } }
function sayText(m) {
  const q = { i: SESS + '.c' + (++S.seq), t: tick(), n: S.me.n || '訪客', c: S.me.c, m: chatCut(m) };
  takeChat(q); chatUI();
  if (net) net.send({ t: 'c', m: q });
}
let faceKey = '';
function facesUI() {
  for (const p of peers.values()) if (!p.hi && p.at) { p.hi = 1; sys(p.n + ' 加入了茶繪'); }
  const key = JSON.stringify([S.me, [...peers].map(([k, p]) => [k, p.n, p.c, p.l])]);
  if (peers.size) conn('ok', (peers.size + 1) + ' 人茶繪中'); else if ($('#conn').className === 'ok') conn('ok', '等待朋友加入');
  if (key === faceKey) return;
  faceKey = key;
  const f = (p, k) => h('button.face', { style: { background: p.c }, title: p.n + (k ? '：點一下前往游標位置' : '（你）'), onclick: () => { if (!k) { meDlg(); return; } const q = peers.get(k); if (q && typeof q.x === 'number') setView({ x: q.x, y: q.y }); } }, [...p.n][0]);
  $('#faces').replaceChildren(f({ n: S.me.n || '我', c: S.me.c }), ...[...peers].slice(0, 9).map(([k, p]) => f(p, k)));
  $('#cpan header em').textContent = peers.size ? (peers.size + 1) + ' 人' : '';
  layersUI();
}
function roomUI() { $('#title').textContent = `${room.n}（${doc.w} × ${doc.h}）`; document.title = room.n + ' — 茶繪間'; }
function loading(t, k) { const l = $('#load'); l.hidden = !t; if (t) { l.querySelector('p').textContent = t; l.querySelector('b').style.width = (k || 0) * 100 + '%'; } }

/* ---------- 建立介面 ---------- */
function build() {
  $('#menus').append(...Object.keys(MENUS).map(n => { const b = h('button', { onclick: () => pop && pop.n === n ? closePop() : openMenu(n, b), onpointerenter: e => { if (pop && pop.n !== n && e.pointerType === 'mouse') openMenu(n, b); } }, n); return b; }));
  $('#invite').onclick = inviteDlg;
  const drawer = (n, ic, a, b) => h('button.pk', { title: n, 'aria-label': n, svg: ic, onclick: () => { $(a).classList.toggle('show'); $(b).classList.remove('show'); navDirty = true; } });
  $('#cmd').append(drawer('筆刷與顏色面板', 'M4 4h16v16H4zM10 4v16', '#left', '#right'), drawer('圖層與聊天面板', 'M4 4h16v16H4zM14 4v16', '#right', '#left'),
    ...CMD.map(c => c ? h('button', { id: 'c-' + c[0], title: c[1], 'aria-label': c[1], svg: c[2], onclick: c[3] }) : h('hr')),
    h('input', { type: 'file', id: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) importImage(f); } }),
    h('input', { type: 'file', id: 'psdf', accept: '.psd,image/vnd.adobe.photoshop,image/x-photoshop', hidden: true, onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) openPSD(f); } }));
  $('#tools').append(...TOOLS.map(t => { const b = h('button', { title: `${t.n}（${t.k.toUpperCase()}）`, 'aria-label': t.n, svg: t.ic, onclick: () => setTool(t.id) }); b.dataset.t = t.id; return b; }),
    h('div.sw', null, h('i.c0', { title: '主要顏色', onclick: () => useColor(0) }), h('i.c1', { title: '輔助顏色', onclick: () => useColor(1) }), h('i.ct', { title: '透明色', onclick: () => useColor(2) })));
  const mixc = h('canvas', { id: 'mixc', width: RING * 2, height: RING * 2, 'aria-label': '色盤' });
  mixInit(mixc);
  const wheel = h('canvas', { id: 'wheel', width: RING * 2, height: RING * 2 }), hex = h('input', { type: 'text', maxLength: 7, 'aria-label': '色碼', onchange: e => { let v = e.target.value.trim().toLowerCase(); if (v[0] !== '#') v = '#' + v; if (isColor(v)) setColor(v, true); else colorUI(); } });
  $('#left').append(
    panel('span', '輔助工具', h('div.subs'), h('div.lbt.sbt', null, [
      ['複製輔助工具', 'M8 8h12v12H8zM4 16V4h12M14 11v6M11 14h6', subCopy], ['變更名稱', 'M4 20h16M6 16l1-4 8-8 3 3-8 8z', subRename, 1], ['分享與匯入筆刷', 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7', () => subShare()], ['輔助工具詳細', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5', detailDlg], ['重設這個筆刷', 'M5 5v5h5M5.500 10a7.500 7.500 0 1 1-.5 5', subReset], ['刪除輔助工具', 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13', subDelete, 1]
    ].map(b => { const e = h('button', { title: b[0], 'aria-label': b[0], svg: b[1], onclick: b[2] }); if (b[3]) e.dataset.c = 1; return e; }))), panel('ppan', '工具屬性', h('div.props')), panel('zpan', '筆刷尺寸', h('div.sizes')),
    panel('kpan', ['色環', '中間色', '近似色'].map((n, i) => h('button.ktab', { type: 'button', onclick: e => { const p = $('#kpan'); if (!p.classList.contains('shut')) e.stopPropagation(); mixTab(i); } }, n)), wheel, mixc, mixCtl(), h('div.hex', null, h('i'), hex)), panel('qpan', '色票與歷史紀錄', h('div.pal.h', { style: { paddingTop: '6px' } }), h('div.pal.a')));
  let wm = 0;
  const at = e => { const r = wheel.getBoundingClientRect(), k = RING / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
  const wv = e => {
    const [x, y] = at(e);
    if (wm === 1) hsv[0] = (Math.atan2(y - RING / 2, x - RING / 2) * 180 / Math.PI + 360) % 360; else { hsv[1] = clamp((x - SQ.a) / SQ.n, 0, 1); hsv[2] = clamp(1 - (y - SQ.a) / SQ.n, 0, 1); }
    setColor(rgb2hex(...hsv2rgb(...hsv)));
  };
  wheel.onpointerdown = e => { const [x, y] = at(e); wheel.setPointerCapture(e.pointerId); wm = Math.hypot(x - RING / 2, y - RING / 2) > 70 ? 1 : 2; wv(e); };
  wheel.onpointermove = e => { if (wm) wv(e); }; wheel.onpointerup = wheel.onpointercancel = () => { wm = 0; };
  const nav = h('canvas', { id: 'nav' }), go = e => { const r = nav.getBoundingClientRect(), b = navBox(); setView({ x: (e.clientX - r.left - b.x) / b.k, y: (e.clientY - r.top - b.y) / b.k }); };
  nav.onpointerdown = e => { nav.setPointerCapture(e.pointerId); go(e); }; nav.onpointermove = e => { if (e.buttons) go(e); };
  const ib = (n, ic, f) => h('button', { title: n, 'aria-label': n, svg: ic, onclick: f }), rg = (id, n, lo, hi, st, f) => [h('input', { id, type: 'range', min: lo, max: hi, step: st, 'aria-label': n, oninput: e => f(+e.target.value) }), h('span')];
  const inp = h('input', { type: 'text', maxLength: 500, placeholder: '說點什麼…', 'aria-label': '聊天訊息', onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); say(inp); } } });
  $('#right').append(
    panel('npan', '導航器', nav, h('div.navb', null, rg('nz', '縮放', Math.log(.04), Math.log(32), .01, v => setView({ z: Math.exp(v) })), rg('nr', '旋轉', -180, 180, 1, v => setView({ r: v * Math.PI / 180 })))),
    panel('lpan', '圖層', h('div.lprop'), h('div.lbt', { style: { padding: '0 6px 5px' } }, ib('新增圖層', 'M5 3h9l5 5v13H5zM12 10v7M8.5 13.5h7', () => addLayer()), ib('新增圖層資料夾', 'M3 19V5h6l2 2.500h10V19zM12 10.500v6M9 13.500h6', () => addFolder()), ib('新增色調補償圖層', 'M12 3.500a8.500 8.500 0 1 0 0 17zM12 3.500a8.500 8.500 0 0 1 0 17M12 8h7M12 12h8.500M12 16h7', adjPick), ib('建立圖層蒙版', 'M4 5h16v14H4zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7', () => addMask()), ib('複製圖層', 'M8 8h12v12H8zM4 16V4h12', dupLayer), ib('與下方圖層合併', 'M5 4h14v6H5zM12 12v7M9 16.500l3 3 3-3', mergeDown), ib('刪除圖層', 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13', delLayer)), h('div', { id: 'layers' })),
    panel('hpan', '步驟記錄', h('div', { id: 'hist' })),
    panel('cpan', '茶繪聊天', h('div', { id: 'chat' }), h('div.say', null, inp, h('button', { onclick: () => say(inp) }, '送出'))));
  $('#status').append(h('span'), h('span'));
  hc = ls.get('hc', []).filter(isColor);
  takeHsv(S.col[0]);
  palUI(); mixTab(MX.t); setTool(S.tool); facesUI();
}

/* ---------- 快速鍵 ---------- */
/* ---------- 參考圖視窗：只存在自己的裝置，不會傳給一起畫的人 ---------- */
const REFROOM = '~ref', REFMAX = 12, REFPX = 2400;
const ref = { box: null, list: null, i: 0, img: null, z: 1, x: 0, y: 0, fit: true, flip: false, raf: 0, seq: 0, pts: new Map(), ...ls.get('ref', { on: false, pan: false, l: 12, t: 12, w: 260, h: 250 }) };
const refSave = () => ls.set('ref', { on: ref.on, pan: ref.pan, l: ref.l, t: ref.t, w: ref.w, h: ref.h, i: ref.i });
function refPlace() { // 視窗不會超出畫布區
  if (!ref.box || !ref.on || !view.clientWidth) return;
  const W = view.clientWidth, H = view.clientHeight, w = clamp(ref.w, 170, Math.max(170, W - 8)), H2 = clamp(ref.h, 150, Math.max(150, H - 8));
  Object.assign(ref.box.style, { width: w + 'px', height: H2 + 'px', left: clamp(ref.l, 0, Math.max(0, W - w)) + 'px', top: clamp(ref.t, 0, Math.max(0, H - H2)) + 'px' });
  refDraw();
}
const refFit = (cw, ch) => Math.min(cw / ref.img.width, ch / ref.img.height);
function refDraw() {
  if (!ref.raf) ref.raf = requestAnimationFrame(() => {
    ref.raf = 0;
    const c = ref.box && $('#ref canvas');
    if (!c || !ref.on || !c.clientWidth) return;
    const k = devicePixelRatio || 1, w = c.clientWidth, H = c.clientHeight, x = c.getContext('2d');
    if (c.width !== Math.round(w * k) || c.height !== Math.round(H * k)) { c.width = Math.round(w * k); c.height = Math.round(H * k); }
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height);
    if (!ref.img) return;
    const f = refFit(w, H);
    if (ref.fit) { ref.z = f; ref.x = ref.y = 0; }
    ref.z = clamp(ref.z, Math.min(f, 1) * .5, Math.max(f, 1) * 16);
    const mx = Math.max(0, (ref.img.width * ref.z + w) / 2 - 30), my = Math.max(0, (ref.img.height * ref.z + H) / 2 - 30);
    ref.x = clamp(ref.x, -mx, mx); ref.y = clamp(ref.y, -my, my);
    x.setTransform(k * ref.z * (ref.flip ? -1 : 1), 0, 0, k * ref.z, k * (w / 2 + ref.x), k * (H / 2 + ref.y));
    x.imageSmoothingEnabled = ref.z < 3; x.imageSmoothingQuality = 'high';
    x.drawImage(ref.img, -ref.img.width / 2, -ref.img.height / 2);
  });
}
function refZoom(k, px, py) { // px、py：相對視窗中心的固定點
  if (!ref.img) return;
  const f = refFit($('#ref canvas').clientWidth, $('#ref canvas').clientHeight), z = clamp(ref.z * k, Math.min(f, 1) * .5, Math.max(f, 1) * 16), q = z / ref.z;
  ref.fit = false; ref.x = px - (px - ref.x) * q; ref.y = py - (py - ref.y) * q; ref.z = z; refDraw();
}
function refPick(px, py) {
  if (!ref.img) return null;
  const x = Math.floor((px - ref.x) / ref.z * (ref.flip ? -1 : 1) + ref.img.width / 2), y = Math.floor((py - ref.y) / ref.z + ref.img.height / 2);
  if (x < 0 || y < 0 || x >= ref.img.width || y >= ref.img.height) return null;
  const d = ref.img.ctx.getImageData(x, y, 1, 1).data;
  return d[3] < 8 ? null : '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('');
}
async function refDecode(b) {
  const m = await createImageBitmap(b), k = Math.min(1, REFPX / Math.max(m.width, m.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(m.width * k)); c.height = Math.max(1, Math.round(m.height * k));
  c.ctx = c.getContext('2d', { willReadFrequently: true });
  c.ctx.imageSmoothingQuality = 'high'; c.ctx.drawImage(m, 0, 0, c.width, c.height); m.close();
  return c;
}
async function refShow(i) {
  const my = ++ref.seq, n = ref.list.length;
  ref.i = n ? (i + n) % n : 0; ref.fit = true;
  let img = null;
  if (n) try { img = await refDecode(ref.list[ref.i].b); } catch { toast('無法讀取這張參考圖。'); }
  if (my !== ref.seq) return;
  ref.img = img; refUI(); refDraw(); refSave();
}
async function refLoad() {
  if (ref.list) return;
  const o = await Store.meta(REFROOM).catch(() => ({}));
  if (!ref.list) ref.list = Object.entries(o).map(([id, v]) => ({ id, ...v })).sort((a, b) => a.t - b.t);
}
async function refAdd(files) {
  await refLoad();
  let ok = 0;
  for (const f of files) {
    if (!/^image\//.test(f.type)) { toast('請選擇圖片檔（PNG、JPG、WebP）。'); continue; }
    if (ref.list.length >= REFMAX) { toast('參考圖最多 ' + REFMAX + ' 張，請先移除不需要的。'); break; }
    try { (await createImageBitmap(f)).close(); } catch { toast('無法讀取這張圖片。'); continue; }
    const q = { id: rid(9), b: new Blob([await f.arrayBuffer()], { type: f.type }), n: (f.name || '圖片').replace(/\.\w+$/, ''), t: Date.now() + ok };
    ref.list.push(q); ok++;
    Store.putMeta(REFROOM, q.id, { b: q.b, n: q.n, t: q.t }).catch(() => toast('空間不足，這張參考圖關閉後不會保留。'));
  }
  if (!ref.on) await refToggle(true);
  if (ok) await refShow(ref.list.length - 1);
}
function refDel() {
  const q = ref.list && ref.list[ref.i];
  if (!q) return;
  dlg('移除參考圖', [note('要移除「' + q.n + '」嗎？只會從這個視窗移除，原本的圖片檔不受影響。')], [['取消'], ['移除', () => {
    ref.list = ref.list.filter(k => k !== q);
    Store.run('meta', 'readwrite', s => s.delete([REFROOM, q.id])).catch(() => {});
    refShow(Math.min(ref.i, ref.list.length - 1));
  }, 1]]);
}
function refUI() {
  if (!ref.box) return;
  const n = ref.list ? ref.list.length : 0, q = n && ref.list[ref.i];
  $('#ref header b').textContent = q ? (n > 1 ? `${ref.i + 1}/${n} ` : '') + q.n : '參考圖';
  $('#ref .em').hidden = !!n;
  for (const b of ref.box.querySelectorAll('[data-k]')) {
    const k = b.dataset.k;
    if (k === 'pick' || k === 'pan') b.classList.toggle('on', (k === 'pan') === ref.pan);
    if (k === 'flip') b.classList.toggle('on', ref.flip);
    b.disabled = k === 'prev' || k === 'next' ? n < 2 : k !== 'add' && !n;
  }
}
function refBuild() {
  const B = (k, n, ic, f) => { const b = h('button', { title: n, 'aria-label': n, svg: ic, onclick: e => { e.currentTarget.blur(); f(); } }); b.dataset.k = k; return b; };
  const cv = h('canvas'), grip = h('i.grip', { title: '拖曳調整大小' }), head = h('header', null, h('b', null, '參考圖'), h('button', { title: '關閉', 'aria-label': '關閉參考圖視窗', svg: 'M6 6l12 12M18 6 6 18', onclick: () => refToggle(false) }));
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', multiple: true, hidden: true, onchange: e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) refAdd(f); } });
  ref.box = h('div', { id: 'ref', role: 'region', 'aria-label': '參考圖視窗' }, head,
    h('div.rv', null, cv, h('button.em', { onclick: () => file.click() }, '加入參考圖')),
    h('div.rb', null, B('add', '加入圖片', 'M12 5v14M5 12h14', () => file.click()),
      B('pick', '吸色：點圖片取得顏色', 'M4 20l1-4 8-8 3 3-8 8zM12 7l5 5M14 5l2-2 5 5-2 2', () => { ref.pan = false; refUI(); refSave(); }),
      B('pan', '移動圖片', 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3', () => { ref.pan = true; refUI(); refSave(); }),
      B('fit', '全圖顯示', 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', () => { ref.fit = true; refDraw(); }),
      B('flip', '左右反轉參考圖', 'M12 3v18M9 7l-6 10h6zM15 7l6 10h-6z', () => { ref.flip = !ref.flip; ref.x = -ref.x; refUI(); refDraw(); }),
      B('prev', '上一張', 'M15 5l-7 7 7 7', () => refShow(ref.i - 1)), B('next', '下一張', 'M9 5l7 7-7 7', () => refShow(ref.i + 1)),
      B('del', '移除這張', 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', refDel)), grip, file);
  // 視窗內的操作不傳給畫布
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'dblclick']) ref.box.addEventListener(t, e => e.stopPropagation());
  const drag = (el, f) => el.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    e.preventDefault();
    const s = { x: e.clientX, y: e.clientY, l: ref.box.offsetLeft, t: ref.box.offsetTop, w: ref.box.offsetWidth, h: ref.box.offsetHeight };
    try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
    const mv = q => { if (q.pointerId === e.pointerId) { f(s, q.clientX - s.x, q.clientY - s.y); refPlace(); } }, end = q => {
      if (q.pointerId !== e.pointerId) return;
      el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end);
      Object.assign(ref, { l: ref.box.offsetLeft, t: ref.box.offsetTop, w: ref.box.offsetWidth, h: ref.box.offsetHeight }); refSave();
    };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  });
  drag(head, (s, x, y) => { ref.l = s.l + x; ref.t = s.t + y; });
  drag(grip, (s, x, y) => { ref.l = s.l; ref.t = s.t; ref.w = Math.min(s.w + x, view.clientWidth - s.l); ref.h = Math.min(s.h + y, view.clientHeight - s.t); });
  const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  let picked = null;
  const pick = p => { const c = refPick(...p); if (c && c !== picked) { picked = c; setColor(c, 1); } };
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (!ref.img) return;
    try { cv.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
    if (e.pointerType === 'pen') S.pens = true;
    const p = at(e), pan = e.button === 1 || e.button === 2 || space || (e.pointerType === 'touch' && S.pens) || ref.pan;
    ref.pts.set(e.pointerId, { p, pan });
    if (ref.pts.size > 1) { for (const q of ref.pts.values()) q.pan = true; picked = null; } else if (!pan) { picked = null; pick(p); }
  });
  cv.addEventListener('pointermove', e => {
    const q = ref.pts.get(e.pointerId);
    if (!q) return;
    const p = at(e), o = q.p;
    if (ref.pts.size === 2) { // 兩指縮放與移動
      const b = [...ref.pts.entries()].find(([k]) => k !== e.pointerId)[1].p, d0 = Math.hypot(o[0] - b[0], o[1] - b[1]) || 1, d1 = Math.hypot(p[0] - b[0], p[1] - b[1]) || 1;
      ref.x += (p[0] - o[0]) / 2; ref.y += (p[1] - o[1]) / 2;
      refZoom(d1 / d0, (p[0] + b[0]) / 2, (p[1] + b[1]) / 2);
    } else if (q.pan) { ref.fit = false; ref.x += p[0] - o[0]; ref.y += p[1] - o[1]; refDraw(); } else pick(p);
    q.p = p;
  });
  const up = e => { if (!ref.pts.delete(e.pointerId)) return; if (picked && !ref.pts.size) { histColor(picked); picked = null; } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); refZoom(Math.exp(-clamp(e.deltaY, -240, 240) * .0016), ...at(e)); }, { passive: false });
  ref.box.addEventListener('contextmenu', e => e.preventDefault());
  view.append(ref.box);
  new ResizeObserver(refPlace).observe(view);
}
async function refToggle(on = !ref.on) {
  ref.on = on;
  if (!ref.box) refBuild();
  ref.box.hidden = !on; $('#c-ref').classList.toggle('on', on); refSave();
  if (!on) return;
  refPlace(); refUI();
  if (!ref.img) { await refLoad(); await refShow(ref.i || 0); }
}

const typing = e => e.target.closest && e.target.closest('input[type=text],input[type=number],textarea,select,.dlg');
const KEYS = { m: () => filterDlg('curve'), z: undo, y: redo, a: allSel, d: deselect, i: () => filterDlg('inv'), t: () => startTransform(true), e: mergeDown, u: () => filterDlg('hsl'), s: () => exportAs('png'), o: roomsDlg, c: () => copy(), x: () => copy(true), 0: fit, 1: () => setView({ z: 1 }), '=': () => zoomAt(1.25), '+': () => zoomAt(1.25), '-': () => zoomAt(.8), Z: redo, I: invertSel, N: () => addLayer() };
/* 按住工具快速鍵：暫時換工具，放開就換回；輕點一下則是直接切換 */
let hold = null;
function holdTool(id, k) {
  if (id === S.tool && !hold) return;
  const from = hold ? hold.from : S.tool;
  if (id !== S.tool) setTool(id);
  hold = { k, id, from, at: performance.now(), used: false, up: false };
}
function holdUp() { // 筆劃還沒畫完時，等畫完（frame）再換回
  if (!hold) return;
  if (hold.used || performance.now() - hold.at > 400) hold.up = true; else hold = null;
}
function holdBack() { const q = hold; hold = null; if (S.tool === q.id && q.from !== q.id) setTool(q.from); }
const keyOf = e => { const k = e.key.toLowerCase(), m = /^Key([A-Z])$/.exec(e.code || ''); return m && !/^[a-z]$/.test(k) ? m[1].toLowerCase() : k; }; // 注音等輸入法開著時也能用
addEventListener('keydown', e => {
  if (typing(e) || !doc) return;
  const k = keyOf(e);
  let hit = true;
  if (T && T.box && (k === 'enter' || k === 'escape')) endTransform(k === 'enter');
  else if (PL && !act && (k === 'enter' || k === 'escape')) { if (k === 'enter') plEnd(false); else plOff(); }
  else if (PL && (k === 'delete' || k === 'backspace')) plBack();
  else if (e.ctrlKey || e.metaKey) { const f = KEYS[e.shiftKey && k.length === 1 && k >= 'a' ? k.toUpperCase() : k]; if (f) f(); else hit = false; }
  else if (e.shiftKey && !e.altKey && k === 'r') { if (!e.repeat) refToggle(); }
  else if (e.shiftKey && !e.altKey && k === 'l') { if (!e.repeat) snapRuler(); }
  else if (e.shiftKey && !e.altKey && k === 'g') { if (!e.repeat) gridSnap(); }
  else if (e.shiftKey && !e.altKey && k === 'm') { if (!e.repeat) matDlg(); }
  else if (e.shiftKey && !e.altKey && k === 'h') { if (!e.repeat) gridShow(); }
  else if (k === ' ') { space = true; view.style.cursor = 'grab'; ovDirty = true; }
  else if (k === '[' || k === ']') sizeStep(k === ']' ? 1 : -1);
  else if (e.repeat && k.length === 1 && k >= 'a' && k <= 'z') hit = true;
  else if (k === 'x') useColor(S.ci === 1 ? 0 : 1);
  else if (k === 'c') useColor(S.ci === 2 ? 0 : 2);
  else if (OB && S.tool === 'obj' && !e.altKey && (k === 'delete' || k === 'backspace')) { obDone(); obDel(); }
  else if (k === 'delete' || k === 'backspace') { if (e.altKey) fillAll(); else clearLayer(); }
  else if (k === 'tab') document.body.classList.toggle('zen');
  else if (k === 'escape') { closePop(); if (OB && !act) obSet(null); if (act && act.cancel) act.cancel(); act = null; }
  else { const t = TOOLS.find(q => q.k === k); if (t && !e.altKey) holdTool(t.id, k); else hit = k === 'alt'; }
  if (hit) e.preventDefault();
});
addEventListener('keyup', e => { if (e.key === ' ' && space) { space = false; setTool(S.tool); } if (e.key === 'Alt') e.preventDefault(); if (hold && !hold.up && keyOf(e) === hold.k) holdUp(); });
addEventListener('blur', () => { space = false; holdUp(); });
addEventListener('paste', e => {
  if (typing(e)) return;
  const f = [...e.clipboardData.files].find(x => x.type.startsWith('image/'));
  if (f) importImage(f); else if (clip) paste();
});
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); if (e.target.closest && e.target.closest('#ref')) { if (e.dataTransfer.files.length) refAdd([...e.dataTransfer.files]); return; } const f = e.dataTransfer.files[0]; if (f && /\.(chb|txt)$/i.test(f.name) && f.size < 3e5) f.text().then(subShare); else if (f) importImage(f); });
addEventListener('hashchange', () => { const c = location.hash.slice(1); if (okCode(c) && c !== code) openRoom(c); });

/* ---------- App 外殼更新 ---------- */
async function checkShell() {
  if (!window.ChahuiApp) return;
  try {
    const v = await (await fetch('version.json', { cache: 'no-store' })).json();
    if (v.apk > +window.ChahuiApp.version() && /^https:\/\/github\.com\//.test(v.apkUrl)) dlg('App 有新版本', [note('網頁內容已經是最新的。App 本體也有更新，下載後點一下安裝即可，畫布不會消失。')], [['稍後'], ['下載', () => window.ChahuiApp.open(v.apkUrl), 1]]);
  } catch (e) { console.warn('無法檢查 App 版本', e); }
}

/* ---------- 啟動 ---------- */
(async () => {
  loadCfg(); build(); qbBuild(); requestAnimationFrame(frame);
  await Store.open();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  const q = location.hash.slice(1), last = ls.get('last', '');
  await openRoom(okCode(q) ? q : okCode(last) ? last : newCode(2400, 1700));
  if (!S.me.n && okCode(q)) meDlg();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
  checkShell();
  if (ref.on) refToggle(true);
})();
