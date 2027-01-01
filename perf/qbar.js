/* 第 1 節：粗細與不透明度控制列的操作測試。用法：在頁面載入後執行 await qbarTest()，傳回沒通過的項目 */
async function qbarTest() {
  const w = ms => new Promise(r => setTimeout(r, ms)), bad = [], num = {}, ok = (n, c, x) => { if (!c) bad.push(n + (x === undefined ? '' : '：' + JSON.stringify(x))); };
  const mid = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const ev = (el, t, p, x = {}) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 31, pointerType: 'touch', isPrimary: true, button: t === 'pointermove' ? -1 : 0, buttons: 1, pressure: .5, clientX: p[0], clientY: p[1], ...x }));
  const tap = b => { ev(b, 'pointerdown', mid(b)); ev(b, 'pointerup', mid(b)); };
  const size = QB.rows[0], alpha = QB.rows[1], keep = JSON.stringify([S.tool, S.sub]), ops = doc.known.size, undoN = S.undo.length, v0 = JSON.stringify(S.v);
  const gHold = S.opt.fig.sz;
  QB.shut = false; qbPlace();
  setTool('pen', 0); qbSync(); const was = [cur().b.sz, cur().a];
  // 每格的大小
  const step = (v, b) => { setSize(v); qbSync(); tap(b); return cur().b.sz; };
  for (const [v, b, t] of [[5, 'more', 5.1], [5, 'less', 4.9], [10, 'more', 11], [10, 'less', 9.9], [50, 'more', 51], [50, 'less', 49], [200, 'more', 205], [200, 'less', 195], [9.9, 'more', 10], [102, 'less', 100], [800, 'more', 800], [1, 'less', 1]]) { const q = step(v, size[b]); ok('粗細 ' + v + ' ' + b, Math.abs(q - t) < .01, q); }
  setSize(800); qbSync(); ok('上限變灰', size.more.getAttribute('aria-disabled') === 'true' && size.less.getAttribute('aria-disabled') === 'false');
  setSize(1); qbSync(); ok('下限變灰', size.less.getAttribute('aria-disabled') === 'true');
  cur().a = .5; qbSync(); tap(alpha.more); ok('不透明度 +1', Math.abs(cur().a - .51) < 1e-9, cur().a); tap(alpha.less); tap(alpha.less); ok('不透明度 −1', Math.abs(cur().a - .49) < 1e-9, cur().a);
  // 快速連點
  setSize(20); for (let i = 0; i < 20; i++) tap(size.more); ok('連點 20 次', cur().b.sz === 40, cur().b.sz);
  // 長按、放開、移出、取消
  for (const [n, end] of [['放開', () => ev(size.more, 'pointerup', mid(size.more))], ['移出', () => ev(size.more, 'pointermove', [mid(size.more)[0] + 60, mid(size.more)[1] + 60])], ['取消', () => ev(size.more, 'pointercancel', mid(size.more))], ['切換筆刷', () => { setTool('pencil', 0); qbSync(); setTool('pen', 0); qbSync(); }]]) {
    setSize(20); ev(size.more, 'pointerdown', mid(size.more)); await w(300); ok('長按未滿 400 毫秒只動一格', cur().b.sz === 21, cur().b.sz);
    await w(900); const a = cur().b.sz; end(); const b = cur().b.sz; await w(350); ok('長按會連續調整', a > 24, a); ok(n + '後立刻停止', cur().b.sz === b && !QB.hold, [b, cur().b.sz]); num['長按1.2秒'] = a;
    ev(size.more, 'pointerup', mid(size.more));
  }
  // 拖曳
  const drag = async (r, from, to) => {
    const q = r.bar.getBoundingClientRect(), bot = QB.el.classList.contains('bot'), at = f => bot ? [q.left + 9 + f * (q.width - 18), q.top + q.height / 2] : [q.left + q.width / 2, q.bottom - 9 - f * (q.height - 18)];
    let n = 0; const P = window.propsUI, mo = new MutationObserver(l => { n += l.length; }); mo.observe(document.querySelector('#ppan .props'), { childList: true });
    ev(r.bar, 'pointerdown', at(from)); for (let i = 1; i <= 20; i++) ev(r.bar, 'pointermove', at(from + (to - from) * i / 20)); await w(0); const mids = n;
    const shown = !QB.ring.hidden; ev(r.bar, 'pointerup', at(to)); await w(0); mo.disconnect(); return { mids, after: n, shown };
  };
  let d = await drag(size, 0, 1); ok('拖到最大 800', cur().b.sz === 800, cur().b.sz); ok('拖曳時不重建面板', d.mids === 0, d); ok('放開後更新面板', d.after > 0, d); ok('顯示大小圓圈', d.shown);
  ok('圓圈是實際大小', Math.abs(QB.ring.offsetWidth - 800 * S.v.z) <= 1, [QB.ring.offsetWidth, 800 * S.v.z]); ok('圓圈在中央', Math.hypot(mid(QB.ring)[0] - mid(view)[0], mid(QB.ring)[1] - mid(view)[1]) < 1.5);
  await w(700); ok('0.7 秒時圓圈還在', !QB.ring.hidden); await w(250); ok('0.8 秒後圓圈消失', QB.ring.hidden);
  await drag(size, 1, 0); ok('拖到最小 1', cur().b.sz === 1, cur().b.sz); await drag(size, 0, .5); ok('中間是對數刻度', Math.abs(cur().b.sz - Math.sqrt(800)) < 1.5, cur().b.sz);
  await drag(alpha, 1, 0); ok('不透明度最小 1%', Math.abs(cur().a - .01) < 1e-9, cur().a); await drag(alpha, 0, 1); ok('不透明度最大 100%', cur().a === 1, cur().a);
  // 直接輸入
  size.num.value = '123.4'; size.num.onchange(); ok('輸入 123.4', cur().b.sz === 123.4, cur().b.sz); size.num.value = '9999'; size.num.onchange(); ok('輸入過大', cur().b.sz === 800 && size.num.value === '800', size.num.value); size.num.value = ''; size.num.onchange(); ok('輸入空白不變', cur().b.sz === 800 && size.num.value === '800', size.num.value);
  // 每支筆各自記住、其他來源同步
  setSize(33); cur().a = .4; setTool('pencil', 0); const pz = cur().b.sz; setSize(12); qbSync(); ok('鉛筆同步', +size.num.value === 12); setTool('pen', 0); qbSync(); ok('G筆記住', cur().b.sz === 33 && +size.num.value === 33 && +alpha.num.value === 40, [size.num.value, alpha.num.value]);
  sizeStep(1); qbSync(); ok('快速鍵同步', +size.num.value === cur().b.sz); TOOL.pencil.subs[0].b.sz = pz;
  const ps = [...document.querySelectorAll('#ppan .sl')].find(x => x.textContent === '不透明度').querySelector('input[type=range]'); ps.value = 66; ps.oninput(); qbSync(); ok('側邊面板同步', +alpha.num.value === 66, alpha.num.value); cur().a = 1;
  // 哪些工具顯示哪一條
  const show = {}; for (const t of TOOLS) for (let i = 0; i < t.subs.length; i++) { setTool(t.id, i); qbSync(); const k = (size.el.hidden ? '' : '粗') + (alpha.el.hidden ? '' : '透'); (show[k || '無'] = show[k || '無'] || []).push(t.subs[i].n); ok('空列要隱藏 ' + t.id, QB.el.hidden === !k); }
  num.show = Object.fromEntries(Object.entries(show).map(([k, v]) => [k, v.join('、')]));
  // 不透明度真的影響畫出的線
  const back = JSON.parse(keep); setTool('pen', 0); setSize(was[0]); cur().a = was[1]; S.opt.fig.sz = gHold; for (const t in back[1]) S.sub[t] = back[1][t]; setTool(back[0], back[1][back[0]]); qbSync();
  // 不可畫到畫布、不可縮放
  ok('沒有新增筆跡', doc.known.size === ops && S.undo.length === undoN, [doc.known.size - ops, S.undo.length - undoN]); ok('視角沒變', JSON.stringify(S.v) === v0); ok('沒有進行中的動作', !act && !touches.size && !gest);
  const r = QB.el.getBoundingClientRect(), vr = view.getBoundingClientRect(); ok('在畫布範圍內', r.top >= vr.top && r.bottom <= vr.bottom && r.left >= vr.left && r.right <= vr.right, [r, vr]);
  for (const b of QB.el.querySelectorAll('button')) if (b.offsetParent) ok('按鈕至少 44px ' + b.getAttribute('aria-label'), b.offsetWidth >= 44 && b.offsetHeight >= 44, [b.offsetWidth, b.offsetHeight]);
  return { bad, num, layout: QB.el.className, view: [view.clientWidth, view.clientHeight] };
}
