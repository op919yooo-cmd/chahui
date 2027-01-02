/* 繪圖引擎：每一筆都是一個可重播的「操作」(op)。
   同一組 op 依 (t, i) 排序後重播，所有人得到相同的畫面。 */
'use strict';

const isColor = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

const SNAP = (navigator.deviceMemory || 8) <= 4 ? 40e6 : 100e6; // 復原快照總像素數（每像素 4 位元組）
let onGpu = false; // 只有拖曳預覽會打開
function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.ctx = c.getContext('2d', { willReadFrequently: !onGpu });
  return c;
}
/* 從大畫布複製一塊出來後馬上畫完。否則複製還排在佇列裡時去改那張大畫布，瀏覽器會先把它整張複製一份（1200 萬像素約 10 毫秒） */
const settled = c => { c.ctx.getImageData(0, 0, 1, 1); return c; };
function hash(s) { let h = 7; for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0; return h; }

/* ---------- 座標壓縮：差分 + varint + base64（壓縮的 enc 在 filters.js） ---------- */
function dec(str, st) {
  const s = atob(str), l = new Array(st).fill(0), o = [];
  let v = 0, m = 1;
  for (let i = 0; i < s.length && o.length < 200000; i++) {
    const b = s.charCodeAt(i);
    v += (b & 127) * m;
    if (b > 127) { m *= 128; continue; }
    const k = o.length % st;
    l[k] += v % 2 ? -(v + 1) / 2 : v / 2;
    o.push(l[k]);
    v = 0; m = 1;
  }
  return o;
}

/* ---------- 顏色 ---------- */
const hex2rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const rgb2hex = (r, g, b) => '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
/* ---------- 筆刷參數 ---------- */
const BD = { // 預設值；op 只存與此不同的欄位
  k: 'stamp', sz: 10, fl: 1, hd: 1, sp: .1, ps: 1, po: 0, tip: 'round', tx: '', ta: 0, sc: 0, ct: 1, pz: 1,
  jt: 0, ra: 0, cj: 0, er: 0, mx: 0, ln: .5, ti: 0, to: 0, an: 0, ro: 1, fa: 0, we: 0, lq: 0, im: '' // im：自訂筆尖的圖案
};
const KINDS = ['pen', 'stamp', 'mix', 'blur', 'smudge', 'liq'];
const TIPS = ['round', 'chalk', 'bristle', 'star', 'sakura', 'leaf', 'heart', 'bubble', 'img'];
const TEX = ['', 'grain', 'canvas', 'tone'];
function slimBrush(b) { const o = {}; for (const k in BD) if (b[k] !== undefined && b[k] !== BD[k]) o[k] = b[k]; if (o.tip !== 'img') delete o.im; return o; }
function normBrush(b) {
  b = b && typeof b === 'object' ? b : {};
  const n = (k, lo, hi) => num(b[k], lo, hi, BD[k]), im = tipImg(b.im) ? b.im : '';
  return {
    k: KINDS.includes(b.k) ? b.k : BD.k, tip: TIPS.includes(b.tip) && (b.tip !== 'img' || im) ? b.tip : BD.tip, im, tx: TEX.includes(b.tx) ? b.tx : '',
    sz: n('sz', .5, 1000), fl: n('fl', .005, 1), hd: n('hd', 0, 1), sp: n('sp', .03, 5), ps: n('ps', 0, 1), po: n('po', 0, 1),
    ta: n('ta', 0, 1), sc: n('sc', 0, 5), ct: Math.round(n('ct', 1, 30)), pz: n('pz', .01, 1), jt: n('jt', 0, 1), ra: n('ra', 0, 1),
    cj: n('cj', 0, 1), er: b.er ? 1 : 0, mx: n('mx', 0, 1), ln: n('ln', 0, 1), ti: n('ti', 0, 2000), to: n('to', 0, 2000),
    an: n('an', -360, 360), ro: n('ro', .05, 1), fa: b.fa ? 1 : 0, we: n('we', 0, 1), lq: Math.round(n('lq', 0, 2))
  };
}

/* ---------- 筆尖與材質 ---------- */
const tipCache = new Map();
/* 自訂筆尖：正方形的濃淡圖，16 階，壓成一小段文字跟著筆劃走。第一個位元組是邊長，加 128 表示沒有用連續長度壓縮 */
function packTip(v, n) {
  const a = Array.from(v, x => Math.round(x / 17)), run = [n], raw = [n | 128];
  for (let i = 0; i < a.length;) { let k = 1; while (k < 16 && i + k < a.length && a[i + k] === a[i]) k++; run.push(a[i] << 4 | k - 1); i += k; }
  for (let i = 0; i < a.length; i += 2) raw.push(a[i] << 4 | (a[i + 1] || 0));
  return btoa(String.fromCharCode(...(run.length < raw.length ? run : raw)));
}
const tipImgs = new Map();
function tipImg(s) { // 傳回 { id, n, v, hard }；看不懂就傳回 null
  if (!s || typeof s !== 'string' || s.length > 8000) return null;
  let t = tipImgs.get(s);
  if (t !== undefined) return t;
  t = null;
  try {
    const u = atob(s), n = u.charCodeAt(0) & 127, v = new Uint8Array(n * n);
    if (n >= 8 && n <= 96) {
      let k = 0;
      for (let i = 1; i < u.length && k < v.length; i++) { const c = u.charCodeAt(i), q = (c >> 4) * 17; if (u.charCodeAt(0) & 128) { v[k++] = q; if (k < v.length) v[k++] = (c & 15) * 17; } else { const e = Math.min(v.length, k + (c & 15) + 1); v.fill(q, k, e); k = e; } }
      let mid = 0, on = 0;
      for (const x of v) if (x) { on++; if (x < 238) mid++; }
      if (k === v.length && on) t = { id: ++tipImg.n, n, v, hard: mid < on * .35 }; // hard：剪影類的圖案，放大時讓邊緣保持清楚
    }
  } catch { /* 不是筆尖資料 */ }
  if (tipImgs.size > 300) tipImgs.delete(tipImgs.keys().next().value);
  tipImgs.set(s, t);
  return t;
}
tipImg.n = 0;
/* 把 v（w × h）裡從 (x0, y0) 開始、邊長 z 的正方形縮放成 S × S；縮小取面積平均，放大取雙線性 */
function resamp(v, w, h, x0, y0, z, S) {
  const k = z / S, axis = (o, n) => Array.from({ length: S }, (_, i) => {
    const r = [];
    if (k >= 1) { const a = o + i * k, b = a + k; for (let j = Math.max(0, Math.floor(a)); j < Math.min(n, Math.ceil(b)); j++) r.push([j, (Math.min(b, j + 1) - Math.max(a, j)) / k]); }
    else { const c = o + (i + .5) * k - .5, j = Math.floor(c), f = c - j; if (j >= 0 && j < n) r.push([j, 1 - f]); if (j + 1 >= 0 && j + 1 < n) r.push([j + 1, f]); }
    return r;
  }), X = axis(x0, w), Y = axis(y0, h), o = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; for (const [j, q] of Y[y]) for (const [i, p] of X[x]) s += v[j * w + i] * p * q; o[y * S + x] = s; }
  return o;
}
/* 從圖像做筆尖：越濃、越不透明的地方越明顯，圖案縮放到剛好放進圓形。wide 是圖案寬度佔筆刷尺寸的比例 */
function makeTip(im) {
  const d = im.data, w = im.width, h = im.height, v = new Uint8Array(w * h), lum = i => .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2];
  let lo = 255;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) lo = Math.min(lo, lum(i));
  const only = lo > 235; // 幾乎是白色的圖案：只看不透明度
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) if (d[k * 4 + 3]) { v[k] = Math.round(d[k * 4 + 3] * (only ? 1 : clamp((255 - lum(k * 4)) / (255 - lo), 0, 1))); if (v[k] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; } }
  if (x1 < 0) return null;
  const cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2;
  let r = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (v[y * w + x] > 24) r = Math.max(r, (Math.abs(x + .5 - cx) + .5) ** 2 + (Math.abs(y + .5 - cy) + .5) ** 2);
  r = Math.sqrt(r);
  const at = n => { const z = 2 * r * n / (n - 1); return packTip(resamp(v, w, h, cx - z / 2, cy - z / 2, z, n), n); };
  let s = at(96);
  if (s.length > 3000) s = at(64); // 太複雜的圖案用小一點的，筆劃紀錄才不會太大
  return tipImg(s) ? { im: s, wide: (x1 - x0 + 1) / (2 * r) } : null;
}
function shapePath(c, tip, R) {
  c.beginPath();
  if (tip === 'star') for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? R * .42 : R;
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  } else if (tip === 'sakura') for (let i = 0; i < 5; i++) {
    c.save(); c.rotate(i * Math.PI * 2 / 5);
    c.moveTo(0, 0);
    c.bezierCurveTo(-R * .62, -R * .4, -R * .42, -R * .95, -R * .12, -R * .98);
    c.lineTo(0, -R * .8); c.lineTo(R * .12, -R * .98);
    c.bezierCurveTo(R * .42, -R * .95, R * .62, -R * .4, 0, 0);
    c.restore();
  } else if (tip === 'leaf') {
    c.moveTo(-R, 0); c.quadraticCurveTo(-R * .1, -R * .75, R, 0); c.quadraticCurveTo(-R * .1, R * .75, -R, 0);
  } else if (tip === 'heart') {
    c.moveTo(0, R * .85);
    c.bezierCurveTo(-R * 1.5, -R * .2, -R * .6, -R * 1.2, 0, -R * .4);
    c.bezierCurveTo(R * .6, -R * 1.2, R * 1.5, -R * .2, 0, R * .85);
  }
  c.closePath();
}
function getTip(b, color, size) {
  const S = Math.max(4, Math.ceil(Math.min(size, 500))), ti = b.tip === 'img' ? tipImg(b.im) : null, key = [ti ? 'i' + ti.id : b.tip, b.hd.toFixed(2), color, S].join();
  let c = tipCache.get(key);
  if (c) return c;
  c = mk(S + 2, S + 2);
  const x = c.ctx, m = S / 2 + 1, R = S / 2, [r, g, bl] = hex2rgb(color);
  if (ti) {
    const o = resamp(ti.v, ti.n, ti.n, 0, 0, ti.n, S), im = x.createImageData(S, S), e = ti.hard ? clamp(S / ti.n, 1, 5) : 1;
    for (let i = 0; i < o.length; i++) { im.data[i * 4] = r; im.data[i * 4 + 1] = g; im.data[i * 4 + 2] = bl; im.data[i * 4 + 3] = Math.round(clamp((o[i] - 127.5) * e + 127.5, 0, 255)); }
    x.putImageData(im, 1, 1);
  }
  x.translate(m, m);
  x.fillStyle = color;
  if (ti) { /* 已經畫好 */ } else if (b.tip === 'round') {
    if (b.hd < .97) {
      const gr = x.createRadialGradient(0, 0, 0, 0, 0, R), rgba = a => `rgba(${r},${g},${bl},${a})`;
      gr.addColorStop(0, rgba(1));
      for (let i = 0; i <= 8; i++) { const t = i / 8, e = 1 - t * t * (3 - 2 * t); gr.addColorStop(clamp(b.hd + (1 - b.hd) * t, 0, 1), rgba(e)); }
      x.fillStyle = gr;
    }
    x.beginPath(); x.arc(0, 0, R, 0, 7); x.fill();
  } else if (b.tip === 'chalk') {
    const rnd = rng(11), v0 = Math.max(.6, S / 26), v1 = Math.max(1.1, S / 20), sq = (a, b) => a * a + a * b + b * b / 3, n = S * S / 3 * sq(.6, v0) / sq(1.3, v1), N = S + 2, A = new Float32Array(N * N), im = x.createImageData(N, N);
    for (let i = 0; i < n; i++) { // 不規則的小橢圓，邊緣 1px 漸淡；總面積和濃淡的分布和方塊時一樣，顆粒大一點、少一點，疊起來才看得出粗糙
      const a = rnd() * 6.283, q = Math.sqrt(rnd()) * R * .96, s = 1.3 + rnd() * v1, al = rnd() * (1 - .5 * q / R) * .8, k = .6 + rnd() * .4, w = rnd() * 3.1416;
      const cx = m + Math.cos(a) * q, cy = m + Math.sin(a) * q, p = s * .5642 / Math.sqrt(k), u = p * k, c = Math.cos(w), v = Math.sin(w), e = p + 1, f = Math.min(1, 2 * u), far = (1 + 1 / (p + u)) ** 2;
      for (let Y = Math.max(0, Math.floor(cy - e)); Y < Math.min(N, cy + e); Y++) for (let X = Math.max(0, Math.floor(cx - e)); X < Math.min(N, cx + e); X++) {
        const g = X + .5 - cx, h = Y + .5 - cy, i0 = (g * c + h * v) / p, i1 = (h * c - g * v) / u, t = i0 * i0 + i1 * i1;
        if (t >= far) continue;
        const z = Math.min(1, (1 - Math.sqrt(t)) * (p + u) / 2 + .5) * f * al, o = Y * N + X;
        A[o] += (1 - A[o]) * z;
      }
    }
    for (let i = 0; i < A.length; i++) { im.data[i * 4] = r; im.data[i * 4 + 1] = g; im.data[i * 4 + 2] = bl; im.data[i * 4 + 3] = A[i] * 255 + .5; }
    x.putImageData(im, 0, 0);
  } else if (b.tip === 'bristle') {
    const rnd = rng(5), n = clamp(S * 1.4, 8, 150);
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283, q = Math.sqrt(rnd()) * R * .92;
      x.globalAlpha = .25 + rnd() * .75;
      x.beginPath(); x.arc(Math.cos(a) * q, Math.sin(a) * q, Math.max(.5, S / 40 + rnd() * S / 26), 0, 7); x.fill();
    }
  } else if (b.tip === 'bubble') {
    x.strokeStyle = color; x.lineWidth = Math.max(1, S / 16);
    x.beginPath(); x.arc(0, 0, R * .88, 0, 7); x.stroke();
    x.beginPath(); x.arc(0, 0, R * .62, 3.5, 4.4); x.stroke();
  } else { shapePath(x, b.tip, R * .98); x.fill(); }
  if (tipCache.size > 90) tipCache.delete(tipCache.keys().next().value);
  tipCache.set(key, c);
  return c;
}
/* 筆壓輕時筆尖會縮得很小：先逐級縮成一半，再畫到實際大小，顆粒才不會閃爍或漏掉 */
function tipFor(b, col, size, s) {
  let t = getTip(b, col, size);
  if (b.tip === 'round') { let z = Math.ceil(Math.min(size, 500)); while (z >= s * 2 && z > 8) z = Math.ceil(z / 2); return z < t.width - 2 ? getTip(b, col, z) : t; }
  while (t.width - 2 >= s * 2 && t.width > 10) t = t.half || (t.half = halfTip(t));
  return t;
}
function halfTip(t) {
  const n = t.width - 2, S = Math.ceil(n / 2), d = t.ctx.getImageData(1, 1, n, n).data, v = new Uint8Array(n * n), c = mk(S + 2, S + 2), im = c.ctx.createImageData(S, S);
  let r = 0, g = 0, b = 0, m = 0;
  for (let i = 0; i < v.length; i++) { v[i] = d[i * 4 + 3]; if (v[i] > m) { m = v[i]; r = d[i * 4]; g = d[i * 4 + 1]; b = d[i * 4 + 2]; } }
  resamp(v, n, n, 0, 0, n, S).forEach((a, i) => { im.data[i * 4] = r; im.data[i * 4 + 1] = g; im.data[i * 4 + 2] = b; im.data[i * 4 + 3] = a + .5; });
  c.ctx.putImageData(im, 1, 1);
  return c;
}
const texCache = {};
/* 可以無縫拼接的平滑亂數：白雜訊做幾次方框平均。過程都是整數，每台裝置算出來都一樣。平均 0、標準差 1 */
function noiseTile(n, seed, R, times) {
  const rnd = rng(seed);
  const a = Float64Array.from({ length: n * n }, () => Math.floor(rnd() * 65536) - 32768), b = new Float64Array(n * n);
  const c = new Float64Array(n), at = i => (i + n) % n;
  for (let k = 0; k < times; k++) {
    for (let j = 0; j < n; j++) { // 橫向
      const o = j * n;
      let v = 0;
      for (let q = -R; q <= R; q++) v += a[o + at(q)];
      for (let i = 0; i < n; i++) { b[o + i] = v; v += a[o + at(i + R + 1)] - a[o + at(i - R)]; }
    }
    c.fill(0);
    for (let q = -R; q <= R; q++) for (let i = 0, o = at(q) * n; i < n; i++) c[i] += b[o + i];
    for (let j = 0; j < n; j++) for (let i = 0, o = j * n, p = at(j + R + 1) * n, q = at(j - R) * n; i < n; i++) { a[o + i] = c[i]; c[i] += b[p + i] - b[q + i]; } // 直向，逐列處理
  }
  let m = 0, d = 0;
  for (const v of a) m += v; m /= a.length;
  for (const v of a) d += (v - m) * (v - m); d = Math.sqrt(d / a.length);
  return a.map(v => (v - m) / d);
}
const paper = {};
function paperOf(name) { // 紙的高低起伏 0～1，256 × 256
  if (paper[name]) return paper[name];
  const n = 256, f = noiseTile(n, 77, 1, name === 'grain' ? 1 : 2), g = noiseTile(n, 78, 2, 3), h = noiseTile(n, 79, 5, 3), o = new Float32Array(n * n), q = Math.PI * 2 * 43 / n; // 布紋一格約 6px
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) o[i] = name === 'grain' ? clamp(.53 + .33 * (f[i] * .96 + g[i] * .27 + h[i] * .07), 0, 1)
    : clamp(.5 + .3 * Math.sin((x + h[i] * 1.3 + g[i] * .45) * q) * Math.sin((y + h[(i + 7919) % o.length] * 1.3 + g[(i + 7919) % o.length] * .45) * q) + .17 * f[i], 0, 1);
  return paper[name] = o;
}
function getTex(name, amt) {
  const key = name + Math.round(amt * 10);
  if (texCache[key]) return texCache[key];
  const n = name === 'tone' ? 8 : 256, c = mk(n, n), im = c.ctx.createImageData(n, n), d = im.data, p = name === 'tone' ? null : paperOf(name);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0;
    if (p) v = 1 - amt * (1 - p[y * n + x]);
    else for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { // 網點：每個像素被圓蓋住多少面積
      const X = x + (i + .5) / 16, Y = y + (j + .5) / 16, a = Math.min(X, 8 - X), b = Math.min(Y, 8 - Y);
      if (Math.min((X - 4) ** 2 + (Y - 4) ** 2, a * a + b * b) < 4.45) v += 1 / 256;
    }
    d[(y * n + x) * 4 + 3] = 255 * v + .5;
  }
  c.ctx.putImageData(im, 0, 0);
  return texCache[key] = c;
}

/* ---------- 矩形 ---------- */
class Rect {
  constructor() { this.reset(); }
  reset() { this.a = 1e9; this.b = 1e9; this.c = -1e9; this.d = -1e9; }
  add(x, y, r) { this.a = Math.min(this.a, x - r); this.b = Math.min(this.b, y - r); this.c = Math.max(this.c, x + r); this.d = Math.max(this.d, y + r); }
  join(o) { if (o) { this.a = Math.min(this.a, o.a); this.b = Math.min(this.b, o.b); this.c = Math.max(this.c, o.c); this.d = Math.max(this.d, o.d); } return this; }
  get empty() { return this.a >= this.c; }
  int(w, h) {
    const x = clamp(Math.floor(this.a) - 2, 0, w), y = clamp(Math.floor(this.b) - 2, 0, h);
    return { x, y, w: clamp(Math.ceil(this.c) + 2, 0, w) - x, h: clamp(Math.ceil(this.d) + 2, 0, h) - y };
  }
  static full(w, h) { const r = new Rect(); r.a = r.b = 0; r.c = w; r.d = h; return r; }
}
/* 硬邊線段 [x0,y0,r0,x1,y1,r1,…]：同方向、同粗細、等長又相連的合成一段，at 記下每段從第幾小段開始、有幾小段。
   只用來找出要填的範圍，邊緣的像素仍然用原本的小段計算，結果才會一模一樣。只用在圖形預覽 */
function unite(s) {
  const o = [], at = [];
  let n = -6;
  for (let k = 0; k < s.length; k += 6) {
    const r = s[k + 2], bx = s[k + 3] - s[k], by = s[k + 4] - s[k + 1], m = at[at.length - 1];
    if (n >= 0 && r === s[k + 5] && r === o[n + 2] && r === o[n + 5] && s[k] === o[n + 3] && s[k + 1] === o[n + 4]) {
      const ax = (o[n + 3] - o[n]) / m, ay = (o[n + 4] - o[n + 1]) / m;
      if (Math.abs(ax - bx) < 1e-9 && Math.abs(ay - by) < 1e-9) { o[n + 3] = s[k + 3]; o[n + 4] = s[k + 4]; at[at.length - 1]++; continue; }
    }
    n += 6; at.push(k, 1);
    for (let j = 0; j < 6; j++) o.push(s[k + j]);
  }
  return { o, at };
}
/* 碰到的 128×128 格子。斜畫時只有沿線的格子要重新合成，不必重算整個外接矩形 */
const CZ = 7, FZ = 6; // FZ：圖形預覽用的細格，64×64
class Cells {
  constructor(w, h, z = CZ) { this.z = z; this.w = w; this.h = h; this.n = (w + (1 << z) - 1) >> z; this.m = (h + (1 << z) - 1) >> z; this.f = new Uint8Array(this.n * this.m); this.on = false; }
  box(a, b, c, d) { // 和 Rect.int 一樣往外多 2 像素
    if (!(a < c)) return;
    const z = this.z, x0 = Math.max(0, Math.floor(a) - 2) >> z, y0 = Math.max(0, Math.floor(b) - 2) >> z, x1 = Math.min(this.w, Math.ceil(c) + 2) - 1 >> z, y1 = Math.min(this.h, Math.ceil(d) + 2) - 1 >> z;
    for (let y = y0; y <= y1; y++) for (let x = x0, o = y * this.n; x <= x1; x++) this.f[o + x] = 1;
    this.on = true;
  }
  rect(r) { const z = this.z; for (let y = r.y >> z; y << z < r.y + r.h; y++) for (let x = r.x >> z; x << z < r.x + r.w; x++) this.f[y * this.n + x] = 1; this.on = true; } // 剛好這個矩形
  or(o) { if (o && o.on) { for (let i = 0; i < this.f.length; i++) if (o.f[i]) this.f[i] = 1; this.on = true; } }
  clear() { if (this.on) { this.f.fill(0); this.on = false; } }
  runs(r) { // 同列相鄰的合併，上下兩列左右範圍相同也合併；只留 r 之內
    const out = [], { n, m, f, z } = this;
    let up = [];
    for (let y = 0; y < m; y++) {
      const row = [];
      for (let x = 0; x < n; x++) {
        if (!f[y * n + x]) continue;
        let e = x + 1;
        while (e < n && f[y * n + e]) e++;
        const q = up.find(q => q[0] === x && q[1] === e);
        if (q) { q[3] = y + 1; row.push(q); } else { const t = [x, e, y, y + 1]; row.push(t); out.push(t); }
        x = e;
      }
      up = row;
    }
    return out.map(t => meet(r, { x: t[0] << z, y: t[2] << z, w: t[1] - t[0] << z, h: t[3] - t[2] << z })).filter(Boolean);
  }
}
const meet = (a, b) => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y), w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y; return w > 0 && h > 0 ? { x, y, w, h } : null; };
const blit = (ctx, src, r) => { if (r.w > 0 && r.h > 0) ctx.drawImage(src, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h); };

/* ---------- 選取範圍：多邊形陣列（半像素整數座標，差分編碼） ---------- */
const pathCache = new Map();
function selPath(sel) {
  const key = sel.join('|');
  let p = pathCache.get(key);
  if (p) return p;
  p = new Path2D();
  for (const s of sel) {
    const a = dec(s, 2);
    for (let i = 0; i + 1 < a.length; i += 2) i ? p.lineTo(a[i] / 2, a[i + 1] / 2) : p.moveTo(a[0] / 2, a[1] / 2);
    p.closePath();
  }
  if (pathCache.size > 40) pathCache.delete(pathCache.keys().next().value);
  pathCache.set(key, p);
  return p;
}
/* 邊界暈開：選擇範圍化成柔邊的遮罩。f：往內外各暈開多少像素。畫布邊緣不會變淡 */
const softCache = new Map();
function softMask(sel, f, w, h) {
  const key = [w, h, f, ...sel].join('|');
  let m = softCache.get(key);
  if (m) { softCache.delete(key); softCache.set(key, m); return m; }
  const q = new Rect(), R = Math.max(1, Math.round(f / 3));
  for (const s of sel) { const a = dec(s, 2); for (let i = 0; i + 1 < a.length; i += 2) q.add(a[i] / 2, a[i + 1] / 2, R * 3 + 1); }
  const r = q.int(w, h), cv = mk(Math.max(1, r.w), Math.max(1, r.h));
  m = { cv, x: r.x, y: r.y };
  if (r.w > 0 && r.h > 0) {
    cv.ctx.translate(-r.x, -r.y); cv.ctx.fill(selPath(sel), 'evenodd'); cv.ctx.setTransform(1, 0, 0, 1, 0, 0);
    const im = cv.ctx.getImageData(0, 0, r.w, r.h), d = im.data, n = r.w * r.h, k = 1 / (R * 2 + 1);
    let a = new Float32Array(n), b = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = d[i * 4 + 3];
    const pass = (N, L, s, t) => { // 沿一個方向做方框模糊；N 條、每條 L 點，s 是點距、t 是條距
      for (let j = 0; j < N; j++) {
        const o = j * t, e = o + (L - 1) * s;
        let v = a[o] * (R + 1);
        for (let i = 1; i <= R; i++) v += a[o + Math.min(i, L - 1) * s];
        for (let i = 0, p = o; i < L; i++, p += s) { b[p] = v * k; v += (i + R + 1 < L ? a[p + (R + 1) * s] : a[e]) - (i >= R ? a[p - R * s] : a[o]); }
      }
      [a, b] = [b, a];
    };
    for (let i = 0; i < 3; i++) { pass(r.h, r.w, 1, r.w); pass(r.w, r.h, r.w, 1); }
    for (let i = 0; i < n; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 0; d[i * 4 + 3] = a[i] + .5; }
    cv.ctx.putImageData(im, 0, 0);
  }
  while (softCache.size > 3) softCache.delete(softCache.keys().next().value);
  softCache.set(key, m);
  return m;
}
function softKeep(ctx, m, r, out) { // 只留下範圍內（out：範圍外）的內容，r 是要處理的區塊
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
  ctx.globalCompositeOperation = out ? 'destination-out' : 'destination-in';
  ctx.drawImage(m.cv, m.x, m.y);
  ctx.restore();
}
function softMix(ctx, src, m, r, T) { // 範圍內換成 src，邊緣漸漸過渡；T：暫存畫布
  if (src.put) src.put(T.ctx, r); else { T.ctx.clearRect(r.x, r.y, r.w, r.h); blit(T.ctx, src, r); }
  softKeep(T.ctx, m, r);
  softKeep(ctx, m, r, true);
  ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'lighter'; blit(ctx, T, r); ctx.restore();
}
async function softMaskBg(sel, f, w, h, line) { // 先在背景算好放進快取
  const key = [w, h, f, ...sel].join('|'), r = selRect(sel, f, w, h);
  if (softCache.has(key)) return softMask(sel, f, w, h);
  if (!r || r.w <= 0 || r.h <= 0) return softMask(sel, f, w, h);
  const cv = mk(r.w, r.h), d = new Uint8ClampedArray(r.w * r.h * 4);
  cv.ctx.translate(-r.x, -r.y); cv.ctx.fill(selPath(sel), 'evenodd'); cv.ctx.setTransform(1, 0, 0, 1, 0, 0);
  await bands({ x: 0, y: 0, w: r.w, h: r.h }, b => d.set(cv.ctx.getImageData(b.x, b.y, b.w, b.h).data, b.y * r.w * 4));
  const q = await line.ask({ t: 'soft', d, w: r.w, h: r.h, R: Math.max(1, Math.round(f / 3)) }, [d.buffer]), m = { cv: await putBands(q.d, r), x: r.x, y: r.y };
  while (softCache.size > 3) softCache.delete(softCache.keys().next().value);
  softCache.set(key, m);
  return m;
}
/* 把濾鏡結果 o 畫進 c 的 r 這塊（r 在 o 之內）。有選擇範圍 s 時只畫範圍內；m：柔邊遮罩。o.k：縮小版的比例 */
function putOut(c, o, r, s, m, T) {
  const put = (x, r) => { x.clearRect(r.x, r.y, r.w, r.h); if (o.cv instanceof Tiles) { o.cv.draw(x, r.x - o.x, r.y - o.y, r.w, r.h, r.x, r.y); return; } if (!o.k) { x.drawImage(o.cv, r.x - o.x, r.y - o.y, r.w, r.h, r.x, r.y, r.w, r.h); return; } x.save(); x.beginPath(); x.rect(r.x, r.y, r.w, r.h); x.clip(); x.drawImage(o.cv, o.x, o.y, o.w, o.h); x.restore(); };
  if (m) { softMix(c, { put }, m, r, T); return; }
  c.save(); if (s) c.clip(selPath(s), 'evenodd');
  put(c, r); c.restore();
}
const okSel = s => Array.isArray(s) && s.length && s.every(q => typeof q === 'string') ? s : null;

/* ---------- 自由變形：把矩形 r=[x,y,w,h] 對應到四邊形 q=[左上,右上,右下,左下] ---------- */
function quadMat(r, q) { // 3x3 矩陣（來源→目的）；四邊形凹陷、交叉或過小時傳回 null
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q, X = [x0, x1, x2, x3], Y = [y0, y1, y2, y3];
  let sg = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, k = (i + 2) % 4, v = (X[j] - X[i]) * (Y[k] - Y[j]) - (Y[j] - Y[i]) * (X[k] - X[j]);
    if (!(Math.abs(v) > 4) || (sg && v > 0 !== sg > 0)) return null;
    sg = v;
  }
  const dx = x0 - x1 + x2 - x3, dy = y0 - y1 + y2 - y3, a1 = x1 - x2, b1 = x3 - x2, a2 = y1 - y2, b2 = y3 - y2, d = a1 * b2 - b1 * a2;
  const g = (dx * b2 - b1 * dy) / d, h = (a1 * dy - dx * a2) / d, [rx, ry, rw, rh] = r;
  const a = (x1 - x0 + g * x1) / rw, b = (x3 - x0 + h * x3) / rh, e = (y1 - y0 + g * y1) / rw, f = (y3 - y0 + h * y3) / rh, G = g / rw, H = h / rh;
  return [a, b, x0 - a * rx - b * ry, e, f, y0 - e * rx - f * ry, G, H, 1 - G * rx - H * ry];
}
const matPt = (m, x, y) => { const w = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w, w]; };
function matInv(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C;
  return [A / D, (c * h - b * i) / D, (b * f - c * e) / D, B / D, (a * i - c * g) / D, (c * d - a * f) / D, C / D, (b * g - a * h) / D, (a * e - b * d) / D];
}
/* 讀出一次來源像素，之後可以重複變形。只用四則運算逐點取樣，每台裝置結果相同 */
function warpSrc(cv) {
  const w = cv.width, h = cv.height, d = cv.ctx.getImageData(0, 0, w, h).data, u = new Uint32Array(d.buffer);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0, o = y * w; x < w; x++) if (u[o + x] >>> 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
  return { d, w, h, x0, y0, x1, y1 };
}
/* 畫到 out（整張大小的畫布）；half：拖曳中用一半解析度，傳回畫到的範圍 */
function warpTo(out, S, r, q, half) { const P = warpPlan(S, r, q, out.width, out.height, half); if (P) warpPut(out, P); return P && P.b; }
function warpPut(out, { b, bw, bh, half, rows }) {
  const im = new ImageData(bw, bh);
  rows(im.data, 0, bh);
  if (half) { const t = mk(bw, bh); t.ctx.putImageData(im, 0, 0); out.ctx.drawImage(t, b.x, b.y, bw * 2, bh * 2); } else out.ctx.putImageData(im, b.x, b.y);
}
/* 變形要畫的範圍 b 和算法。rows(o, 從, 到)：只算其中幾列，o 從「從」那一列開始放；分段算和一次算完的結果相同 */
function warpPlan(S, r, q, W, H, half) {
  const m = quadMat(r, q);
  if (!m || S.x1 < 0) return null;
  const v = matInv(m), sg = v[6] * q[0] + v[7] * q[1] + v[8] > 0 ? 1 : -1, all = new Rect();
  if (S.x0 >= r[0] - 1 && S.y0 >= r[1] - 1 && S.x1 < r[0] + r[2] + 1 && S.y1 < r[1] + r[3] + 1) { // 內容都在框內，只算四邊形附近
    for (const [x, y] of [[-1, -1], [r[2] + 1, -1], [-1, r[3] + 1], [r[2] + 1, r[3] + 1]]) { const p = matPt(m, r[0] + x, r[1] + y); if (p[2] > 0) all.add(p[0], p[1], 2); else all.join(Rect.full(W, H)); }
  } else all.join(Rect.full(W, H));
  const b = all.int(W, H), st = half ? 2 : 1, bw = Math.ceil(b.w / st), bh = Math.ceil(b.h / st);
  if (bw < 1 || bh < 1) return null;
  const d = S.d, sw = S.w, a = v.map(k => k * sg), xa = S.x0 - 1, xb = S.x1 + 1, ya = S.y0 - 1, yb = S.y1 + 1;
  const [a0, a1, a2, a3, a4, a5, a6, a7, a8] = a, sh = S.h;
  return { b, bw, bh, half, rows: (o, from, to) => { for (let y = from; y < to; y++) {
    const Y = b.y + (y + .5) * st;
    for (let x = 0; x < bw; x++) {
      const X = b.x + (x + .5) * st, w = a6 * X + a7 * Y + a8;
      if (!(w > 1e-9)) continue;
      const u0 = (a0 * X + a1 * Y + a2) / w, t0 = (a3 * X + a4 * Y + a5) / w;
      // 這一點對應到來源的大小；縮小的地方多取幾點，線條才不會斷裂
      const e = Math.max(Math.abs(a0 - a6 * u0) + Math.abs(a1 - a7 * u0), Math.abs(a3 - a6 * t0) + Math.abs(a4 - a7 * t0)) / w * st;
      if (u0 < xa - e || u0 > xb + 1 + e || t0 < ya - e || t0 > yb + 1 + e) continue;
      const n = half || e <= 1.5 ? 1 : e < 5 ? Math.ceil(e) : 5;
      let R = 0, G = 0, B = 0, A = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { // 雙線性取樣（以透明度加權）
        let u = u0, t = t0;
        if (n > 1) {
          const P = b.x + x + (i + .5) / n, Q = b.y + y + (j + .5) / n, k = a6 * P + a7 * Q + a8;
          if (!(k > 1e-9)) continue;
          u = (a0 * P + a1 * Q + a2) / k; t = (a3 * P + a4 * Q + a5) / k;
        }
        u -= .5; t -= .5;
        const sx = Math.floor(u), sy = Math.floor(t);
        if (!(sx >= xa && sx <= xb && sy >= ya && sy <= yb)) continue;
        const fx = u - sx, fy = t - sy, p = (sy * sw + sx) * 4, l = sx >= 0, r1 = sx + 1 < sw, up = sy >= 0, dn = sy + 1 < sh, q2 = p + sw * 4;
        const k0 = l && up ? d[p + 3] * (1 - fx) * (1 - fy) : 0, k1 = r1 && up ? d[p + 7] * fx * (1 - fy) : 0, k2 = l && dn ? d[q2 + 3] * (1 - fx) * fy : 0, k3 = r1 && dn ? d[q2 + 7] * fx * fy : 0;
        if (k0 > 0) { R += d[p] * k0; G += d[p + 1] * k0; B += d[p + 2] * k0; A += k0; }
        if (k1 > 0) { R += d[p + 4] * k1; G += d[p + 5] * k1; B += d[p + 6] * k1; A += k1; }
        if (k2 > 0) { R += d[q2] * k2; G += d[q2 + 1] * k2; B += d[q2 + 2] * k2; A += k2; }
        if (k3 > 0) { R += d[q2 + 4] * k3; G += d[q2 + 5] * k3; B += d[q2 + 6] * k3; A += k3; }
      }
      if (A > 0) { const p = ((y - from) * bw + x) * 4; o[p] = R / A + .5; o[p + 1] = G / A + .5; o[p + 2] = B / A + .5; o[p + 3] = A / (n * n) + .5; }
    }
  } } };
}

/* ---------- 網格變形：矩形 r 切成 nx × ny 格，p 為各格點變形後的座標，格點之間用平滑曲面 ---------- */
function meshW(s, n) { // 各格點的比重；超出邊緣時沿切線延伸
  const o = new Float64Array(n + 1);
  if (s <= 0) { o[0] = 1 - s; o[1] = s; return o; }
  if (s >= n) { o[n] = 1 + s - n; o[n - 1] = n - s; return o; }
  const i = Math.floor(s), t = s - i, w = [((2 - t) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((4 - 3 * t) * t + 1) * t / 2, (t - 1) * t * t / 2];
  for (let k = 0; k < 4; k++) {
    const j = i - 1 + k;
    if (j < 0) { o[0] += 2 * w[k]; o[1] -= w[k]; } else if (j > n) { o[n] += 2 * w[k]; o[n - 1] -= w[k]; } else o[j] += w[k];
  }
  return o;
}
function meshAt(p, nx, ny, a, b) {
  let x = 0, y = 0;
  for (let j = 0; j <= ny; j++) if (b[j]) for (let i = 0; i <= nx; i++) { const k = (j * (nx + 1) + i) * 2, w = a[i] * b[j]; x += p[k] * w; y += p[k + 1] * w; }
  return [x, y];
}
const meshPt = (r, [nx, ny], p, x, y) => meshAt(p, nx, ny, meshW((x - r[0]) / r[2] * nx, nx), meshW((y - r[1]) / r[3] * ny, ny));
/* 畫到 out（整張大小、已清空）；half：一半解析度預覽；kp：矩形外的像素留在原地（蒙版用） */
function meshTo(out, S, r, n, p, half, kp) { const P = meshPlan(S, r, n, p, out.width, out.height, half, kp); if (P) warpPut(out, P); }
function meshPlan(S, r, [nx, ny], p, W, H, half, kp) { // 傳回的和 warpPlan 一樣
  if (S.x1 < 0) return null;
  const z = half ? .5 : 1, d = S.d, sw = S.w, sh = S.h, len = (a, b) => Math.sqrt((p[a] - p[b]) ** 2 + (p[a + 1] - p[b + 1]) ** 2);
  let ex = 0, ey = 0;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = (j * (nx + 1) + i) * 2; if (i < nx) ex = Math.max(ex, len(k, k + 2)); if (j < ny) ey = Math.max(ey, len(k, k + (nx + 1) * 2)); }
  const axis = (n, e, o, l) => { // 每格再細分成小塊；外側多留一點，邊緣才會平滑
    const k = clamp(Math.ceil(e / 10), 4, 24), a = [[o - 1.5, meshW(-1.5 * n / l, n)]];
    for (let i = 0; i <= n * k; i++) a.push([o + i / k / n * l, meshW(i / k, n)]);
    a.push([o + l + 1.5, meshW(n + 1.5 * n / l, n)]);
    return a;
  }, A = axis(nx, ex, r[0], r[2]), B = axis(ny, ey, r[1], r[3]), all = new Rect();
  const V = B.map(b => A.map(a => { const q = meshAt(p, nx, ny, a[1], b[1]); all.add(q[0], q[1], 2); return [q[0], q[1], a[0], b[0]]; }));
  const b = kp ? { x: 0, y: 0, w: W, h: H } : all.int(W, H), bw = Math.ceil(b.w * z), bh = Math.ceil(b.h * z);
  if (!(bw > 0 && bh > 0)) return null;
  const xa = S.x0 - 1, xb = S.x1, ya = S.y0 - 1, yb = S.y1;
  for (const row of V) for (const q of row) { q[0] = (q[0] - b.x) * z; q[1] = (q[1] - b.y) * z; }
  const cross = (a, c, Y) => a[0] + (Y - a[1]) * (c[0] - a[0]) / (c[1] - a[1]);
  const tri = (o, from, to, a, c, e) => {
    if (c[1] < a[1]) [a, c] = [c, a];
    if (e[1] < c[1]) { [c, e] = [e, c]; if (c[1] < a[1]) [a, c] = [c, a]; }
    const x1 = c[0] - a[0], y1 = c[1] - a[1], x2 = e[0] - a[0], y2 = e[1] - a[1], D = x1 * y2 - x2 * y1;
    if (!(Math.abs(D) > 1e-9)) return;
    const u1 = c[2] - a[2], u2 = e[2] - a[2], v1 = c[3] - a[3], v2 = e[3] - a[3], ux = (u1 * y2 - u2 * y1) / D, uy = (x1 * u2 - x2 * u1) / D, vx = (v1 * y2 - v2 * y1) / D, vy = (x1 * v2 - x2 * v1) / D;
    const sc = Math.max(Math.abs(ux) + Math.abs(uy), Math.abs(vx) + Math.abs(vy)), n = half || sc <= 1.5 ? 1 : sc < 5 ? Math.ceil(sc) : 5, nn = n * n;
    for (let y = Math.max(from, Math.ceil(a[1] - .5)), ye = Math.min(to, Math.ceil(e[1] - .5)); y < ye; y++) {
      const Y = y + .5, l = cross(a, e, Y), m = Y < c[1] ? cross(a, c, Y) : cross(c, e, Y), xe = Math.min(bw, Math.ceil(Math.max(l, m) - .5));
      for (let x = Math.max(0, Math.ceil(Math.min(l, m) - .5)); x < xe; x++) {
        const p0 = x + .5 - a[0], q0 = Y - a[1];
        let R = 0, G = 0, Z = 0, K = 0;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const P = n > 1 ? p0 + (i + .5) / n - .5 : p0, Q = n > 1 ? q0 + (j + .5) / n - .5 : q0, u = a[2] + ux * P + uy * Q - .5, v = a[3] + vx * P + vy * Q - .5, sx = Math.floor(u), sy = Math.floor(v);
          if (!(sx >= xa && sx <= xb && sy >= ya && sy <= yb)) continue;
          const fx = u - sx, fy = v - sy, q = (sy * sw + sx) * 4, s = q + sw * 4, L = sx >= 0, M = sx + 1 < sw, N = sy >= 0, O = sy + 1 < sh;
          const k0 = L && N ? d[q + 3] * (1 - fx) * (1 - fy) : 0, k1 = M && N ? d[q + 7] * fx * (1 - fy) : 0, k2 = L && O ? d[s + 3] * (1 - fx) * fy : 0, k3 = M && O ? d[s + 7] * fx * fy : 0;
          if (k0 > 0) { R += d[q] * k0; G += d[q + 1] * k0; Z += d[q + 2] * k0; K += k0; }
          if (k1 > 0) { R += d[q + 4] * k1; G += d[q + 5] * k1; Z += d[q + 6] * k1; K += k1; }
          if (k2 > 0) { R += d[s] * k2; G += d[s + 1] * k2; Z += d[s + 2] * k2; K += k2; }
          if (k3 > 0) { R += d[s + 4] * k3; G += d[s + 5] * k3; Z += d[s + 6] * k3; K += k3; }
        }
        const t = ((y - from) * bw + x) * 4, f = K / nn;
        if (kp) { o[t + 3] = f; if (K > 0) { o[t] = R / K; o[t + 1] = G / K; o[t + 2] = Z / K; } continue; }
        if (f < .5) continue;
        R /= K; G /= K; Z /= K;
        const un = o[t + 3] * (1 - f / 255); // 摺疊的地方，後面的格子疊在上面
        if (un > 0) { const g = f + un; o[t] = (R * f + o[t] * un) / g; o[t + 1] = (G * f + o[t + 1] * un) / g; o[t + 2] = (Z * f + o[t + 2] * un) / g; o[t + 3] = g; } else { o[t] = R; o[t + 1] = G; o[t + 2] = Z; o[t + 3] = f; }
      }
    }
  };
  const ys = V.map(row => [Math.min(...row.map(q => q[1])), Math.max(...row.map(q => q[1]))]);
  return { b, bw, bh, half, rows: (o, from, to) => {
    if (kp) for (let y = from; y < to; y++) for (let x = 0; x < bw; x++) { const u = Math.min(sw - 1, x / z), v = Math.min(sh - 1, y / z); if (u < r[0] || v < r[1] || u >= r[0] + r[2] || v >= r[1] + r[3]) { const f = (v * sw + u) * 4, t = ((y - from) * bw + x) * 4; o[t] = d[f]; o[t + 1] = d[f + 1]; o[t + 2] = d[f + 2]; o[t + 3] = d[f + 3]; } }
    for (let j = 0; j + 1 < V.length; j++) {
      if (Math.max(ys[j][1], ys[j + 1][1]) < from || Math.min(ys[j][0], ys[j + 1][0]) > to) continue; // 這一排格子不在這幾列裡
      for (let i = 0; i + 1 < A.length; i++) { tri(o, from, to, V[j][i], V[j][i + 1], V[j + 1][i + 1]); tri(o, from, to, V[j][i], V[j + 1][i + 1], V[j + 1][i]); }
    }
  } };
}

/* ---------- 對稱 ---------- */
function symMats(y) {
  if (!y || typeof y !== 'object') return null;
  const n = Math.round(num(y.n, 1, 24, 1)), cx = num(y.x, -1e4, 1e4, 0), cy = num(y.y, -1e4, 1e4, 0), o = [];
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI * 2 / n, c = Math.cos(a), s = Math.sin(a);
    o.push([c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]);
    if (y.m) o.push([-c, -s, -s, c, cx + c * cx + s * cy, cy + s * cx - c * cy]);
  }
  if (Array.isArray(y.q)) return o.filter((_, i) => y.q.includes(i)); // 只留下其中幾份
  return o.length > 1 ? o : null;
}

/* ---------- 一筆 ---------- */
const fogT = new Float64Array(4097);
class Stroke {
  constructor(doc, op, src) {
    this.doc = doc; this.op = op;
    const b = this.b = op._b || (op._b = normBrush(op.b));
    this.direct = b.k === 'mix' || b.k === 'blur' || b.k === 'smudge' || b.k === 'liq';
    this.W = doc.tmp();
    this.er = b.er || !op.c;
    this.c = isColor(op.c) ? op.c : '#000000';
    this.rgb = hex2rgb(this.c);
    this.hsv = rgb2hsv(...this.rgb);
    this.rnd = rngOf(this.R = { a: hash(typeof op.sd === 'string' ? op.sd : op.i) }); // sd：修改過的線條沿用原本的亂數
    this.mats = b.k === 'blur' || b.k === 'smudge' || b.k === 'liq' ? null : symMats(op.y);
    this.vr = op.vr ? [op.vr[0] / 4, op.vr[1] / 4] : null; // 只畫出這段長度（向量橡皮擦擦過的線）
    this.n = 0; this.len = 0; this.gap = 0; this.total = 0; this.ang = 0;
    this.dirty = new Rect(); this.all = new Rect();
    this.cells = new Cells(this.W.width, this.W.height); this.span = new Cells(this.W.width, this.W.height); // 還沒更新到畫面的格子、這一筆碰過的所有格子
    this.all.cells = this.span;
    if (op._fine) this.all.fine = this.fine = new Cells(this.W.width, this.W.height, FZ); // 圖形預覽：記下更細的格子
    this.car = null; this.pend = null;
    const chisel = b.k === 'stamp' && b.tip === 'round' && b.hd >= .8 && b.fl > .99 && !b.po && b.sp <= .3 && b.ct === 1 && b.pz === 1 && !b.sc && !b.jt && !b.ra && !b.cj && (!b.fa || b.ro === 1);
    this.hard = b.k === 'pen' || chisel; // 邊緣由距離算出，重疊不會變硬
    this.nib = chisel && b.ro < 1 ? (this.mats || [[1, 0, 0, 1, 0, 0]]).map(m => { // 畫面座標 → 把橢圓筆尖拉回正圓的座標
      const a = b.an * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = 1 / (m[0] * m[3] - m[1] * m[2]), p = m[3] * k, q = -m[2] * k, u = -m[1] * k, v = m[0] * k;
      return [c * p + s * u, c * q + s * v, (c * u - s * p) / b.ro, (c * v - s * q) / b.ro];
    }) : null;
    this.fog = b.k === 'stamp' && b.tip === 'round' && b.hd < .97 && b.fl < .6 && b.ro === 1 && !b.cj ? doc.fog() : null; // 很淡、要疊很多次的柔邊筆刷：用 16 位元累積濃度，色階才平順
    if (this.direct) this.W.ctx.drawImage(src, 0, 0);
    this.prep(this.W.ctx);
  }
  prep(x) { // 畫筆劃用的畫布設定
    const b = this.b, op = this.op;
    if (this.direct) {
      x.save();
      if (b.k === 'liq') return;
      if (op.s && !op.sf) x.clip(selPath(op.s), 'evenodd');
      if (op.al) x.globalCompositeOperation = 'source-atop';
    } else {
      x.save();
      x.lineCap = x.lineJoin = 'round';
      x.strokeStyle = x.fillStyle = this.c;
    }
  }
  /* 尚未定稿的尾段：直接接到筆尖。只把筆尖附近（K）複製到 doc.V 再畫上去，W 與各種狀態都不受影響 */
  peek(d) { // d：W 剛畫好的範圍。傳回尾段讓畫面多出的更新範圍
    const p = this.tip, out = new Rect(), b = this.b, W0 = this.W;
    if (d.empty && p === this.tip0) return out;
    this.tip0 = p;
    out.join(this.near);
    if (this.tail) { this.doc.cells.or(this.tail); this.tail.clear(); } // 舊的尾段要擦掉
    if (this.n > 1 && Math.hypot(p[0] - this.q[0], p[1] - this.q[1]) < b.sz * .08) { this.near = this.K = null; return out; } // 粗筆刷落後一點點看不出來，不必多畫
    const tail = this.tail || (this.tail = new Cells(W0.width, W0.height));
    const { W, f, m, l, q, n, len, gap, ang, begun, car, pv, total, dirty, cells } = this, a = this.R.a, K = this.near = new Rect(), e = b.k === 'stamp' || b.k === 'mix' ? b.sz * (.8 + b.sc) + 4 : b.sz / 2 + 4;
    for (const c of [m, l, p, q]) for (const t of this.mats || [[1, 0, 0, 1, 0, 0]]) K.add(t[0] * c[0] + t[2] * c[1] + t[4], t[1] * c[0] + t[3] * c[1] + t[5], e);
    this.ink();
    const V = this.doc.V || (this.doc.V = mk(W.width, W.height)), x = V.ctx, r = this.K = K.int(W.width, W.height);
    x.clearRect(r.x, r.y, r.w, r.h); blit(x, W, r); this.prep(x);
    const keep = this.fog && r.w > 0 && r.h > 0 ? Array.from({ length: r.h }, (_, j) => this.fog.slice((r.y + j) * W.width + r.x, (r.y + j) * W.width + r.x + r.w)) : null; // 尾段不能留在累積裡
    this.W = V; this.dirty = new Rect(); this.cells = tail;
    if (n > 1 || Math.hypot(p[0] - l[0], p[1] - l[1]) > .25) { this.add(...p); this.end(); } else if (!b.ti) this.end();
    this.ink();
    if (keep) keep.forEach((a, j) => this.fog.set(a, (r.y + j) * W.width + r.x));
    Object.assign(this, { W, f, m, l, q, n, len, gap, ang, begun, car, pv, total, dirty, cells }); this.R.a = a;
    x.restore();
    this.doc.cells.or(tail);
    return out.join(K);
  }
  settle() { const r = this.near || new Rect(); this.tip = this.near = this.K = null; return r; } // 收筆：丟掉尾段，傳回它蓋到的範圍
  put(ctx, r) { // 目前畫好的樣子，含尾段
    const k = this.K && meet(r, this.K);
    ctx.clearRect(r.x, r.y, r.w, r.h); blit(ctx, this.W, r);
    if (k) { ctx.clearRect(k.x, k.y, k.w, k.h); blit(ctx, this.doc.V, k); }
  }
  hit(x, y, r, e) { this.dirty.add(x, y, r); r = e || r; if (this.fine && !this.hard) this.fine.box(x - r, y - r, x + r, y + r); if (!this.hard) this.cells.box(x - r, y - r, x + r, y + r); } // e：格子要記得更大的半徑。硬邊筆的格子由 fillSegs 記
  mark(x, y, r, e) {
    const ms = this.mats;
    if (!ms) { this.hit(x, y, r, e); return; }
    for (const m of ms) this.hit(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5], r, e);
  }
  add(x, y, p) {
    if (!this.n++) { this.f = this.m = this.l = this.q = [x, y, p]; return; }
    if (this.op.sh) { this.line(this.l, [x, y, p]); this.m = this.l = [x, y, p]; return; }
    const l = this.l, m = [(l[0] + x) / 2, (l[1] + y) / 2, (l[2] + p) / 2];
    this.quad(this.m, l, m);
    this.m = m; this.l = [x, y, p];
  }
  end() {
    if (this.n === 1) { this.total = 0; this.dot(...this.l, true); }
    else if (!this.op.sh) this.line(this.m, this.l);
  }
  line(a, b) { this.quad(a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b); }
  quad(a, c, b) {
    const L = Math.hypot(a[0] - c[0], a[1] - c[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]), n = clamp(Math.ceil(L / 2), 1, 2000);
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t, k = [u * u, 2 * u * t, t * t];
      this.to(k[0] * a[0] + k[1] * c[0] + k[2] * b[0], k[0] * a[1] + k[1] * c[1] + k[2] * b[1], k[0] * a[2] + k[1] * c[2] + k[2] * b[2]);
    }
  }
  taper(len) {
    const b = this.b;
    let f = 1;
    if (b.ti) f = Math.min(f, len / b.ti);
    if (b.to && this.total) f = Math.min(f, (this.total - len) / b.to);
    return clamp(f, 0, 1);
  }
  size(p, len) { const b = this.b; return b.sz * (1 - b.ps + b.ps * p) * this.taper(len); }
  to(x, y, p) {
    const q = this.q, d = Math.hypot(x - q[0], y - q[1]);
    if (this.dry) { this.len += d; this.q = [x, y, p]; if (this.tr && d) this.tr.push(x, y, p, this.len); return; }
    if (d < 1e-6) { this.q = [x, y, p]; return; }
    this.ang = Math.atan2(y - q[1], x - q[0]);
    if (this.hard) {
      const ra = Math.max(.175, this.size(q[2], this.len) / 2), rb = Math.max(.175, this.size(p, this.len + d) / 2), w = Math.max(ra, rb) * 2;
      let x0 = q[0], y0 = q[1], x1 = x, y1 = y, r0 = ra, r1 = rb;
      if (this.vr) {
        const a = Math.max(0, (this.vr[0] - this.len) / d), b = Math.min(1, (this.vr[1] - this.len) / d);
        if (a >= b) { this.len += d; this.q = [x, y, p]; return; }
        if (b < 1) { x1 = x0 + (x - x0) * b; y1 = y0 + (y - y0) * b; r1 = ra + (rb - ra) * b; }
        if (a > 0) { x0 += (x - q[0]) * a; y0 += (y - q[1]) * a; r0 = ra + (rb - ra) * a; }
      }
      this.cover(x0, y0, r0, x1, y1, r1);
      this.mark(q[0], q[1], w); if (d > 8) for (let i = 1, k = Math.ceil(d / 64); i < k; i++) this.mark(q[0] + (x - q[0]) * i / k, q[1] + (y - q[1]) * i / k, w + 64); this.mark(x, y, w);
    } else {
      if (!this.begun) { this.begun = true; this.dot(q[0], q[1], q[2]); this.gap = this.step(q[2], 0); }
      let pos = this.gap;
      while (pos <= d) {
        const t = pos / d, pp = q[2] + (p - q[2]) * t;
        this.dot(q[0] + (x - q[0]) * t, q[1] + (y - q[1]) * t, pp, false, this.len + pos);
        pos += this.step(pp, this.len + pos);
      }
      this.gap = pos - d;
    }
    this.len += d;
    this.q = [x, y, p];
  }
  /* 硬邊筆的一小段：先記著，要用到 W 之前再由 ink() 一次算好（大筆刷才不用每 2px 就讀寫一次畫布） */
  cover(x0, y0, r0, x1, y1, r1) {
    const P = this.pend || (this.pend = []), ms = this.mats, e = Math.max(r0, r1) + 2;
    for (let i = 0, n = ms ? ms.length : 1; i < n; i++) {
      const m = ms && ms[i], a = m ? m[0] * x0 + m[2] * y0 + m[4] : x0, b = m ? m[1] * x0 + m[3] * y0 + m[5] : y0, c = m ? m[0] * x1 + m[2] * y1 + m[4] : x1, d = m ? m[1] * x1 + m[3] * y1 + m[5] : y1;
      const l = Math.min(a, c) - e, t = Math.min(b, d) - e, r = Math.max(a, c) + e, u = Math.max(b, d) + e;
      if (this.fine) this.fine.box(l, t, r, u);
      let g = P[i];
      if (g && (Math.max(g.r, r) - Math.min(g.l, l)) * (Math.max(g.u, u) - Math.min(g.t, t)) > 3e4 + 3 * (r - l) * (u - t)) { this.fillSegs(g); g = null; }
      if (!g) g = P[i] = { s: [], l, t, r, u, E: this.nib && this.nib[i] };
      g.s.push(a, b, r0, c, d, r1); g.l = Math.min(g.l, l); g.t = Math.min(g.t, t); g.r = Math.max(g.r, r); g.u = Math.max(g.u, u);
    }
  }
  ink() { if (this.pend) { for (const g of this.pend) g.al ? this.fillFog(g) : this.fillSegs(g); this.pend = null; } }
  mist(x, y, r, al) { // 一個筆印
    const P = this.pend || (this.pend = []), ms = this.mats, e = r + 2;
    for (let i = 0, n = ms ? ms.length : 1; i < n; i++) {
      const m = ms && ms[i], a = m ? m[0] * x + m[2] * y + m[4] : x, b = m ? m[1] * x + m[3] * y + m[5] : y;
      let g = P[i];
      if (g && (Math.max(g.r, a + e) - Math.min(g.l, a - e)) * (Math.max(g.u, b + e) - Math.min(g.t, b - e)) > 3e4 + 12 * e * e) { this.fillFog(g); g = null; }
      if (!g) g = P[i] = { al: 1, l: a - e, t: b - e, r: a + e, u: b + e };
      this.fogDab(a, b, r, al); // 立刻依順序累積，每個人算出來才會完全一樣；畫到 W 的部分可以晚一點一起做
      g.l = Math.min(g.l, a - e); g.t = Math.min(g.t, b - e); g.r = Math.max(g.r, a + e); g.u = Math.max(g.u, b + e);
    }
  }
  fogDab(x, y, r, al) {
    const W = this.W.width, H = this.W.height, F = this.fog, hd = this.b.hd, c = r * (1 + hd) / 2, q = Math.max(.5, r * (1 - hd) / 2), a = al * Math.min(1, r * 2), R = c + q, lo = c - q, T = fogT, K = 4096 / (R * R);
    if (r >= 40) for (let i = 0; i < 4097; i++) { const t = (Math.sqrt((i + .5) / K) - lo) / (2 * q); T[i] = t <= 0 ? a : t >= 1 ? 0 : a * (1 - t * t * (3 - 2 * t)); } // 大筆印：依距離平方查表，不用每個像素開根號
    for (let j = Math.max(0, Math.floor(y - R)), J = Math.min(H, Math.ceil(y + R)); j < J; j++) {
      const v = j + .5 - y, z = R * R - v * v;
      if (z <= 0) continue;
      const d = Math.sqrt(z), o = j * W;
      for (let i = Math.max(0, Math.ceil(x - d - .5)), I = Math.min(W, Math.floor(x + d - .5) + 1); i < I; i++) {
        const u = i + .5 - x, d2 = u * u + v * v;
        let f = a;
        if (r >= 40) f = T[d2 * K | 0]; else { const e = Math.sqrt(d2); if (e > lo) { const t = (e - lo) / (2 * q); if (t >= 1) continue; f = a * (1 - t * t * (3 - 2 * t)); } }
        const p = F[o + i]; F[o + i] = p + (65535 - p) * f + .5;
      }
    }
  }
  fillFog(g) {
    const W = this.W.width, F = this.fog, we = this.b.we, X = Math.max(0, Math.floor(g.l)), Y = Math.max(0, Math.floor(g.t)), w = Math.min(W, Math.ceil(g.r)) - X, h = Math.min(this.W.height, Math.ceil(g.u)) - Y;
    if (w <= 0 || h <= 0) return;
    const im = new ImageData(w, h), o = new Uint32Array(im.data.buffer), col = this.rgb[0] | this.rgb[1] << 8 | this.rgb[2] << 16;
    for (let j = 0, k = 0; j < h; j++) for (let i = 0, p = (Y + j) * W + X; i < w; i++, k++, p++) {
      let a = F[p]; if (!a) continue;
      a *= 1 / 65535;
      if (we) a = a < .3 ? a / .3 : 1 - we * .62 * Math.min(1, (a - .3) / .35); // 水彩邊緣：在降成 256 階之前就算
      o[k] = (col | (a * 255 + .5 | 0) << 24) >>> 0;
    }
    this.W.ctx.putImageData(im, X, Y);
  }
  /* 每個像素的覆蓋率由它到線段的距離算出，同一筆內取最大值：重疊再多次，邊緣也不會變硬 */
  fillSegs(g) {
    const c = this.W.ctx, X = Math.max(0, Math.floor(g.l)), Y = Math.max(0, Math.floor(g.t)), w = Math.min(this.W.width, Math.ceil(g.r)) - X, h = Math.min(this.W.height, Math.ceil(g.u)) - Y;
    if (w <= 0 || h <= 0) return;
    const im = c.getImageData(X, Y, w, h), o = new Uint32Array(im.data.buffer), U = this.fine && !g.E ? unite(g.s) : null, s = U ? U.o : g.s, was = o.slice(), col = this.rgb[0] | this.rgb[1] << 8 | this.rgb[2] << 16, full = (col | 0xff000000) >>> 0, E = g.E, hd = this.b.k === 'stamp' && this.b.hd < .97 ? this.b.hd : 1, ex = E ? .5 / this.b.ro : 0;
    const A = new Int32Array(h), B = new Int32Array(h); // 每一列已經填滿的範圍，後面的線段可以跳過
    let lo, hi;
    for (let k = 0; k < s.length; k += 6) {
      const x0 = s[k] - X, y0 = s[k + 1] - Y, r0 = s[k + 2], dx = s[k + 3] - s[k], dy = s[k + 4] - s[k + 1], dr = s[k + 5] - r0, L = Math.hypot(dx, dy), ux = L ? dx / L : 0, uy = L ? dy / L : 0;
      const R = Math.max(r0, r0 + dr) + .5, I = Math.min(r0, r0 + dr) - .5;
      const span = (v, q) => { // 這一列上，離線段 q 以內的範圍（兩端的圓和中間的長方形）
        lo = Infinity; hi = -Infinity;
        let z = q * q - v * v;
        if (z >= 0) { z = Math.sqrt(z); lo = x0 - z; hi = x0 + z; }
        if (!L) return;
        z = q * q - (v - dy) * (v - dy);
        if (z >= 0) { z = Math.sqrt(z); lo = Math.min(lo, x0 + dx - z); hi = Math.max(hi, x0 + dx + z); }
        let a = -Infinity, b = Infinity;
        if (Math.abs(ux) > 1e-9) { const m = -v * uy / ux, n = (L - v * uy) / ux; a = Math.min(m, n); b = Math.max(m, n); } else if (v * uy < 0 || v * uy > L) return;
        if (Math.abs(uy) > 1e-9) { const m = v * ux / uy, n = q / Math.abs(uy); a = Math.max(a, m - n); b = Math.min(b, m + n); } else if (Math.abs(v) > q) return;
        if (a <= b) { lo = Math.min(lo, x0 + a); hi = Math.max(hi, x0 + b); }
      };
      const put = (a, b, v, i) => {
        for (let x = a; x < b; x++) {
          const p = x + .5 - x0;
          let t = L ? (p * ux + v * uy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const e = p - t * dx, f = v - t * dy, q = Math.sqrt(e * e + f * f), r = r0 + dr * t, n = ((Math.min(q + .5, r) - Math.max(q - .5, -r)) * 255 + .5) | 0;
          if (n > o[i + x] >>> 24) o[i + x] = (col | (n > 255 ? 255 : n) << 24) >>> 0;
        }
      };
      const f0 = U ? U.at[k / 3] : 0, fn = U ? U.at[k / 3 + 1] : 1, S = g.s;
      const putU = fn > 1 && ((a, b, v, i) => { const yy = i / w + .5; // 合併過的線段：最大值一定出現在投影點附近的三小段
        for (let x = a; x < b; x++) {
          const j = Math.floor(((x + .5 - x0) * ux + v * uy) / L * fn), e1 = Math.min(fn - 1, j + 1);
          let best = 0;
          for (let z = Math.min(fn - 1, Math.max(0, j - 1)); z <= e1 || z === 0; z++) {
            const c = f0 + z * 6, X0 = S[c] - X, Y0 = S[c + 1] - Y, r0 = S[c + 2], dx = S[c + 3] - S[c], dy = S[c + 4] - S[c + 1], L = Math.hypot(dx, dy), p = x + .5 - X0, V = yy - Y0;
            let t = L ? (p * (dx / L) + V * (dy / L)) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
            const e = p - t * dx, f = V - t * dy, q = Math.sqrt(e * e + f * f), n = ((Math.min(q + .5, r0) - Math.max(q - .5, -r0)) * 255 + .5) | 0;
            if (n > best) best = n;
          }
          if (best > o[i + x] >>> 24) o[i + x] = (col | (best > 255 ? 255 : best) << 24) >>> 0;
        }
      });
      let ax, ay, bx, by, sx, sy, M, px, py;
      if (E) { [ax, bx, ay, by] = E; sx = ax * dx + bx * dy; sy = ay * dx + by * dy; M = Math.hypot(sx, sy); px = M ? sx / M : 0; py = M ? sy / M : 0; }
      const spanE = (v, q) => { // 同 span，但在拉成正圓的座標裡算
        lo = Infinity; hi = -Infinity;
        const c = bx * v, d = by * v, z = ax * ax + ay * ay, disc = (e, f) => { const j = (ax * e + ay * f) / z, k = j * j - (e * e + f * f - q * q) / z; if (k >= 0) { const w = Math.sqrt(k); lo = Math.min(lo, x0 - j - w); hi = Math.max(hi, x0 - j + w); } };
        disc(c, d); if (!M) return; disc(c - sx, d - sy);
        let a = -Infinity, b = Infinity;
        const cut = (k, o, m, n) => { if (Math.abs(k) < 1e-9) { if (o < m || o > n) b = -Infinity; return; } const e = (m - o) / k, f = (n - o) / k; a = Math.max(a, Math.min(e, f)); b = Math.min(b, Math.max(e, f)); };
        cut(ax * px + ay * py, c * px + d * py, 0, M); cut(ay * px - ax * py, d * px - c * py, -q, q);
        if (a <= b) { lo = Math.min(lo, x0 + a); hi = Math.max(hi, x0 + b); }
      };
      const putS = (a, b, v, i) => { // 邊緣稍軟的圓
        for (let x = a; x < b; x++) {
          const p = x + .5 - x0;
          let t = L ? (p * ux + v * uy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const e = p - t * dx, f = v - t * dy, W = r0 + dr * t, c = W * (1 + hd) / 2, h = Math.max(.5, W * (1 - hd) / 2), z = clamp((Math.sqrt(e * e + f * f) - c + h) / (2 * h), 0, 1), n = ((1 - z * z * (3 - 2 * z)) * Math.min(1, W * 2) * 255 + .5) | 0;
          if (n > o[i + x] >>> 24) o[i + x] = (col | n << 24) >>> 0;
        }
      };
      const putE = (a, b, v, i) => {
        for (let x = a; x < b; x++) {
          const p = x + .5 - x0, e = ax * p + bx * v, f = ay * p + by * v;
          let t = M ? (e * px + f * py) / M : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
          let j = e - t * sx, k = f - t * sy, q = Math.sqrt(j * j + k * k);
          const r = r0 + dr * t;
          if (q > 1e-6) { j /= q; k /= q; } else { j = -py; k = px || 1; q = 0; }
          const u = ax * j + ay * k, w = bx * j + by * k, G = Math.sqrt(u * u + w * w), D = q / G, W = r / G; // 換回畫面上的距離
          let n;
          if (hd === 1) n = Math.min(D + .5, W) - Math.max(D - .5, -W);
          else { const c = W * (1 + hd) / 2, h = Math.max(.5, W * (1 - hd) / 2), t = clamp((D - c + h) / (2 * h), 0, 1); n = (1 - t * t * (3 - 2 * t)) * Math.min(1, W * 2); }
          n = (n * 255 + .5) | 0;
          if (n > o[i + x] >>> 24) o[i + x] = (col | (n > 255 ? 255 : n) << 24) >>> 0;
        }
      };
      const sp = E ? spanE : span, pt = E ? putE : hd < 1 ? putS : fn > 1 ? putU : put, Ro = E ? Math.max(r0, r0 + dr) + ex : R, Ri = E ? Math.min(r0, r0 + dr) * hd - ex : hd < 1 ? Math.min(r0, r0 + dr) * hd - .5 : I;
      for (let y = Math.max(0, Math.floor(Math.min(y0, y0 + dy) - R)), E = Math.min(h, Math.ceil(Math.max(y0, y0 + dy) + R) + 1); y < E; y++) {
        const v = y + .5 - y0, i = y * w;
        sp(v, Ro);
        if (lo > hi) continue;
        const a = clamp(Math.ceil(lo - .5), 0, w), b = clamp(Math.floor(hi - .5) + 1, 0, w);
        if (Ri > 0) sp(v, Ri); else lo = Infinity;
        const p = A[y], q = B[y];
        let m = b, n = b;
        if (lo <= hi && lo !== Infinity) { m = clamp(Math.ceil(lo - .5), a, b); n = clamp(Math.floor(hi - .5) + 1, m, b); }
        if (m > p && m < q) pt(a, Math.min(m, p), v, i); else if (a < p || a >= q) pt(a, m, v, i); else pt(Math.max(a, q), m, v, i);
        if (n < q && n > p) pt(q, b, v, i); else pt(n, b, v, i);
        if (n <= m) continue;
        if (m <= q && n >= p && q > p) { // 和填過的範圍相連：只補多出來的兩側
          if (m < p) { o.fill(full, i + m, i + p); A[y] = m; }
          if (n > q) { o.fill(full, i + q, i + n); B[y] = n; }
        } else { o.fill(full, i + m, i + n); if (n - m > q - p) { A[y] = m; B[y] = n; } }
      }
    }
    c.putImageData(im, X, Y);
    this.noteCells(X, Y, w, h, o, was);
  }
  /* 記下要更新的格子。大筆刷的筆身中間早就塗滿了，只記像素真的有變的格子，畫面就只需要重畫前緣 */
  noteCells(X, Y, w, h, o, was) {
    const C = this.cells, n = C.n;
    for (let j = Y >> CZ; j << CZ < Y + h; j++) for (let i = X >> CZ; i << CZ < X + w; i++) {
      if (C.f[j * n + i]) continue;
      let hit = false;
      const a = Math.max(0, (i << CZ) - X), b = Math.min(w, (i + 1 << CZ) - X);
      for (let y = Math.max(0, (j << CZ) - Y), E = Math.min(h, (j + 1 << CZ) - Y); y < E && !hit; y++) for (let p = y * w + a, e = y * w + b; p < e; p++) if (o[p] !== was[p]) { hit = true; break; }
      if (hit) { C.f[j * n + i] = 1; C.on = true; }
    }
  }
  step(p, len) { return Math.max(.6, this.b.sp * Math.max(this.size(p, len), this.b.sz * .06)); }
  dot(x, y, p, solo, len = this.len) {
    const b = this.b, c = this.W.ctx, s = solo ? b.sz * (1 - b.ps + b.ps * p) : this.size(p, len);
    if (s < .2) return;
    if (this.hard) {
      const r = Math.max(.4, s / 2);
      this.cover(x, y, r, x, y, r);
      this.mark(x, y, s);
      return;
    }
    const al = b.fl * (1 - b.po + b.po * p);
    if (b.k === 'liq') return this.push(x, y, s / 2, al, solo);
    if (b.k === 'blur' || b.k === 'smudge') return this.drag(x, y, s, al);
    const hide = this.vr && !solo && (len < this.vr[0] || len > this.vr[1]); // 亂數照常往下走，留下的部分才不會變
    for (let i = 0; i < b.ct; i++) {
      let px = x, py = y, ps = s * b.pz, col = this.c, ang = b.an * Math.PI / 180 + (b.fa ? this.ang : 0);
      if (b.sc) { const a = this.rnd() * 6.2832, r = Math.sqrt(this.rnd()) * s * b.sc; px += Math.cos(a) * r; py += Math.sin(a) * r; }
      if (b.jt) ps *= 1 - b.jt * this.rnd();
      if (b.ra) ang += (this.rnd() - .5) * 6.2832 * b.ra;
      if (b.cj) {
        const [h, sa, v] = this.hsv, k = Math.floor(this.rnd() * 9) / 4 - 1;
        col = rgb2hex(...hsv2rgb((h + k * b.cj * 60 + 360) % 360, clamp(sa * (1 + k * b.cj * .4), 0, 1), clamp(v * (1 - Math.abs(k) * b.cj * .25), 0, 1)));
      }
      if (hide) continue;
      if (this.fog) { this.mist(px, py, ps / 2, al); this.mark(px, py, ps / 2 + 1); continue; }
      let tip;
      if (b.k === 'mix') tip = this.mixTip(px, py, ps);
      else tip = tipFor(b, col, b.sz * b.pz, ps);
      const half = ps / 2 * (tip.width / (tip.width - 2)), f = () => {
        c.translate(px, py);
        if (ang) c.rotate(ang);
        if (b.ro < 1) c.scale(1, b.ro);
        c.globalAlpha = al;
        c.drawImage(tip, -half, -half, half * 2, half * 2);
        c.setTransform(1, 0, 0, 1, 0, 0); // 筆劃用的畫布平常不帶變形；比 save／restore 省時間
        c.globalAlpha = 1;
      };
      if (this.mats) for (const m of this.mats) { c.transform(...m); f(); } else f();
      this.mark(px, py, half + 1, half * 1.42 + 2); // 方形筆尖轉向時四角會超出去
    }
  }
  /* 混色：取樣畫布顏色，與筆上的顏料混合 */
  mixTip(x, y, s) {
    const b = this.b, W = this.W, X = Math.round(x) - 1, Y = Math.round(y) - 1;
    let r = 0, g = 0, bl = 0, a = 0;
    if (X >= 0 && Y >= 0 && X < W.width - 3 && Y < W.height - 3) {
      const d = W.ctx.getImageData(X, Y, 3, 3).data;
      for (let i = 0; i < 36; i += 4) { const k = d[i + 3]; r += d[i] * k; g += d[i + 1] * k; bl += d[i + 2] * k; a += k; }
    }
    const own = this.rgb;
    if (!this.car) this.car = own.slice();
    if (a > 60) {
      const k = (1 - b.ln * .92) * Math.min(1, a / 2295), t = [r / a, g / a, bl / a];
      this.car = this.car.map((v, i) => v + (t[i] - v) * k);
    }
    const col = own.map((v, i) => v + (this.car[i] - v) * b.mx), base = tipFor(b, '#000000', b.sz, s), t = this.doc.dab(base.width), q = t.ctx, ink = rgb2hex(...col);
    if (t.of === base && t.ink === ink) return t; // 和上一個筆印同色：沿用上好色的筆尖
    t.of = base; t.ink = ink;
    q.globalCompositeOperation = 'copy';
    q.drawImage(base, 0, 0);
    q.globalCompositeOperation = 'source-in';
    q.fillStyle = ink;
    q.fillRect(0, 0, t.width, t.height);
    return t;
  }
  /* 指尖塗抹與模糊 */
  drag(x, y, s, al) {
    const b = this.b, S = Math.max(4, Math.ceil(s)), t = this.doc.dab(S), q = t.ctx, W = this.W, c = W.ctx, pv = this.pv || [x, y];
    t.of = null;
    const sx = b.k === 'smudge' ? pv[0] : x, sy = b.k === 'smudge' ? pv[1] : y;
    q.globalCompositeOperation = 'copy';
    if (b.k === 'blur') {
      const z = Math.max(2, Math.ceil(S / 4)), u = this.doc.dab2(z);
      u.ctx.globalCompositeOperation = 'copy';
      u.ctx.drawImage(W, x - S / 2, y - S / 2, S, S, 0, 0, z, z);
      q.drawImage(u, 0, 0, z, z, 0, 0, S, S);
    } else q.drawImage(W, sx - S / 2, sy - S / 2, S, S, 0, 0, S, S);
    q.globalCompositeOperation = 'destination-in';
    const tip = getTip(b, '#000000', b.sz);
    q.drawImage(tip, 0, 0, S, S);
    c.globalAlpha = al;
    if (b.k === 'blur' || this.pv) c.drawImage(t, 0, 0, S, S, x - S / 2, y - S / 2, S, S);
    c.globalAlpha = 1;
    this.pv = [x, y];
    this.mark(x, y, S / 2 + 1);
  }
  /* 液化：累積位移場（格點 g 像素一格），畫面永遠由下筆前的原圖一次取樣而來，反覆推也不會越來越糊 */
  push(x, y, r, al, solo) {
    const W = this.W, w = W.width, h = W.height, md = this.b.lq, pv = this.pv;
    this.pv = [x, y];
    if (!this.org) {
      this.org = W.ctx.getImageData(0, 0, w, h);
      const g = this.g = this.b.sz < 48 ? 2 : this.b.sz < 320 ? 4 : 8;
      this.gw = Math.ceil(w / g) + 2; this.gh = Math.ceil(h / g) + 2;
      this.dx = new Float32Array(this.gw * this.gh); this.dy = new Float32Array(this.gw * this.gh);
    }
    if (!md && !pv) return;
    const mx = md ? 0 : (x - pv[0]) * al, my = md ? 0 : (y - pv[1]) * al, k = (md === 2 ? -.07 : .07) * al * (solo ? 4 : 1);
    if (!md && !mx && !my) return;
    const { g, gw, gh, dx, dy } = this, a = Math.max(0, Math.ceil((x - r) / g)), b = Math.min(gw - 1, Math.floor((x + r) / g)), c = Math.max(0, Math.ceil((y - r) / g)), d = Math.min(gh - 1, Math.floor((y + r) / g)), n = b - a + 1;
    if (n < 1 || d < c) return;
    const X = new Float32Array(n * (d - c + 1)), Y = new Float32Array(X.length), rr = r * r;
    for (let j = c, q = 0; j <= d; j++) for (let i = a; i <= b; i++, q++) {
      const ox = i * g - x, oy = j * g - y, t = 1 - (ox * ox + oy * oy) / rr, o = j * gw + i;
      if (t <= 0) { X[q] = dx[o]; Y[q] = dy[o]; continue; }
      const f = t * t, vx = md ? ox * k * f : mx * f, vy = md ? oy * k * f : my * f;
      const u = clamp(i - vx / g, 0, gw - 1.001), v = clamp(j - vy / g, 0, gh - 1.001), ui = Math.floor(u), vi = Math.floor(v), fu = u - ui, fv = v - vi, p = vi * gw + ui; // 沿用該處原本的位移，再加上這次的
      X[q] = (dx[p] * (1 - fu) + dx[p + 1] * fu) * (1 - fv) + (dx[p + gw] * (1 - fu) + dx[p + gw + 1] * fu) * fv + vx;
      Y[q] = (dy[p] * (1 - fu) + dy[p + 1] * fu) * (1 - fv) + (dy[p + gw] * (1 - fu) + dy[p + gw + 1] * fu) * fv + vy;
    }
    for (let j = c, q = 0; j <= d; j++, q += n) { dx.set(X.subarray(q, q + n), j * gw + a); dy.set(Y.subarray(q, q + n), j * gw + a); }
    this.mark(x, y, r + g);
  }
  warp(r) {
    if (r.w <= 0 || r.h <= 0) return;
    const { g, gw, dx, dy, org, op } = this, S = org.data, w = org.width, h = org.height, im = new ImageData(r.w, r.h), o = im.data, c = this.W.ctx;
    for (let y = 0, q = 0; y < r.h; y++) {
      const gy = (r.y + y + .5) / g, j = Math.floor(gy), fv = gy - j;
      for (let x = 0; x < r.w; x++, q += 4) {
        const gx = (r.x + x + .5) / g, i = Math.floor(gx), fu = gx - i, p = j * gw + i, s = ((r.y + y) * w + r.x + x) * 4;
        const k0 = (1 - fu) * (1 - fv), k1 = fu * (1 - fv), k2 = (1 - fu) * fv, k3 = fu * fv;
        const vx = dx[p] * k0 + dx[p + 1] * k1 + dx[p + gw] * k2 + dx[p + gw + 1] * k3, vy = dy[p] * k0 + dy[p + 1] * k1 + dy[p + gw] * k2 + dy[p + gw + 1] * k3;
        if (vx * vx + vy * vy < 1e-6) { o[q] = S[s]; o[q + 1] = S[s + 1]; o[q + 2] = S[s + 2]; o[q + 3] = S[s + 3]; continue; }
        const u = clamp(r.x + x - vx, 0, w - 1), v = clamp(r.y + y - vy, 0, h - 1), ui = Math.floor(u), vi = Math.floor(v), a = u - ui, b = v - vi, t = (vi * w + ui) * 4, e = ui + 1 < w ? 4 : 0, n = vi + 1 < h ? w * 4 : 0;
        const a0 = S[t + 3] * (1 - a) * (1 - b), a1 = S[t + e + 3] * a * (1 - b), a2 = S[t + n + 3] * (1 - a) * b, a3 = S[t + n + e + 3] * a * b, A = a0 + a1 + a2 + a3;
        if (A < .5) { if (op.al) { o[q] = S[s]; o[q + 1] = S[s + 1]; o[q + 2] = S[s + 2]; o[q + 3] = S[s + 3]; } continue; }
        for (let m = 0; m < 3; m++) o[q + m] = (S[t + m] * a0 + S[t + e + m] * a1 + S[t + n + m] * a2 + S[t + n + e + m] * a3) / A + .5;
        o[q + 3] = op.al ? S[s + 3] : A + .5;
      }
    }
    if (!op.s || op.sf) { c.putImageData(im, r.x, r.y); return; }
    c.putImageData(org, 0, 0, r.x, r.y, r.w, r.h); // 有選取範圍：先還原，再只換掉範圍內
    const t = mk(r.w, r.h);
    t.ctx.putImageData(im, 0, 0);
    c.save(); c.clip(selPath(op.s), 'evenodd'); c.clearRect(r.x, r.y, r.w, r.h); c.drawImage(t, r.x, r.y); c.restore();
  }
  /* 將這一筆疊到目標（已含圖層內容）上 */
  drawTo(ctx, r) {
    if (r.w <= 0 || r.h <= 0) return;
    const b = this.b, op = this.op, m = op.s && op.sf ? softMask(op.s, op.sf, this.W.width, this.W.height) : null;
    if (this.direct) { if (m) softMix(ctx, this, m, r, this.doc.T); else this.put(ctx, r); return; }
    let src = this.W;
    const wet = b.we && !this.fog;
    if (b.tx || wet || m || (this.K && meet(r, this.K))) {
      const T = this.doc.T, t = T.ctx;
      this.put(t, r);
      if (wet) {
        const im = t.getImageData(r.x, r.y, r.w, r.h), d = im.data, lut = this.lut || (this.lut = Uint8Array.from({ length: 256 }, (_, i) => {
          const a = i / 255, w = a < .3 ? a / .3 : 1 - b.we * .62 * Math.min(1, (a - .3) / .35);
          return 255 * w;
        }));
        for (let i = 3; i < d.length; i += 4) if (d[i]) d[i] = lut[d[i]];
        t.putImageData(im, r.x, r.y);
      }
      if (b.tx) {
        t.save();
        t.globalCompositeOperation = 'destination-in';
        t.beginPath(); t.rect(r.x, r.y, r.w, r.h); t.clip();
        t.fillStyle = t.createPattern(getTex(b.tx, b.ta), 'repeat');
        t.fillRect(r.x, r.y, r.w, r.h);
        t.restore();
      }
      if (m) softKeep(t, m, r);
      src = T;
    }
    ctx.save();
    if (op.s && !m) ctx.clip(selPath(op.s), 'evenodd');
    ctx.globalAlpha = num(op.a, 0, 1, 1);
    ctx.globalCompositeOperation = this.er ? 'destination-out' : op.al ? 'source-atop' : 'source-over';
    blit(ctx, src, r);
    ctx.restore();
  }
  flush() { this.ink(); const d = this.dirty; if (this.org && !d.empty) this.warp(d.int(this.W.width, this.W.height)); this.all.join(d); this.span.or(this.cells); const r = new Rect().join(d); d.reset(); return r; }
  free() {
    this.W.ctx.restore();
    const D = this.doc; // 只清畫過的格子。不能再用外框裁小：筆尖轉動時四角會超出外框，沒清掉就會混進之後的筆劃
    this.span.or(this.cells);
    const rs = this.span.runs({ x: 0, y: 0, w: D.w, h: D.h }).map(q => D.grow(q, 2));
    if (this.fog) { for (const q of rs) for (let y = q.y; y < q.y + q.h; y++) this.fog.fill(0, y * D.w + q.x, y * D.w + q.x + q.w); if (D.fogs.length < 2) D.fogs.push(this.fog); this.fog = null; }
    D.release(this.W, this.direct ? undefined : rs);
  }
}
function opPoints(op) { return op._p || (op._p = dec(op.p, 3)); }
function strokeTrace(op) { // 筆劃實際走過的路徑 [x, y, 筆壓, 累計長度]…，與畫出來的完全一致
  if (op._tr) return op._tr;
  const s = Object.create(Stroke.prototype), p = opPoints(op);
  Object.assign(s, { op, dry: true, n: 0, len: 0, tr: [p[0] / 4, p[1] / 4, p[2] / 255, 0] });
  for (let i = 0; i + 2 < p.length; i += 3) s.add(p[i] / 4, p[i + 1] / 4, p[i + 2] / 255);
  if (s.n > 1) s.end();
  return op._tr = Float32Array.from(s.tr);
}
function runStroke(doc, op, src) {
  const p = opPoints(op), s = new Stroke(doc, op, src);
  if (s.b.to) { // 收筆需要先知道總長
    s.dry = true;
    for (let i = 0; i + 2 < p.length; i += 3) s.add(p[i] / 4, p[i + 1] / 4, p[i + 2] / 255);
    if (s.n > 1) s.end();
    s.total = s.len; s.len = 0; s.n = 0; s.dry = false;
  }
  for (let i = 0; i + 2 < p.length; i += 3) s.add(p[i] / 4, p[i + 1] / 4, p[i + 2] / 255);
  if (s.n) s.end();
  s.flush();
  return s;
}

/* ---------- 濾鏡在背景計算。讀寫大畫布也要分段，主執行緒才不會卡住 ---------- */
const breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
/* 由上到下分段處理 r：f(一段矩形)。每段約 8 毫秒，段落之間讓畫面和筆先走。ok() 傳回 false 就中止 */
async function bands(r, f, ok) {
  let n = 32, t0 = performance.now();
  for (let y = r.y; y < r.y + r.h;) {
    const h = Math.min(n, r.y + r.h - y), t = performance.now();
    f({ x: r.x, y, w: r.w, h });
    y += h;
    const e = performance.now();
    n = clamp(Math.round(h * 8 / Math.max(.2, e - t)), 8, h * 2);
    if (e - t0 > 8) { await breathe(); if (ok && !ok()) return false; t0 = performance.now(); }
  }
  return true;
}
const wake = c => { c.ctx.clearRect(0, 0, 1, 1); settled(c); };
const fresh = async (w, h) => { await breathe(); const c = mk(w, h); wake(c); await breathe(); return c; }; // 新的大畫布第一次使用要配置記憶體，單獨佔一段
/* 整張畫布變形後，四條斜邊經過的小格子（RIM 見方）。斜邊的平滑從最上面一路算下來，分段畫會差一點，所以這些格子要一次畫完 */
const RIM = 32;
function rimCells(m, W, H) {
  const nx = Math.ceil(W / RIM), ny = Math.ceil(H / RIM), on = new Uint8Array(nx * ny), P = [[0, 0], [W, 0], [W, H], [0, H]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  on[0] = on[nx * ny - 1] = 1; // 剪裁範圍的外框要和整張畫布一樣大，斜邊才會從同一個地方算起
  for (let i = 0; i < 4; i++) {
    const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % 4], lo = Math.min(y0, y1), hi = Math.max(y0, y1);
    for (let j = Math.max(0, Math.floor((lo - 6) / RIM)); j < ny && j * RIM <= hi + 6; j++) { // 每一排格子：斜邊在這幾列裡的左右範圍
      const a = clamp(j * RIM - 6, lo, hi), b = clamp((j + 1) * RIM + 6, lo, hi), at = y => hi - lo < 1e-9 ? null : x0 + (y - y0) * (x1 - x0) / (y1 - y0), u = at(a) ?? x0, v = at(b) ?? x1;
      for (let k = Math.max(0, Math.floor((Math.min(u, v) - 6) / RIM)); k < nx && k * RIM <= Math.max(u, v) + 6; k++) on[j * nx + k] = 1;
    }
  }
  return { clip(c, b, inside) { // 剪裁到 b 裡面、屬於（inside）或不屬於這些格子的地方
    c.beginPath();
    for (let j = Math.floor(b.y / RIM); j < ny && j * RIM < b.y + b.h; j++) {
      const y = Math.max(b.y, j * RIM), h = Math.min(b.y + b.h, (j + 1) * RIM) - y;
      for (let k = 0; k < nx;) { const v = on[j * nx + k]; let e = k + 1; while (e < nx && on[j * nx + e] === v) e++; if (!!v === inside) c.rect(k * RIM, y, Math.min(W, e * RIM) - k * RIM, h); k = e; }
    }
    c.clip();
  } };
}
/* 直向切成 512 列一塊的畫布。一次配置一大片記憶體會卡住，切開就能分段做 */
class Tiles {
  constructor(w, h) { this.width = w; this.height = h; this.t = []; for (let y = 0; y < h; y += 512) this.t.push(null); }
  at(i) { return this.t[i] || (this.t[i] = mk(this.width, Math.min(512, this.height - i * 512))); }
  each(r, f) { for (let i = r.y >> 9; i << 9 < r.y + r.h; i++) { const y = i << 9, a = Math.max(r.y, y), b = Math.min(r.y + r.h, y + 512); f(this.at(i), a, b - a, y); } } // f(畫布, 起始列, 列數, 這塊的上緣)
  draw(c, sx, sy, w, h, x, y) { this.each({ y: sy, h }, (t, a, n, o) => c.drawImage(t, sx, a - o, w, n, x, y + a - sy, w, n)); }
}
const putTiles = async (d, r, ok) => {
  const T = new Tiles(r.w, r.h);
  return await bands({ x: 0, y: 0, w: r.w, h: r.h }, q => T.each(q, (t, a, n, o) => t.ctx.putImageData(new ImageData(d.subarray(a * r.w * 4, (a + n) * r.w * 4), r.w, n), 0, a - o)), ok) ? T : null;
};
const drawKey = (c, k) => { if (k.c instanceof Tiles) k.c.draw(c, 0, 0, k.c.width, k.c.height, k.x, k.y); else if (k.c) c.drawImage(k.c, k.x, k.y); };
const putBands = async (d, r, ok) => { // 像素 → 畫布
  const c = await fresh(r.w, r.h);
  return await bands({ x: 0, y: 0, w: r.w, h: r.h }, q => c.ctx.putImageData(new ImageData(d.subarray(q.y * r.w * 4, (q.y + q.h) * r.w * 4), r.w, q.h), 0, q.y), ok) ? c : null;
};
/* 一條背景工作線。Worker 不能用時改在主執行緒算，結果相同 */
class FxLine {
  constructor() {
    this.n = 0; this.wait = new Map(); this.q = []; this.on = null;
    const local = () => { if (this.on || this.dead) return; FxLine.bad = true; if (this.w) this.w.terminate(); this.w = null; const f = fxServer(m => this.got(m)); this.on = m => setTimeout(() => { if (!this.dead) f(m); }); this.flush(); };
    if (FxLine.bad || typeof Worker === 'undefined') { local(); return; }
    try {
      const w = this.w = new Worker(FxLine.url || 'filters.js');
      w.onmessage = e => { if (e.data.ready) { if (this.on) return; clearTimeout(this.t); this.on = (m, tr) => w.postMessage(m, tr); this.flush(); } else this.got(e.data); };
      w.onerror = e => { if (e.preventDefault) e.preventDefault(); if (this.on) this.kill('背景計算中斷'); else local(); };
      this.t = setTimeout(local, 8000);
    } catch { local(); }
  }
  flush() { for (const [m, t] of this.q.splice(0)) this.on(m, t); }
  post(m, t = []) { if (this.dead) return; if (this.on) this.on(m, t); else this.q.push([m, t]); }
  ask(m, t) { return new Promise((ok, no) => { if (this.dead) { no(new Error('已取消')); return; } m.n = ++this.n; this.wait.set(m.n, { ok, no }); this.post(m, t); }); }
  got(m) { const p = this.wait.get(m.n); if (!p) return; this.wait.delete(m.n); if (m.err) p.no(new Error(m.err)); else p.ok(m.q); }
  kill(why) { if (this.dead) return; this.dead = true; clearTimeout(this.t); if (this.w) this.w.terminate(); this.q = []; for (const p of this.wait.values()) p.no(new Error(why || '已取消')); this.wait.clear(); }
}
/* 把畫布的 r 這塊分段送給工作線當底圖 */
async function sendBase(lines, cv, r, ok) {
  const q = r || { x: 0, y: 0, w: 1, h: 1 };
  for (const l of lines) l.post({ t: 'base', x: q.x, y: q.y, w: q.w, h: q.h });
  if (!r) return true;
  return bands(r, b => { const d = cv.ctx.getImageData(b.x, b.y, b.w, b.h).data, o = (b.y - r.y) * r.w * 4; lines.forEach((l, i) => { const e = i < lines.length - 1 ? d.slice() : d; l.post({ t: 'rows', d: e, o }, [e.buffer]); }); }, ok);
}
const selRect = (s, f, w, h) => { const q = new Rect(), n = f ? Math.max(1, Math.round(f / 3)) * 3 + 1 : 1; for (const p of s) { const a = dec(p, 2); for (let i = 0; i + 1 < a.length; i += 2) q.add(a[i] / 2, a[i + 1] / 2, n); } return q.empty ? null : q.int(w, h); };

/* 色調補償圖層 aj = { k: 種類, v: 參數 } */
const ADJ = ['hsl', 'bc', 'lv', 'curve', 'cb', 'gm', 'post', 'thr', 'gray', 'inv'];
function cleanAdj(a) {
  if (!a || typeof a !== 'object' || !ADJ.includes(a.k)) return null;
  if (a.k !== 'curve') return { k: a.k, v: filterVals(a.k, a.v) };
  return { k: 'curve', v: [0, 1, 2, 3].map(i => { const c = Array.isArray(a.v) && a.v[i]; return Array.isArray(c) && c.length >= 4 && c.length <= 40 && c.length % 2 === 0 && c.every(n => typeof n === 'number' && n >= 0 && n <= 255) ? c.slice() : [0, 0, 255, 255]; }) };
}

/* ---------- 選取範圍 → 遮罩（漫延與描輪廓在 filters.js） ---------- */
const selEdge = (sel, r = new Rect()) => { for (const s of sel) { const a = dec(s, 2); for (let i = 0; i + 1 < a.length; i += 2) r.add(a[i] / 2, a[i + 1] / 2, 0); } return r; }; // 選取範圍的外框
function selPatch(sel, r, w, h) { // 畫布（w×h）上 r 這塊的遮罩
  const m = new Uint8Array(r.w * r.h), q = selEdge(sel).int(w, h), a = Math.max(q.x, r.x), b = Math.max(q.y, r.y), W = Math.min(q.x + q.w, r.x + r.w) - a, e = Math.min(q.y + q.h, r.y + r.h);
  if (W <= 0 || e <= b) return m;
  const x = mk(w, q.h).ctx; // 整寬、從外框上緣畫起，邊緣才會和畫在整張上完全相同；分段畫會差一點
  x.translate(0, -q.y); x.fill(selPath(sel), 'evenodd');
  for (let y = b; y < e; y += 512) { // 分段讀，不必一次拿整張
    const n = Math.min(512, e - y), d = new Uint32Array(x.getImageData(a, y - q.y, W, n).data.buffer);
    for (let v = 0, k = 0; v < n; v++) for (let i = (y + v - r.y) * r.w + a - r.x, z = i + W; i < z; i++) m[i] = d[k++] >>> 31; // 不透明度 128 以上
  }
  return m;
}
const selMask = (sel, w, h) => selPatch(sel, { x: 0, y: 0, w, h }, w, h); // 整張的遮罩

/* ---------- 文件與圖層 ---------- */
const BLENDS = [
  ['source-over', '一般', 'norm'], ['darken', '變暗', 'dark'], ['multiply', '色彩增值', 'mul '], ['color-burn', '加深顏色', 'idiv'],
  ['lighten', '變亮', 'lite'], ['screen', '濾色', 'scrn'], ['color-dodge', '加亮顏色', 'div '], ['lighter', '相加（發光）', 'lddg'],
  ['overlay', '覆蓋', 'over'], ['soft-light', '柔光', 'sLit'], ['hard-light', '實光', 'hLit'], ['difference', '差異化', 'diff'],
  ['exclusion', '排除', 'smud'], ['hue', '色相', 'hue '], ['saturation', '彩度', 'sat '], ['color', '顏色', 'colr'], ['luminosity', '明度', 'lum ']
];
const BLEND_SET = new Set(BLENDS.map(b => b[0]));
const gco = b => b === 'pass' ? 'source-over' : b;
const opLess = (a, b) => a.t < b.t || (a.t === b.t && a.i < b.i);

/* 多色漸層：[[位置 0～1000, '#rrggbb' 或 '#rrggbbaa']…]，由小到大；格式不對傳回 null */
function gradStops(a) {
  if (!Array.isArray(a) || a.length < 2 || a.length > 16 || !a.every(s => Array.isArray(s) && typeof s[0] === 'number' && isFinite(s[0]) && typeof s[1] === 'string' && /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(s[1]))) return null;
  return a.map(s => [clamp(Math.round(s[0]), 0, 1000), s[1]]).sort((p, q) => p[0] - q[0]);
}
/* 依起點、終點建立漸層。rp：1 重複、2 折返，會延伸到蓋住整張畫布 */
function makeGrad(c, [x0, y0, x1, y1], rad, st, rp, W, H) {
  let dx = x1 - x0, dy = y1 - y0, L = Math.max(.1, Math.hypot(dx, dy));
  if (rp && L < 8) { dx = L > .1 ? dx * 8 / L : 8; dy = L > .1 ? dy * 8 / L : 0; L = 8; } // 重複時每段至少 8 像素
  let a = 0, b = 1;
  if (rp) {
    const at = [[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => rad ? Math.hypot(x - x0, y - y0) / L : ((x - x0) * dx + (y - y0) * dy) / (L * L));
    a = rad ? 0 : Math.min(0, Math.floor(Math.min(...at))); b = Math.max(1, Math.ceil(Math.max(...at)));
    if (b - a > 2000) { a = Math.max(a, -1000); b = Math.min(b, 1000); } // 起點離畫布很遠時不無限重複
  }
  const g = rad ? c.createRadialGradient(x0, y0, 0, x0, y0, L * b) : c.createLinearGradient(x0 + dx * a, y0 + dy * a, x0 + dx * b, y0 + dy * b), n = b - a;
  for (let i = 0; i < n; i++) for (const s of rp === 2 && (i + a) & 1 ? st.map(s => [1000 - s[0], s[1]]).reverse() : st) g.addColorStop(Math.min(1, (i + s[0] / 1000) / n), s[1]);
  return g;
}
class Layer {
  constructor(doc, id) { this.doc = doc; this.id = id; this.cv = mk(doc.w, doc.h); this.ops = []; this.keys = []; this.pre = []; this.m = null; this.rev = 0; this.box = new Rect(); }
}
class Doc {
  constructor(w, h, bg) {
    this.w = w; this.h = h; this.bg = bg;
    this.layers = new Map(); this.known = new Map(); this.pool = []; this.dabs = new Map();
    this.comp = mk(w, h);
    this.T = mk(w, h); this.L = mk(w, h); 
    this.active = new Set(); // 進行中的筆劃 {l, s}
    this.over = null;        // 變形 / 濾鏡預覽 {l, draw(ctx, r)}
    this.dirty = Rect.full(w, h); this.cells = new Cells(w, h); this.fine = new Cells(w, h, FZ); this.whole = true;
    this.bg2 = false;        // 濾鏡是否在背景計算（只有正在編輯的畫布）
    this.lazy = new Cells(w, h); this.turn = 0; this.px = 1.3e5; // 可以分幾幀慢慢更新的格子
    this.show = null;        // 畫面上看到的畫布；comp 留在記憶體負責合成與取色
    this.vers = 0;           // 畫面內容每次要更新就加 1
    this.veil = false;       // 大範圍的更新正分幾幀算，算完才一次換到 show
    this.bigAt = -1e9;       // 上次大範圍更新的時間
    this.stale = false;      // show 上還留著拖曳預覽，要用 comp 蓋回去
  }
  tmp() { return this.pool.pop() || mk(this.w, this.h); }
  release(c, rs = [{ x: 0, y: 0, w: this.w, h: this.h }]) { c.ctx.setTransform(1, 0, 0, 1, 0, 0); c.ctx.globalCompositeOperation = 'source-over'; c.ctx.globalAlpha = 1; for (const r of rs) c.ctx.clearRect(r.x, r.y, r.w, r.h); if (this.pool.length < 4) this.pool.push(c); }
  dabOf(tag, n) { const k = tag + n; let c = this.dabs.get(k); if (!c) { if (this.dabs.size > 60) this.dabs.clear(); this.dabs.set(k, c = mk(n, n)); } return c; }
  dab(n) { return this.dabOf('a', n); }
  fog() { this.fogs = this.fogs || []; return this.fogs.pop() || new Uint16Array(this.w * this.h); } // 每個格子都是 0
  dab2(n) { return this.dabOf('b', n); }
  layer(id) { let l = this.layers.get(id); if (!l) { this.layers.set(id, l = new Layer(this, id)); if (this.bg2) this.prime(); } return l; }
  /* 圖層樹：上層資料夾 id（最外層為 ''）→ 由下到上的圖層。資料夾不存在或循環時視為在最外層 */
  tree() {
    const all = [...this.layers.values()].filter(l => l.m && !l.m.del).sort((a, b) => a.m.o - b.m.o || (a.id < b.id ? -1 : 1)), live = all.filter(l => !l.m.mo), T = new Map([['', []]]);
    const by = new Map(live.map(l => [l.id, l])), get = l => { const p = l.m.pa ? by.get(l.m.pa) : null; return p && p.m.fo ? p : null; };
    for (const l of live) l.mask = null;
    for (const k of all) if (k.m.mo) { const o = by.get(k.m.mo); if (o && !o.mask) o.mask = k; } // 蒙版：本身也是一個圖層，有顏色的地方代表隱藏
    for (const l of live) {
      const p = get(l);
      let n = 0;
      for (let q = p; q && n < 60; q = get(q)) n = q === l ? 99 : n + 1;
      l.up = n < 60 ? p : null;
      const k = l.up ? l.up.id : '';
      if (!T.has(k)) T.set(k, []);
      T.get(k).push(l);
    }
    return T;
  }
  order() { // 由下到上；資料夾排在內容物上方
    const T = this.tree(), out = [], go = (k, d) => { for (const l of T.get(k) || []) { l.d = d; if (l.m.fo) go(l.id, d + 1); out.push(l); } };
    go('', 0);
    return out;
  }
  buf(tag, r) { // 各層資料夾各自的合成暫存
    this.bufs = this.bufs || new Map();
    let c = this.bufs.get(tag);
    if (!c) this.bufs.set(tag, c = mk(this.w, this.h));
    c.ctx.clearRect(r.x, r.y, r.w, r.h);
    return c;
  }
  touch(r) { this.vers++; if (!r) this.whole = true; else if (r.cells) this.cells.or(r.cells); else if (!r.empty) this.cells.box(r.a, r.b, r.c, r.d); this.dirty.join(r || Rect.full(this.w, this.h)); }
  /* 圖形預覽用：只更新線條附近的 64×64 小格。細線用 128 的格子更新，大多是沒有變的像素。
     只用在途中，放手後照常用 128 的格子重新合成 */
  touchFine(f, r) { if (r.empty) return; this.vers++; this.fine.or(f); this.dirty.join(r); }
  coarse() { // 有別的地方也要更新：併回 128 的格子
    const { n, m, f } = this.fine;
    if (!this.fine.on) return;
    for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) if (f[y * n + x]) this.cells.f[(y >> CZ - FZ) * this.cells.n + (x >> CZ - FZ)] = 1;
    this.cells.on = true; this.fine.clear();
  }
  /* 整張改成慢慢更新。畫面已經由別的方式顯示正確的樣子時用 */
  putOff() { this.dirty.reset(); this.cells.clear(); this.fine.clear(); this.whole = false; this.touchSoon(); }
  touchSoon(r) { if (r && r.empty) return; this.vers++; if (r) this.lazy.box(r.a, r.b, r.c, r.d); else { this.lazy.f.fill(1); this.lazy.on = true; } } // 整張都要更新，但可以分幾幀做：看得到的先
  some(all) { // 把排隊的格子搬一部分到這一幀。從上次停下的地方繼續，一直有新的更新時下半部才不會輪不到
    const z = this.lazy, { n, m, f } = z;
    if (!z.on) return;
    if (all) { this.cells.or(z); this.dirty.join(Rect.full(this.w, this.h)); z.clear(); return; }
    const e = this.eye, see = e && meet(e, { x: 0, y: 0, w: this.w, h: this.h }), X0 = see ? see.x >> CZ : 0, X1 = see ? see.x + see.w - 1 >> CZ : n - 1, Y0 = see ? see.y >> CZ : 0, Y1 = see ? see.y + see.h - 1 >> CZ : m - 1;
    let left = this.px;
    const q = new Rect(), row = (y, a, b) => { for (let x = a; x <= b; x++) if (f[y * n + x]) { if (left <= 0) return false; f[y * n + x] = 0; this.cells.f[y * n + x] = 1; left -= 1 << CZ * 2; q.add((x << CZ) + 64, (y << CZ) + 64, 62); } return true; }; // 傳回這一列做完了沒
    for (let i = 0, H = Y1 - Y0 + 1, s = this.turn > Y0 && this.turn <= Y1 ? this.turn : Y0; i < H && left > 0; i++) { const y = Y0 + (s - Y0 + i) % H; this.turn = row(y, X0, X1) ? y + 1 : y; }
    for (let y = 0; y < m && left > 0; y++) row(y, 0, n - 1);
    if (!q.empty) { this.cells.on = true; this.dirty.join(q); } else z.on = false;
  }
  take(s, d) { // 把進行中筆劃剛畫好的範圍 d 記到要更新的格子
    if (d.empty) return;
    this.cells.or(s.cells); this.dirty.join(d); s.cells.clear();
  }
  drop(s) { // 收筆：最後一段與尾段蓋到的地方都要更新
    this.take(s, s.flush());
    const t = s.settle();
    if (s.tail && s.tail.on) { this.cells.or(s.tail); s.tail.clear(); this.dirty.join(t); } else if (!t.empty) this.touch(t);
  }
  open() { // 建立顯示用的畫布。不設 willReadFrequently，才會放在顯示卡上，更新一小格不必整張重新上傳
    const c = this.show = document.createElement('canvas');
    c.width = this.w; c.height = this.h; c.ctx = c.getContext('2d');
    c.addEventListener('contextrestored', () => this.copy());
    return c;
  }
  copy(r) { // 把 comp 的 r 搬到畫面；沒給就是整張
    const s = this.show;
    if (!s) return;
    if (r) { s.ctx.putImageData(this.comp.ctx.getImageData(r.x, r.y, r.w, r.h), r.x, r.y); return; }
    s.ctx.globalCompositeOperation = 'copy'; s.ctx.drawImage(this.comp, 0, 0); s.ctx.globalCompositeOperation = 'source-over';
  }

  /* 套用單一操作到圖層 */
  /* live：剛畫完、可直接沿用的筆劃；keep：保留套用前的區塊，供快速復原 */
  apply(l, op, live, keep) {
    const c = l.cv.ctx, W = this.w, H = this.h;
    const area = op.k === 'b' ? null : this.area(op);
    if (keep && area) this.keep(l, op, area);
    c.save();
    try {
      if (op.k === 'b') {
        const s = live || runStroke(this, op, l.cv);
        const r = s.all.int(W, H), rs = s.all.empty ? [] : s.span.runs(r);
        if (keep) this.keep(l, op, s.all, rs);
        if (rs.length && r.w === W && r.h === H) { s.drawTo(c, r); if (live) this.touch(s.all); } // 整張和部分的捨入會差 1 階：範圍是整張時照舊一次畫完，舊作品才會完全相同
        else for (const r of rs) { s.drawTo(c, r); if (rs.length > 1 && (s.b.tx || s.b.we || op.sf)) settled(l.cv); } // 用到暫存畫布的筆刷，每塊畫完才能重複使用它
        s.free();
        return s.all;
      }
      if (op.s && op.sf) { // 柔邊：先當作沒有選擇範圍做一次，再依遮罩混合
        const m = softMask(op.s, op.sf, W, H), full = { x: 0, y: 0, w: W, h: H }, t = this.tmp(), o = { ...op };
        delete o.s; delete o.sf; delete o.kp;
        t.ctx.drawImage(l.cv, 0, 0);
        if (op.k === 'xf' || op.k === 'pf' || op.k === 'ms') { softKeep(t.ctx, m, full); this.apply({ cv: t }, o); softKeep(c, m, full, true); c.drawImage(t, 0, 0); }
        else { this.apply({ cv: t }, o); softMix(c, t, m, area.int(W, H), this.T); }
        this.release(t);
        return area;
      }
      const paint = () => {
        if (op.s) c.clip(selPath(op.s), 'evenodd');
        c.globalAlpha = num(op.a, 0, 1, 1);
        c.globalCompositeOperation = op.c === '' ? 'destination-out' : op.al ? 'source-atop' : 'source-over';
      };
      if (op.k === 'f') { paint(); c.fillStyle = isColor(op.c) ? op.c : '#000'; if (okSel(op.f)) c.fill(selPath(op.f), 'evenodd'); }
      else if (op.k === 'clr') { if (op.s) { c.globalCompositeOperation = 'destination-out'; c.fill(selPath(op.s), 'evenodd'); } else c.clearRect(0, 0, W, H); }
      else if (op.k === 'g') {
        paint();
        const [x0, y0, x1, y1] = op.g.map(v => num(v, -1e5, 1e5, 0));
        const cs = gradStops(op.cs);
        if (cs) { c.fillStyle = makeGrad(c, [x0, y0, x1, y1], op.rad, cs, op.rp === 1 || op.rp === 2 ? op.rp : 0, W, H); c.fillRect(0, 0, W, H); } else {
        const g = op.rad ? c.createRadialGradient(x0, y0, 0, x0, y0, Math.max(.1, Math.hypot(x1 - x0, y1 - y0))) : c.createLinearGradient(x0, y0, x1, y1);
        const c0 = isColor(op.c) ? op.c : '#000000', c1 = isColor(op.c1) ? op.c1 : c0 + '00';
        g.addColorStop(0, c0); g.addColorStop(1, c1);
        c.fillStyle = g; c.fillRect(0, 0, W, H); }
      } else if (op.k === 'xf') {
        const t = this.tmp(), x = t.ctx;
        x.save(); if (op.s) x.clip(selPath(op.s), 'evenodd'); x.drawImage(l.cv, 0, 0); x.restore();
        if (op.s) { c.globalCompositeOperation = 'destination-out'; c.fill(selPath(op.s), 'evenodd'); c.globalCompositeOperation = 'source-over'; } else c.clearRect(0, 0, W, H);
        c.imageSmoothingQuality = 'high';
        c.setTransform(...op.m.map(v => num(v, -1e5, 1e5, 0)));
        c.drawImage(t, 0, 0);
        this.release(t);
      } else if (op.k === 'pf') {
        const t = this.tmp(), x = t.ctx;
        x.save(); if (op.s) x.clip(selPath(op.s), 'evenodd'); x.drawImage(l.cv, 0, 0); x.restore();
        const sr = warpSrc(t);
        x.clearRect(0, 0, W, H);
        if (quadMat(op.r, op.q)) {
          warpTo(t, sr, op.r, op.q);
          if (op.s) { c.globalCompositeOperation = 'destination-out'; c.fill(selPath(op.s), 'evenodd'); c.globalCompositeOperation = 'source-over'; } else c.clearRect(0, 0, W, H);
          c.drawImage(t, 0, 0);
        }
        this.release(t);
      } else if (op.k === 'ms') {
        const t = this.tmp(), x = t.ctx;
        x.save(); if (op.s) x.clip(selPath(op.s), 'evenodd'); x.drawImage(l.cv, 0, 0); x.restore();
        const sr = warpSrc(t);
        x.clearRect(0, 0, W, H);
        meshTo(t, sr, op.r, op.mn, op.mp, false, op.kp && !op.s);
        if (op.s) { c.globalCompositeOperation = 'destination-out'; c.fill(selPath(op.s), 'evenodd'); c.globalCompositeOperation = 'source-over'; } else c.clearRect(0, 0, W, H);
        c.drawImage(t, 0, 0);
        this.release(t);
      } else if (op.k === 'fl' && FILTERS[op.n]) {
        let o = op._out; // 背景已經算好的結果 { cv, x, y, w, h }；null 代表沒有內容
        if (o === undefined) {
          const r = l.box ? l.box.empty ? null : l.box.int(W, H) : { x: 0, y: 0, w: W, h: H }, q = r && fxFull({ d: c.getImageData(r.x, r.y, r.w, r.h).data, x: r.x, y: r.y, w: r.w, h: r.h }, W, H, op.n, filterVals(op.n, op.fv), hash(op.i), op.s && selRect(op.s, 0, W, H));
          o = q && { ...q, cv: mk(q.w, q.h) };
          if (q) o.cv.ctx.putImageData(new ImageData(q.d, q.w, q.h), 0, 0);
          fxFree();
        }
        if (o) { if (op.s) c.clip(selPath(op.s), 'evenodd'); c.clearRect(o.x, o.y, o.w, o.h); drawKey(c, { c: o.cv, x: o.x, y: o.y }); }
      } else if (op.k === 't') {
        paint();
        drawText(c, op);
      } else if (op.k === 'im') { if (op._im && op.tl) { paint(); tilePage(c, op, W, H); } else if (op._im) { paint(); const [x, y, w, h] = op.r.map(v => num(v, -1e4, 1e4, 1)); c.imageSmoothingQuality = 'high'; c.drawImage(op._im, x, y, w, h); } }
      else if (op.k === 'mg') { // 向下合併：來源圖層此後凍結
        const s = this.layers.get(op.fr);
        if (s && s !== l) {
          if (s.pend) this.build(s);
          const mk = op.ma && this.layers.get(op.ma);
          let sv = s.cv, mt = null;
          if (mk && mk !== l) { if (mk.pend) this.build(mk); mt = this.tmp(); mt.ctx.drawImage(sv, 0, 0); mt.ctx.globalCompositeOperation = 'destination-out'; mt.ctx.drawImage(mk.cv, 0, 0); sv = mt; }
          c.globalAlpha = num(op.a, 0, 1, 1);
          const bl = BLEND_SET.has(op.bl) ? op.bl : 'source-over';
          if (op.cl) { const t = this.tmp(); t.ctx.drawImage(sv, 0, 0); t.ctx.globalCompositeOperation = 'destination-in'; t.ctx.drawImage(l.cv, 0, 0); c.globalCompositeOperation = bl; c.drawImage(t, 0, 0); this.release(t); }
          else { c.globalCompositeOperation = bl; c.drawImage(sv, 0, 0); }
          if (mt) this.release(mt);
        }
      } else if (op.k === 'tn') { // 把網點寫入內容（合併圖層時）
        const tn = cleanTone(op.tn);
        if (tn) { const im = c.getImageData(0, 0, W, H); toneRect(im, 0, 0, tn); c.putImageData(im, 0, 0); }
      } else if (op.k === 'ef') { // 把邊界效果寫入內容（合併圖層時）
        const ef = cleanEdge(op.ef), full = { x: 0, y: 0, w: W, h: H };
        if (ef) { const e = this.edge(l.cv, ef, full, full); c.clearRect(0, 0, W, H); c.drawImage(e, 0, 0); }
      } else if (op.k === 'lc') { // 把圖層顏色寫入內容（合併圖層時）
        if (isColor(op.c)) { const t = this.tmp(), full = { x: 0, y: 0, w: W, h: H }; t.ctx.drawImage(this.tint(l.cv, op.c, full), 0, 0); c.clearRect(0, 0, W, H); c.drawImage(t, 0, 0); this.release(t); }
      } else if (op.k === 'am') { // 把蒙版套用到圖層；蒙版此後凍結
        const s = this.layers.get(op.ma);
        if (s && s !== l) { if (s.pend) this.build(s); c.globalCompositeOperation = 'destination-out'; c.drawImage(s.cv, 0, 0); }
      }
    } catch (e) { console.warn('op 套用失敗', op.k, e); } finally { c.restore(); }
    return area;
  }
  /* 操作影響的範圍（寧大勿小） */
  area(op) {
    const full = Rect.full(this.w, this.h), pad = op.sf ? Math.max(1, Math.round(op.sf / 3)) * 3 + 2 : 1, bound = (s, pad = 1) => { const q = new Rect(); for (const p of s) { const a = dec(p, 2); for (let i = 0; i + 1 < a.length; i += 2) q.add(a[i] / 2, a[i + 1] / 2, pad); } return q; };
    try {
      if (op.k === 'f' && okSel(op.f)) return bound(op.f);
      if ((op.k === 'g' || op.k === 't' || op.k === 'clr') && op.s) return bound(op.s, pad);
      if (op.k === 'mg') { const s = this.layers.get(op.fr); if (s && !s.pend && !s.wait) return new Rect().join(s.box); } // 合併只會改到來源有內容的地方
      if (op.k === 'im' && op.tl) return op.s ? bound(op.s, pad) : full;
      if (op.k === 'im') { const [x, y, w, h] = op.r.map(v => num(v, -1e4, 1e4, 1)), q = new Rect(); q.add(x, y, 1); q.add(x + w, y + h, 1); return q; }
    } catch { /* 資料不完整就當成整張 */ }
    return full;
  }
  keep(l, op, all, rs = all.empty ? [] : [all.int(this.w, this.h)]) { // rs：會改到的幾塊，直的排在同一張小畫布裡
    rs = rs.filter(r => r.w > 0 && r.h > 0);
    const w = rs.reduce((n, r) => Math.max(n, r.w), 0), h = rs.reduce((n, r) => n + r.h, 0), c = rs.length ? mk(w, h) : null;
    let y = 0;
    for (const r of rs) { c.ctx.drawImage(l.cv, r.x, r.y, r.w, r.h, 0, y, r.w, r.h); y += r.h; }
    if (c) settled(c);
    l.pre.push({ op, rs, c, all: new Rect().join(all), n: w * h });
    this.slim(l);
  }
  async blank(ok) { // 一張空白的整張畫布：有換下來的就清乾淨再用
    const c = this.spare;
    this.spare = null;
    if (!c) return fresh(this.w, this.h);
    await bands({ x: 0, y: 0, w: this.w, h: this.h }, b => { c.ctx.clearRect(b.x, b.y, b.w, b.h); settled(c); });
    return c;
  }
  slim(l) {
    let sum = 0, i = l.pre.length; // 每個圖層最多約 3～6 張畫布的量
    while (i && l.pre.length - i < 120 && (sum += l.pre[i - 1].n) <= this.w * this.h * (this.w * this.h > 2.5e6 ? 3 : 6)) i--;
    for (const p of l.pre.slice(0, i)) if (p.swap) this.spare = p.c;
    l.pre = l.pre.slice(i);
  }
  /* 這筆操作會畫到的範圍；會牽動整個圖層，或要讀取底下顏色的操作傳回 null */
  reach(op) {
    if (op._ar) return op._ar;
    if (op.k === 'b') {
      const b = op._b || (op._b = normBrush(op.b));
      if (b.k !== 'pen' && b.k !== 'stamp') return null;
      const p = opPoints(op), q = new Rect(), e = b.k === 'pen' ? b.sz + 2 : b.sz * (.8 * Math.max(1, b.pz) + b.sc) + 4, ms = symMats(op.y) || [[1, 0, 0, 1, 0, 0]];
      for (let i = 0; i + 2 < p.length; i += 3) for (const m of ms) { const x = p[i] / 4, y = p[i + 1] / 4; q.add(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5], e); }
      return op._ar = q;
    }
    return ['f', 't', 'im', 'g', 'clr'].includes(op.k) ? op._ar = this.area(op) : null;
  }
  /* 在 c 上只重畫 R 這塊，略過 skip；i：變動的是第幾筆。有無法分區重畫的操作時傳回 false */
  region(l, c, R, i, skip) {
    const k = l.keys.filter(k => k.n <= i).pop(), rest = l.ops.slice(k ? k.n : 0).filter(o => !o.u && o !== skip), r = R.int(this.w, this.h);
    if (!rest.every(o => this.reach(o))) return false;
    const t = this.tmp(); // 不裁切地重畫，再搬回這一塊：裁切會讓柔邊的捨入不同
    if (k && k.c) { const q = meet(r, { x: k.x, y: k.y, w: k.c.width, h: k.c.height }); if (q) { if (k.c instanceof Tiles) k.c.draw(t.ctx, q.x - k.x, q.y - k.y, q.w, q.h, q.x, q.y); else t.ctx.drawImage(k.c, q.x - k.x, q.y - k.y, q.w, q.h, q.x, q.y, q.w, q.h); } } // 只需要這一塊的底
    for (const o of rest) { const a = this.reach(o); if (a.a < r.x + r.w && a.c > r.x && a.b < r.y + r.h && a.d > r.y) this.apply({ cv: t }, o); }
    c.clearRect(r.x, r.y, r.w, r.h);
    blit(c, t, r);
    this.release(t);
    return true;
  }
  run(l, op, live, keep) { const t = performance.now(), r = this.apply(l, op, live, keep); l.box.join(r); l.cost = (l.cost || 0) + performance.now() - t; return r; }
  /* 畫圖途中的快照等手停下來再做，才不會卡到下一筆 */
  keySoon(l) {
    const n = l.ops.length, last = l.keys.length ? l.keys[l.keys.length - 1].n : 0;
    if (!l.due && n % 12 && (l.cost || 0) < 45) return;
    clearTimeout(l.dueT);
    if (n % 240 === 0 || n - last >= 48) { this.key(l, true); return; } // 一直沒有空檔就不再等
    l.due = true;
    if (n - last >= 36) { this.keyBg(l); return; }
    l.dueT = setTimeout(() => {
      if (!l.due || l.pend || this.loading) return;
      if (this.active.size || this.over) this.keySoon(l); else this.keyBg(l);
    }, 250);
  }
  /* 分段做快照，一次做完大畫布會停 60 毫秒。做到一半圖層有變就作廢，等下一個空檔 */
  async keyBg(l) {
    const n = l.ops.length, rev = l.rev;
    await breathe(); // 先讓這一筆放完
    const at = l.rev, cv = l.cv, ok = () => !this.gone && l.due && !l.pend && !this.loading && l.rev === at && l.cv === cv && l.ops.length === n;
    if (at - rev > 1 || !ok()) { if (!this.gone && l.due && !l.pend && !this.loading) this.keySoon(l); return; }
    if (l.keys.some(k => k.n >= n)) { l.cost = 0; l.due = false; return; }
    const r = l.box.empty ? { w: 0 } : l.box.int(this.w, this.h), c = r.w > 0 && r.h > 0 ? new Tiles(r.w, r.h) : null;
    if (c && !await bands({ x: 0, y: 0, w: r.w, h: r.h }, b => c.each(b, (t, a, h, o) => { t.ctx.drawImage(cv, r.x, r.y + a, r.w, h, 0, a - o, r.w, h); settled(t); }), ok) || !ok()) {
      if (!this.gone && l.due && !l.pend && !this.loading) this.keySoon(l);
      return;
    }
    this.stashKey(l, n, c, r);
  }
  key(l, now) {
    const n = l.ops.length;
    if (!now && n % 12 && (l.cost || 0) < 45) return; // 重播成本高時提早建立快照，復原才會快
    if (now && l.keys.some(k => k.n >= n)) { l.cost = 0; l.due = false; return; }
    const r = l.box.empty ? { w: 0 } : l.box.int(this.w, this.h), c = r.w > 0 && r.h > 0 ? mk(r.w, r.h) : null; // 只存有內容的範圍
    if (c) { c.ctx.drawImage(l.cv, -r.x, -r.y); settled(c); }
    this.stashKey(l, n, c, r);
  }
  stashKey(l, n, c, r) { // 收下做好的快照
    l.cost = 0; l.due = false;
    l.keys.push({ n, c, x: r.x, y: r.y });
    // 保留最近 3 個，以及每 240 筆一個的稀疏快照（最多 2 個）
    const k = this.w * this.h > 2.5e6 ? 2 : 3, near = l.keys.slice(-k), far = l.keys.slice(0, -k).filter(k => k.n % 240 === 0).slice(-2);
    l.keys = [...far, ...near];
    this.trim(l);
  }
  /* 快照用的記憶體上限：超過時從最久沒動的圖層開始，只留一張，再不夠才全部丟掉（復原時會重畫） */
  trim(cur) {
    cur.used = this.clock = (this.clock || 0) + 1;
    const px = l => l.pre.reduce((n, p) => n + (p.c ? p.n : 0), 0) + l.keys.reduce((n, k) => n + (k.c ? k.c.width * k.c.height : 0), 0), ls = [...this.layers.values()].filter(l => l !== cur).sort((a, b) => (a.used || 0) - (b.used || 0));
    let sum = px(cur) + ls.reduce((n, l) => n + px(l), 0);
    for (const [max, n] of [[SNAP, 1], [SNAP * 2, 0]]) for (const l of ls) {
      if (sum <= max) break;
      sum -= px(l); l.pre = []; l.keys = n ? l.keys.slice(-n) : []; sum += px(l);
    }
  }
  batch(f) { // 一次做好幾個替換時，每個圖層最後只重畫一次
    if (this.hold || this.refs || this.loading) { f(); return; }
    const h = this.hold = new Map();
    try { f(); } finally { this.hold = null; for (const [l, q] of h) this.rebuild(l, q.i, q.R); }
  }
  rebuild(l, i, R, sync, late) { // R：只有這個範圍受影響；sync：之後馬上要讀內容，濾鏡不能排到背景
    if (this.hold) { const q = this.hold.get(l); this.hold.set(l, q ? { i: Math.min(i, q.i), R: q.R && R ? new Rect().join(q.R).join(R) : null } : { i, R }); return; }
    if (R && l.ops.length - i > 1 && this.region(l, l.cv.ctx, R, i)) {
      l.keys = l.keys.filter(k => k.n <= i); l.pre = []; l.box.join(R); l.cost = 1e3; if (late) this.keySoon(l); else this.key(l); // late：朋友的筆劃晚到，正在畫，快照等有空再做。其他情況： 畫好的結果存成快照，接著復原才會快
      l.rev++; this.touch(R); return;
    }
    l.keys = l.keys.filter(k => k.n <= i); l.pre = [];
    const k = l.keys[l.keys.length - 1], c = l.cv.ctx, rest = l.ops.slice(k ? k.n : 0);
    l.cost = 0;
    const f = sync || !this.bg2 || l.wait || (this.refs && this.refs.has(l.id)) ? -1 : rest.findIndex(o => !o.u && o.k === 'fl' && FILTERS[o.n]);
    if (f >= 0) { // 後面有濾鏡：先重畫到濾鏡之前，其餘在背景接著做；做完之前畫面維持原樣
      const old = l.cv, op = rest[f];
      l.cv = mk(this.w, this.h);
      if (k) drawKey(l.cv.ctx, k);
      l.ops = l.ops.slice(0, k ? k.n : 0);
      for (const o of rest.slice(0, f)) { l.ops.push(o); if (!o.u) this.run(l, o); }
      l.rev++;
      op._show = { l: l.id, draw: (x, r) => blit(x, old, r) };
      this.later1(l, op); l.wait.q.push(...rest.slice(f + 1));
      return;
    }
    c.clearRect(0, 0, this.w, this.h);
    if (k) drawKey(c, k);
    l.ops = l.ops.slice(0, k ? k.n : 0);
    const alive = rest.map((o, j) => o.u ? -1 : j).filter(j => j >= 0), near = alive.length ? alive[Math.max(0, alive.length - 40)] : 0; // 最後幾步留下區塊紀錄，接著復原才會快
    rest.forEach((op, j) => { l.ops.push(op); if (!op.u) this.run(l, op, null, j >= near); if (rest.length - j <= 36 || l.ops.length % 240 === 0) this.key(l); }); // 更早的快照反正留不下來
    l.rev++;
    this.touch();
  }
  build(l) { l.pend = false; l.keys = []; l.box = new Rect(); this.rebuild(l, 0, null, true); }
  /* 圖層被合併或套用後，若來源又收到遲到的操作，引用它的圖層要跟著重建 */
  dependents(l, seen = new Set([l])) {
    for (const k of this.layers.values()) if (!seen.has(k) && !k.pend && k.ops.some(o => !o.u && (o.k === 'mg' || o.k === 'am') && (o.fr === l.id || o.ma === l.id))) { seen.add(k); this.build(k); this.dependents(k, seen); }
  }
  ref(op) { if (op.k === 'mg' || op.k === 'am') { this.refs = this.refs || new Set(); if (op.fr) this.refs.add(op.fr); if (op.ma) this.refs.add(op.ma); } }
  insert(op) {
    const live = op._st;
    delete op._st;
    if (live && (this.loading || this.known.has(op.i))) live.free();
    if (this.known.has(op.i)) return false;
    if (this.loading) { this.later.push(() => this.insert(op)); return true; }
    this.known.set(op.i, fixOp(op)); this.ref(op);
    this.back = null;
    const r = this.place(op, live);
    delete op._show; // 沒有用到的預覽不能跟著存檔
    return r;
  }
  slowXf(l, op) { // 放大、縮小、旋轉要重新取樣，大畫布很慢。平移不用
    if (op.k === 'pf' || op.k === 'ms') return !(op.s && op.sf) && !l.box.empty && this.w * this.h >= Doc.xfMin && (op.k === 'ms' || !!quadMat(op.r, op.q));
    if (op.k !== 'xf' || (op.s && op.sf) || l.box.empty || this.w * this.h < Doc.xfMin || !Array.isArray(op.m)) return false;
    const [a, b, c, d, x, y] = op.m;
    if (a === 1 && !b && !c && d === 1 && Number.isInteger(x) && Number.isInteger(y)) return false;
    return Math.abs(a * d - b * c) > 1e-6;
  }
  blankRim(cv, s, n) { // 變形的內容四邊都空白嗎。s：選取範圍
    const W = this.w, H = this.h;
    if (!(n * 2 < Math.min(W, H))) return false;
    if (s) { const r = selRect(s, 0, W, H); if (r && r.x >= n && r.y >= n && r.x + r.w <= W - n && r.y + r.h <= H - n) return true; }
    const blank = (x, y, w, h) => { const d = new Uint32Array(cv.ctx.getImageData(x, y, w, h).data.buffer); for (let i = 0; i < d.length; i++) if (d[i] >>> 24) return false; return true; };
    return blank(0, 0, W, n) && blank(0, H - n, W, n) && blank(0, 0, n, H) && blank(W - n, 0, n, H);
  }
  place(op, live, now) { // now：濾鏡不排到背景，馬上算
    const l = this.layer(op.l), a = l.ops;
    if (l.wait && !l.pend) { this.queue(l, op, live); return true; }
    if (!l.pend && (op.k === 'mg' || op.k === 'am')) for (const id of [op.fr, op.ma]) { // 要合併的圖層還在算濾鏡：等它算完
      const s = id && this.layers.get(id);
      if (s && s !== l && s.wait) { l.wait = { op: null, q: [op], live: new Map(), then: [] }; s.wait.then.push(() => { const q = l.wait ? l.wait.q : []; this.unwait(l, q); }); return true; }
    }
    if (!now && !op.u && this.bg2 && !l.pend && (op.k === 'fl' ? FILTERS[op.n] : this.slowXf(l, op)) && a.every(o => o.u || opLess(o, op))) { this.later1(l, op); return true; }
    if (l.pend) { if (live) live.free(); a.push(op); a.sort((x, y) => opLess(x, y) ? -1 : 1); return true; }
    let n = a.length;
    while (n && opLess(op, a[n - 1])) n--;
    const use = live && n === a.length && live.rev === l.rev && !op.u;
    // 沿用時畫面本來就對，不必更新；但同圖層還有人在畫，重疊處的上下順序會變，就要更新
    if (live && !use && (n === a.length || live.rev !== l.rev || op.u)) { live.free(); live = null; }
    if (n === a.length) { a.push(op); if (!op.u) { const q = this.run(l, op, use ? live : null, true); if (!use || [...this.active].some(v => v.l === l.id)) this.touch(q); } this.keySoon(l); l.rev++; }
    else if (!this.slip(l, op, n, live)) { if (live) live.free(); a.splice(n, 0, op); this.rebuild(l, n, this.reach(op), false, true); }
    if (this.refs && this.refs.has(l.id)) this.dependents(l);
    return true;
  }
  /* 會讀到、畫到的範圍，切成幾塊（筆劃沿著線切）。混色筆只讀筆尖底下的顏色，所以也適用。無法確定時傳回 null */
  span(op) {
    if (op._sp) return op._sp;
    if (op.k !== 'b') { const r = this.reach(op); return r && [r]; }
    const b = op._b || (op._b = normBrush(op.b));
    if (!['pen', 'stamp', 'mix'].includes(b.k)) return null;
    const p = opPoints(op), out = [], e = b.k === 'pen' ? b.sz + 2 : b.sz * (.8 * Math.max(1, b.pz) + b.sc) + 4, n = Math.max(6, Math.ceil(p.length / 3 / 40)) * 3;
    for (const m of symMats(op.y) || [[1, 0, 0, 1, 0, 0]]) for (let i = 0; i < p.length; i += n) { // 曲線不會超出前後幾點圍起來的範圍，所以相鄰兩段多共用兩點
      const q = new Rect();
      for (let k = Math.max(0, i - 6); k < Math.min(p.length, i + n + 6) - 2; k += 3) { const x = p[k] / 4, y = p[k + 1] / 4; q.add(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5], e); }
      out.push(q);
    }
    return op._sp = out;
  }
  /* 晚到的操作要排在 n，但和後面每一筆都沒有重疊：先後不影響結果，直接畫上去，不必倒退重畫。不適用時傳回 false */
  slip(l, op, n, live) {
    const a = l.ops, R = op.u || this.hold || l.pend ? null : this.span(op);
    if (!R || a.length - n > 60) return false;
    for (let i = n; i < a.length; i++) { if (a[i].u) continue; const q = this.span(a[i]); if (!q || q.some(q => R.some(r => q.a < r.c + 2 && q.c > r.a - 2 && q.b < r.d + 2 && q.d > r.b - 2))) return false; }
    const rs = R.map(r => r.int(this.w, this.h)).filter(r => r.w > 0 && r.h > 0), rev = l.rev;
    a.splice(n, 0, op);
    const q = this.run(l, op, live && live.rev === rev ? live : null);
    l.rev++; this.touch(q);
    // 排在後面的快照與復原紀錄裡沒有這一筆：把這一塊補進去
    const put = (c, x, y, w, h, sx, sy) => { c.ctx.clearRect(x, y, w, h); c.ctx.drawImage(l.cv, sx, sy, w, h, x, y, w, h); };
    l.keys = l.keys.filter(K => {
      if (K.n <= n) return true;
      K.n++;
      if (!rs.length) return true;
      if (!K.c || rs.some(r => r.x < K.x || r.y < K.y || r.x + r.w > K.x + K.c.width || r.y + r.h > K.y + K.c.height)) return false;
      for (const r of rs) if (K.c instanceof Tiles) K.c.each({ y: r.y - K.y, h: r.h }, (t, y, h, o) => put(t, r.x - K.x, y - o, r.w, h, r.x, y + K.y)); else put(K.c, r.x - K.x, r.y - K.y, r.w, r.h, r.x, r.y);
      if (K.c instanceof Tiles) K.c.t.forEach(t => t && settled(t)); else settled(K.c);
      return true;
    });
    if (l.pre.some(p => p.swap || !a.includes(p.op))) l.pre = [];
    for (const p of l.pre) if (p.c && a.indexOf(p.op) > n) { let y = 0; for (const s of p.rs) { for (const r of rs) { const m = meet(s, r); if (m) put(p.c, m.x - s.x, y + m.y - s.y, m.w, m.h, m.x, m.y); } y += s.h; } settled(p.c); }
    this.keySoon(l);
    return true;
  }
  /* 複製圖層：ops 是 src 的操作換了編號、歸到 id（亂數沿用 sd）。結果必定和 src 相同，直接複製畫好的內容。不適用時傳回 false，什麼都沒做 */
  cloneInto(src, id, ops) {
    const l = this.layer(id);
    if (!ops.length || src === l || this.loading || src.pend || src.wait || l.pend || l.wait || l.ops.length || this.busy || this.hold || [...this.active].some(a => a.l === src.id)) return false;
    if (ops.some((o, i) => o.l !== id || o.k === 'fl' || this.known.has(o.i) || (i && !opLess(ops[i - 1], o)))) return false; // 濾鏡的亂數只看編號，照舊重算
    for (const o of ops) { this.known.set(o.i, fixOp(o)); this.ref(o); l.ops.push(o); }
    this.back = null;
    if (!src.box.empty) { const r = src.box.int(this.w, this.h); if (r.w > 0 && r.h > 0) { l.cv.ctx.drawImage(src.cv, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h); settled(l.cv); } }
    l.box.join(src.box); l.rev++; this.touch(src.box);
    l.cost = 1e3; l.due = true;
    setTimeout(() => { if (l.due && !l.pend && !this.gone) this.keySoon(l); }, 250);
    return true;
  }
  setUndo(id, u, v) {
    if (this.loading) { this.later.push(() => this.setUndo(id, u, v)); return; }
    const op = this.known.get(id);
    if (!op || (op.v || 0) >= v) return;
    op.v = v;
    if (!!op.u === !!u) return;
    op.u = u ? 1 : 0;
    const l = this.layer(op.l), w = l.wait;
    if (l.pend) return;
    if (w && w.op === op) { // 還沒算完就復原：取消計算
      if (!u) return;
      l.wait = null; this.stopFx(); this.slot(l, op); this.touchSoon(); this.unwait(l, w.q, w);
      return;
    }
    if (w && w.q.includes(op)) { const s = w.live.get(op.i); if (s) this.unlive(l, w, op.i); return; }
    if (w && w.op && !u && opLess(w.op, op)) { const q = l.ops.splice(l.ops.indexOf(op), 1); this.queue(l, q[0]); return; }
    this.toggle(l, op);
    if (this.refs && this.refs.has(l.id)) this.dependents(l);
  }
  toggle(l, op) {
    const n = l.ops.indexOf(op), top = l.pre[l.pre.length - 1];
    const last = l.ops.slice(n + 1).every(o => o.u), K = this.back;
    if (!op.u && K && K.op === op && K.l === l && K.rev === l.rev && last) { // 重做剛剛復原的濾鏡：把算好的畫布換回來
      this.swap(l, op, K.cv); l.keys = l.keys.filter(k => k.n <= n); this.back = null; l.rev++; this.touchSoon(); return;
    }
    if (!op.u && op.k === 'fl' && this.bg2 && last) { l.keys = l.keys.filter(k => k.n <= n); l.ops.splice(n, 1); this.later1(l, op); return; }
    if ((op.u && !(top && top.op === op)) || !last) { this.rebuild(l, n, this.reach(op)); return; }
    l.keys = l.keys.filter(k => k.n <= n); // 後面都已復原：只需還原或重畫這一步的區塊
    if (op.u) {
      l.pre.pop();
      if (top.swap) { this.back = { l, op, cv: l.cv, rev: l.rev + 1 }; l.cv = top.c; this.touchSoon(); }
      else if (top.c) {
        const c = l.cv.ctx;
        let y = 0;
        for (const r of top.rs) { c.clearRect(r.x, r.y, r.w, r.h); c.drawImage(top.c, 0, y, r.w, r.h, r.x, r.y, r.w, r.h); y += r.h; this.cells.rect(r); }
        this.dirty.join(top.all);
      }
    } else this.touch(this.run(l, op, null, true));
    l.rev++;
  }
  /* ---------- 在背景算的濾鏡。l.wait = { op, q: 排在後面的操作, live: 排隊中先顯示的筆劃, show: 預覽, then: 算完要通知的 } ---------- */
  get busy() { for (const l of this.layers.values()) if (l.wait) return true; return false; }
  idle() { return this.busy ? new Promise(r => (this.rest = this.rest || []).push(r)).then(() => this.idle()) : Promise.resolve(); }
  slot(l, op) { const a = l.ops; let n = a.length; while (n && opLess(op, a[n - 1])) n--; a.splice(n, 0, op); return n; }
  queue(l, op, live) {
    const w = l.wait;
    w.q.push(op);
    if (live) { const a = { l: l.id, s: live }; live.tip = null; w.live.set(op.i, a); this.active.add(a); this.touch(live.all); } // 先讓筆劃留在畫面上
  }
  unlive(l, w, i) { const a = w.live.get(i); w.live.delete(i); this.active.delete(a); this.touch(a.s.all); a.s.free(); }
  unwait(l, q, w = l.wait) { // 結束等待，依順序套用排隊的操作
    for (const i of [...w.live.keys()]) this.unlive(l, w, i);
    l.wait = null;
    for (const o of q.sort((a, b) => opLess(a, b) ? -1 : 1)) this.place(o);
    for (const f of w.then) f();
    if (!this.busy && this.rest) { const a = this.rest; this.rest = null; a.forEach(f => f()); }
  }
  line() { clearTimeout(this.fxT); if (!this.fx || this.fx.dead) this.fx = new FxLine(); return this.fx; }
  stopFx() { if (!this.fx) return; const n = [...this.layers.values()].filter(l => l.wait && l.wait.op).length; if (!n && !this.loading) { this.fx.kill(); this.fx = null; } }
  close() { this.gone = true; if (this.fx) this.fx.kill(); this.fx = null; }
  later1(l, op) {
    const pre = op._pre, w = l.wait = { op, q: [], live: new Map(), then: [], show: op._show || null, at: performance.now() };
    delete op._pre; delete op._show;
    this.runFx(l, w, pre).catch(e => { // 背景算失敗：改在主執行緒算
      if (l.wait !== w || this.gone) return;
      console.warn('改成一次算完', e);
      l.wait = null; this.place(op, null, true); this.unwait(l, w.q, w);
    });
  }
  async runFx(l, w, pre) {
    const op = w.op;
    while (l.wait === w && !this.gone) {
      const rev = l.rev, cv = l.cv, ok = () => l.wait === w && l.rev === rev && !this.gone;
      let o, N;
      if (op.k === 'xf') N = await this.xfOut(l, op, ok);
      else if (op.k === 'pf' || op.k === 'ms') N = await this.warpOut(l, op, ok);
      else {
      if (pre && pre.rev === rev) { try { o = await pre.res; } catch { o = undefined; } } // 視窗裡已經算好，或正在算的結果
      pre = null;
      if (o === undefined) o = await this.fxOut(l, op, ok);
      if (!ok()) continue;
      N = o && await this.fxMix(l, op, o, ok);
      }
      if (!ok()) continue;
      const early = w.q.some(q => opLess(q, op)); // 算的時候來了更早的操作：照順序重來
      if (early) { this.unwait(l, [op, ...w.q]); return; }
      const n = this.slot(l, op);
      l.keys = l.keys.filter(k => k.n <= n);
      if (N) {
        this.swap(l, op, N.cv); l.box.join(N.box);
        if (n === l.ops.length - 1) { l.keys.push({ n: n + 1, ...N.key }); l.keys = l.keys.slice(-3); this.trim(l); }
      } else l.pre.push({ op, rs: [], c: null, all: new Rect(), n: 0 });
      l.cost = 0; l.due = false; l.rev++;
      this.touchSoon();
      this.unwait(l, w.q);
      if (this.refs && this.refs.has(l.id)) this.dependents(l);
      clearTimeout(this.fxT); this.fxT = setTimeout(() => { if (this.busy || this.loading) return; if (this.fx) this.fx.kill(); this.fx = this.spare = null; }, 8000); // 一陣子沒用就釋放
      return;
    }
  }
  async warm() { for (const c of [this.L, this.T]) if (!c.woke) { await breathe(); c.woke = true; wake(c); } await breathe(); } // 合成用的暫存畫布先備好
  /* 開啟畫布後趁空檔把第一筆會用到的暫存畫布備好，一次一張；正在畫就先等。否則第一筆要同時配置四、五張，大畫布會停 0.2 秒 */
  async prime() {
    if (this.pr) { this.pr = 2; return; } // 正在備：做完再看一次
    const rest = async () => { do await new Promise(r => setTimeout(r, 60)); while (!this.gone && (this.active.size || this.loading || this.busy)); return !this.gone; }, full = () => mk(this.w, this.h);
    do {
      this.pr = 1;
      for (const c of [this.L, this.T]) if (!c.woke) { if (!await rest()) return; if (!c.woke) { c.woke = true; wake(c); } }
      if (!await rest()) return;
      if (!this.pool.length) { const c = full(); wake(c); this.pool.push(c); }
      if (!await rest()) return;
      if (!this.V) wake(this.V = full());
      if (!await rest()) return;
      if (!this.under && this.layers.size > 3) wake(this.under = full());
      if (!await rest()) return;
      const l = this.layers.get(this.focus);
      if (l && !l.ops.length && !l.pend && !l.cv.woke) { l.cv.woke = true; wake(l.cv); } // 剛新增的圖層
    } while (this.pr > 1);
    this.pr = 0;
  }
  swap(l, op, cv) { // 換上新的畫布，原本那張留著供復原
    l.pre.push({ op, rs: [], c: l.cv, swap: true, all: Rect.full(this.w, this.h), n: this.w * this.h });
    l.cv = cv;
    this.slim(l);
  }
  /* 放大、縮小、旋轉：一次畫幾列，分幾幀做完。結果和 apply 裡一次畫完的完全相同 */
  async xfOut(l, op, ok) {
    const W = this.w, H = this.h, N = await this.blank(), c = N.ctx, m = op.m.map(v => num(v, -1e5, 1e5, 0)), t = op.s ? this.tmp() : null, r0 = l.box.int(W, H), q = new Rect(), pad = 3 + 3 * Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]));
    for (const x of [r0.x, r0.x + r0.w]) for (const y of [r0.y, r0.y + r0.h]) q.add(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5], pad);
    try {
      if (t) { // 有選取範圍：範圍裡的拿去變形，範圍外的留著
        const s = selPath(op.s), x = t.ctx;
        x.save(); x.clip(s, 'evenodd'); x.drawImage(l.cv, 0, 0); x.restore(); settled(t);
        await breathe(); if (!ok()) return null;
        c.drawImage(l.cv, 0, 0); settled(N);
        await breathe(); if (!ok()) return null;
        c.save(); c.globalCompositeOperation = 'destination-out'; c.fill(s, 'evenodd'); c.restore(); settled(N);
        await breathe(); if (!ok()) return null;
      }
      // 沒有轉斜就可以直接分段；轉斜的話，內容碰到邊緣時四條斜邊要另外一次畫完
      const len = [Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3])], sm = Math.min(...len, Math.abs(m[0] * m[3] - m[1] * m[2]) / Math.max(...len));
      const rim = (!m[1] && !m[2]) || (!m[0] && !m[3]) || this.blankRim(l.cv, op.s, Math.ceil(4 + 4 / sm)) ? null : rimCells(m, W, H);
      const r = q.int(W, H), draw = (b, edge) => { c.save(); if (rim) rim.clip(c, b, !!edge); else { c.beginPath(); c.rect(b.x, b.y, b.w, b.h); c.clip(); } c.imageSmoothingQuality = 'high'; c.setTransform(...m); c.drawImage(t || l.cv, 0, 0); c.restore(); settled(N); };
      if (r.w > 0 && r.h > 0) {
        if (!await bands({ x: 0, y: r.y, w: W, h: r.h }, b => draw(b), ok)) return null;
        if (rim) { await breathe(); if (!ok()) return null; draw({ x: 0, y: 0, w: W, h: H }, true); }
      }
    } finally { if (t) this.release(t); }
    const k = new Rect().join(l.box).join(q).int(W, H), K = new Tiles(k.w, k.h); // 復原用的快照
    if (!await bands(k, b => K.each({ y: b.y - k.y, h: b.h }, (t, a, n, o) => { t.ctx.drawImage(N, k.x, k.y + a, k.w, n, 0, a - o, k.w, n); settled(t); }), ok)) return null;
    return { cv: N, box: Rect.full(W, H), key: { c: K, x: k.x, y: k.y } };
  }
  /* 自由變形、網格變形：一次讀幾列、算幾列，分很多幀做完。結果和 apply 裡一次算完的完全相同 */
  async warpOut(l, op, ok) {
    const W = this.w, H = this.h, N = await this.blank(), c = N.ctx, r0 = l.box.int(W, H), t = op.s ? this.tmp() : null, q = new Rect();
    try {
      if (t) { // 有選取範圍：範圍裡的拿去變形，範圍外的留著
        const s = selPath(op.s), x = t.ctx;
        x.save(); x.clip(s, 'evenodd'); x.drawImage(l.cv, 0, 0); x.restore(); settled(t);
        await breathe(); if (!ok()) return null;
        c.drawImage(l.cv, 0, 0); settled(N);
        await breathe(); if (!ok()) return null;
        c.save(); c.globalCompositeOperation = 'destination-out'; c.fill(s, 'evenodd'); c.restore(); settled(N);
        await breathe(); if (!ok()) return null;
      }
      const S = { d: new Uint8ClampedArray(W * H * 4), w: W, h: H, x0: W, y0: H, x1: -1, y1: -1 }, from = (t || l.cv).ctx;
      if (!await bands(r0, b => { // 和 warpSrc 一樣，只是分段讀
        const d = from.getImageData(b.x, b.y, b.w, b.h).data, u = new Uint32Array(d.buffer);
        for (let y = 0; y < b.h; y++) {
          const Y = b.y + y, o = y * b.w;
          S.d.set(d.subarray(o * 4, (o + b.w) * 4), (Y * W + b.x) * 4);
          let i = 0, e = b.w - 1;
          while (i <= e && !(u[o + i] >>> 24)) i++;
          if (i > e) continue;
          while (!(u[o + e] >>> 24)) e--;
          S.x0 = Math.min(S.x0, b.x + i); S.x1 = Math.max(S.x1, b.x + e); S.y0 = Math.min(S.y0, Y); S.y1 = Y;
        }
      }, ok)) return null;
      if (t) { t.ctx.clearRect(0, 0, W, H); settled(t); }
      const P = op.k === 'pf' ? warpPlan(S, op.r, op.q, W, H) : meshPlan(S, op.r, op.mn, op.mp, W, H, false, op.kp && !op.s);
      await breathe(); if (!ok()) return null;
      if (P) {
        q.add(P.b.x, P.b.y, 0); q.add(P.b.x + P.b.w, P.b.y + P.b.h, 0);
        if (!await bands(P.b, b => {
          const im = new ImageData(b.w, b.h);
          P.rows(im.data, b.y - P.b.y, b.y - P.b.y + b.h);
          (t || N).ctx.putImageData(im, b.x, b.y);
          if (t) { settled(t); blit(c, t, b); }
          settled(N);
        }, ok)) return null;
      }
    } finally { if (t) this.release(t); }
    const k = new Rect().join(l.box).join(q).int(W, H), K = new Tiles(k.w, k.h); // 復原用的快照
    if (!await bands(k, b => K.each({ y: b.y - k.y, h: b.h }, (t, a, n, o) => { t.ctx.drawImage(N, k.x, k.y + a, k.w, n, 0, a - o, k.w, n); settled(t); }), ok)) return null;
    return { cv: N, box: Rect.full(W, H), key: { c: K, x: k.x, y: k.y } };
  }
  /* 在背景算濾鏡，傳回 { cv, x, y, w, h } */
  async fxOut(l, op, ok) {
    const L = this.line(), W = this.w, H = this.h, r = l.box.empty ? null : l.box.int(W, H), s = op.s;
    if (!r) return null;
    if (s && op.sf) await softMaskBg(s, op.sf, W, H, L);
    const was = this.turnFx; // 底圖只有一份：一個送完、開始算，才輪到下一個
    let done;
    this.turnFx = new Promise(f => { done = f; });
    await was;
    let p;
    try { if (!await sendBase([L], l.cv, r, ok)) return null; p = L.ask({ t: 'full', W, H, k: op.n, v: filterVals(op.n, op.fv), seed: hash(op.i), sel: s && selRect(s, op.sf || 0, W, H) }); } finally { done(); }
    const q = await p;
    if (!q || (ok && !ok())) return null;
    return { x: q.x, y: q.y, w: q.w, h: q.h, cv: await putTiles(q.d, q, ok) };
  }
  /* 原內容＋結果 → 新的圖層畫布，順便做好復原用的快照 */
  async fxMix(l, op, o, ok) {
    const W = this.w, H = this.h, N = await this.blank(), c = N.ctx, s = op.s, m = s && op.sf ? softMask(s, op.sf, W, H) : null, r0 = l.box.int(W, H), x0 = Math.min(r0.x, o.x), y0 = Math.min(r0.y, o.y), r = { x: x0, y: y0, w: Math.max(r0.x + r0.w, o.x + o.w) - x0, h: Math.max(r0.y + r0.h, o.y + o.h) - y0 };
    if (!await bands(r, b => {
      const q = meet(b, o);
      if (s || !q || q.w < b.w || q.h < b.h) blit(c, l.cv, b);
      if (q) putOut(c, o, q, s, m, this.T);
      settled(N);
    }, ok)) return null;
    const K = new Tiles(r.w, r.h);
    if (!await bands(r, b => K.each({ y: b.y - r.y, h: b.h }, (t, a, n, o) => { t.ctx.drawImage(N, r.x, r.y + a, r.w, n, 0, a - o, r.w, n); settled(t); }), ok)) return null;
    const box = new Rect(); box.a = o.x; box.b = o.y; box.c = o.x + o.w; box.d = o.y + o.h;
    return { cv: N, box, key: { c: K, x: r.x, y: r.y } };
  }
  load(ops, tick) { // 大量載入；期間收到的操作先排隊
    return this.chain = (this.chain || Promise.resolve()).then(async () => {
      this.loading = true; this.later = [];
      try { await this.replay(ops, tick); } finally { this.loading = false; const q = this.later; this.later = []; q.forEach(f => f()); }
    });
  }
  async replay(ops, tick) {
    for (const op of ops) if (!this.known.has(op.i)) { const l = this.layer(op.l); this.known.set(op.i, fixOp(op)); this.ref(op); l.ops.push(op); l.pend = true; }
    for (const l of this.layers.values()) if (l.pend) l.ops.sort((a, b) => opLess(a, b) ? -1 : 1);
    let done = 0, t0 = performance.now();
    for (const l of [...this.layers.values()]) {
      if (!l.pend) continue;
      if (l.m && l.m.del && !!(this.refs && this.refs.has(l.id))) continue; // 已刪除圖層延後重播
      if (l.ops.some(o => o.k === 'mg' || o.k === 'am')) { this.build(l); continue; }
      const q = l.ops;
      l.ops = []; l.keys = []; l.pre = []; l.box = new Rect(); l.cv.ctx.clearRect(0, 0, this.w, this.h);
      for (let i = 0; i < q.length; i++) {
        l.ops.push(q[i]);
        if (!q[i].u) { if (q[i].k === 'fl' && this.bg2 && FILTERS[q[i].n]) { try { q[i]._out = await this.fxOut(l, q[i]); } catch { /* 改在主執行緒算 */ } if (this.gone) return; } this.run(l, q[i]); delete q[i]._out; }
        if (q.length - i <= 36 || l.ops.length % 240 === 0) this.key(l);
        done++;
        if (performance.now() - t0 > 40) {
          if (tick) tick(done, ops.length);
          this.touch();
          await new Promise(r => setTimeout(r)); // 讓出主執行緒
          t0 = performance.now();
        }
      }
      l.pend = false; l.rev++;
    }
    this.touch();
  }

  /* 圖層內容 + 預覽中的筆劃 */
  /* 圖層顏色：依亮度把內容換成同一個顏色的深淺（黑 → 該色，白 → 白） */
  tone(s, tn, r) {
    const c = this.buf('n', r);
    if (r.w > 0 && r.h > 0) { const im = s.ctx.getImageData(r.x, r.y, r.w, r.h); toneRect(im, r.x, r.y, tn); c.ctx.putImageData(im, r.x, r.y); }
    return c;
  }
  /* 色調補償圖層：改寫 c 裡已經合成好的內容。相同顏色只算一次，所以大面積平塗很快 */
  adjust(c, l, r) {
    const a = l.m.a, key = JSON.stringify(l.m.aj);
    if (!a) return;
    if (!l.ajc || l.ajc.key !== key) { const s = new Uint8ClampedArray(4); l.ajc = { key, f: pixFilter(l.m.aj.k, l.m.aj.v, 0), K: new Int32Array(65536).fill(-1), V: new Uint32Array(65536), s, su: new Uint32Array(s.buffer) }; }
    const { f, K, V, s, su } = l.ajc, im = c.getImageData(r.x, r.y, r.w, r.h), u = new Uint32Array(im.data.buffer), k = l.mask, m = k && k.m.v !== 0 ? new Uint32Array(this.raw(k, r).ctx.getImageData(r.x, r.y, r.w, r.h).data.buffer) : null;
    for (let i = 0; i < u.length; i++) {
      const p = u[i], al = p >>> 24;
      if (!al) continue;
      const w = m ? a * (255 - (m[i] >>> 24)) / 255 : a;
      if (!w) continue;
      const o = p & 0xffffff, h = Math.imul(o, 0x9E3779B1) >>> 16;
      if (K[h] !== o) { su[0] = o; s[3] = 255; f(s, 0); V[h] = su[0] & 0xffffff; K[h] = o; }
      let q = V[h];
      if (w < 1) { const R = o & 255, G = o >> 8 & 255, B = o >> 16; q = Math.floor(R + ((q & 255) - R) * w + .5) | Math.floor(G + ((q >> 8 & 255) - G) * w + .5) << 8 | Math.floor(B + ((q >> 16) - B) * w + .5) << 16; }
      u[i] = (q | al << 24) >>> 0;
    }
    c.putImageData(im, r.x, r.y);
  }
  look(l, q, r) { const s = l.m.tn ? this.tone(q, l.m.tn, r) : q; return l.m.lc ? this.tint(s, l.m.lc, r) : s; } // 網點與圖層顏色只影響顯示
  tint(s, col, r) {
    const c = this.buf('t', r), x = c.ctx;
    blit(x, s, r);
    x.save(); x.beginPath(); x.rect(r.x, r.y, r.w, r.h); x.clip();
    tintOn(x, col, r, () => blit(x, s, r));
    x.restore();
    return c;
  }
  src(l, r) {
    const s = this.look(l, this.raw(l, r), r), k = l.mask;
    if (!k || k.m.v === 0) return s;
    const c = this.buf('m', r);
    blit(c.ctx, s, r); this.cutMask(c, k, r);
    return c;
  }
  cutMask(c, k, r) { const s = this.raw(k, r); c.ctx.globalCompositeOperation = 'destination-out'; blit(c.ctx, s, r); c.ctx.globalCompositeOperation = 'source-over'; }
  raw(l, r) {
    if (l.pend && !l.m.del && !l.ops.length) return l.cv;
    const ov = this.ovOf(l.id);
    if (ov && this.ahead === ov) return this.L;
    let hit = null;
    if (ov) { hit = this.L; hit.ctx.clearRect(r.x, r.y, r.w, r.h); ov.draw(hit.ctx, r); }
    for (const a of this.active) if (a.l === l.id) {
      if (!hit) { hit = this.L; hit.ctx.clearRect(r.x, r.y, r.w, r.h); blit(hit.ctx, l.cv, r); }
      if (!a.s.direct) { a.s.drawTo(hit.ctx, r); continue; }
      // 混色、模糊這類筆刷的畫布是下筆時整張圖層的複本：只疊上自己碰過的格子，才不會蓋掉別人之後畫的
      const q = this.mine && this.mine.n === a.s.span.n && this.mine.m === a.s.span.m ? this.mine : this.mine = new Cells(this.w, this.h);
      q.clear(); q.or(a.s.span); q.or(a.s.cells); q.or(a.s.tail);
      const e = meet(r, new Rect().join(a.s.all).join(a.s.near || new Rect()).int(this.w, this.h)); // 不超過收筆時會更新的範圍
      if (e) for (const k of q.runs(e)) a.s.drawTo(hit.ctx, k);
    }
    return hit || l.cv;
  }
  paintStack(c, r, skip) { this.paintGroup(c, r, skip, this.tree(), '', 0); }
  /* 由下到上的合成步驟：每步是一個底層圖層（或獨立合成的資料夾）加上剪裁在它上面的圖層；「通過」的資料夾直接展開 */
  steps(T, id, skip, out = []) {
    const ls = (T.get(id) || []).filter(l => !skip || !skip(l));
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i];
      let j = i + 1;
      while (j < ls.length && ls[j].m.cl) j++;
      const clips = ls.slice(i + 1, j).filter(k => k.m.v !== 0);
      i = j - 1;
      if (l.m.v === 0) continue;
      if (l.m.fo && l.m.b === 'pass' && l.m.a === 1 && !l.m.ef && !clips.length && !(l.mask && l.mask.m.v !== 0)) this.steps(T, l.id, skip, out);
      else out.push({ l, clips });
    }
    return out;
  }
  ovOf(id) { const o = this.over, l = this.layers.get(id), w = l && l.wait && l.wait.show || null; return !o ? w : o.l === id ? o : (o.also && o.also.find(q => q.l === id)) || w; } // 預覽中的圖層；also 是一起變形的其他圖層
  /* 圖層在 r 之內有內容的範圍；null 表示沒有 */
  grow(r, n) { const x = Math.max(0, r.x - n), y = Math.max(0, r.y - n); return { x, y, w: Math.min(this.w, r.x + r.w + n) - x, h: Math.min(this.h, r.y + r.h + n) - y }; }
  part(l, r, T = this.tree()) { // 有邊界效果時，內容影響的範圍會往外多 n 像素
    if (!l.m.ef) return this.inner(l, r, T);
    const n = l.m.ef[0] + 1, q = this.inner(l, this.grow(r, n), T);
    return q && meet(r, this.grow(q, n));
  }
  /* 邊界效果：s 在 R 的內容（R 比 r 往外多 n + 1），傳回 r 範圍內加上外框的結果。依到內容的距離計算，所以不論分幾塊算都一樣 */
  edge(s, ef, r, R) {
    const [n, col] = ef, W = R.w, H = R.h, c = this.buf('e', r);
    if (r.w <= 0 || r.h <= 0) return c;
    const a = s.ctx.getImageData(R.x, R.y, W, H).data, g = new Int32Array(W * H), far = 1e5;
    let any = false;
    for (let i = 0; i < g.length; i++) { if (a[i * 4 + 3] >= 96) any = true; else g[i] = i < W ? far : g[i - W] + 1; }
    if (any) {
      for (let i = g.length - W - 1; i >= 0; i--) if (g[i + W] + 1 < g[i]) g[i] = g[i + W] + 1;
      const im = c.ctx.createImageData(r.w, r.h), u = new Uint32Array(im.data.buffer), rgb = parseInt(col.slice(1, 3), 16) | parseInt(col.slice(3, 5), 16) << 8 | parseInt(col.slice(5, 7), 16) << 16, v = new Int32Array(W), f = new Float64Array(W), z = new Float64Array(W + 1), x0 = r.x - R.x, y0 = r.y - R.y;
      for (let y = 0; y < r.h; y++) {
        const o = (y + y0) * W;
        let k = -1;
        for (let x = 0; x < W; x++) { // 每列求最近的內容（拋物線下緣）
          const d = g[o + x];
          if (d > n) continue;
          const q = d * d + x * x;
          let t = -1e9;
          while (k >= 0) { t = (q - f[k]) / (2 * (x - v[k])); if (t > z[k]) break; k--; t = -1e9; }
          k++; v[k] = x; f[k] = q; z[k] = t;
        }
        if (k < 0) continue;
        for (let x = 0, j = 0; x < r.w; x++) {
          const X = x + x0;
          while (j < k && z[j + 1] < X) j++;
          const d = g[o + v[j]], e = n + 1 - Math.sqrt((X - v[j]) * (X - v[j]) + d * d);
          if (e > 0) u[y * r.w + x] = (rgb | Math.round(Math.min(1, e) * 255) << 24) >>> 0;
        }
      }
      c.ctx.putImageData(im, r.x, r.y);
    }
    blit(c.ctx, s, r);
    return c;
  }
  inner(l, r, T) {
    if (l.mask && l.mask.m.v !== 0 && !(r = this.seen(l.mask, r))) return null;
    if (l.m.fo) { // 資料夾：裡面各圖層範圍的聯集，都碰不到就不必合成
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (const k of T.get(l.id) || []) {
        const q = k.m.v === 0 || k.m.aj ? null : this.part(k, r, T);
        if (q) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.w); y1 = Math.max(y1, q.y + q.h); }
      }
      return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
    }
    if (l.m.aj || !l.box || this.ovOf(l.id)) return r;
    for (const a of this.active) if (a.l === l.id) return r;
    if (l.box.empty) return null;
    return meet(r, l.box.int(this.w, this.h));
  }
  /* 蒙版沒有完全遮住的範圍（內容改變時才重新掃描） */
  seen(k, r) {
    if (k.pend || this.ovOf(k.id)) return r;
    for (const a of this.active) if (a.l === k.id) return r;
    if (!k.vis || k.vis.rev !== k.rev) {
      const W = this.w, H = this.h, d = new Uint32Array(k.cv.ctx.getImageData(0, 0, W, H).data.buffer);
      let x0 = W, y0 = -1, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) {
        const o = y * W;
        let i = 0;
        while (i < W && d[o + i] >>> 24 === 255) i++;
        if (i === W) continue;
        if (y0 < 0) y0 = y;
        y1 = y;
        if (i < x0) x0 = i;
        for (i = W - 1; i > x1; i--) if (d[o + i] >>> 24 !== 255) { x1 = i; break; }
      }
      k.vis = { rev: k.rev, box: x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } };
    }
    return k.vis.box && meet(r, k.vis.box);
  }
  paintGroup(c, r, skip, T, id, d) { for (const s of this.steps(T, id, skip)) this.paintStep(c, r, skip, T, s, d); }
  paintStep(c, r0, skip, T, { l, clips }, d) {
    const r = this.part(l, r0, T);
    if (l.m.aj) { if (r) this.adjust(c, l, r); for (const k of clips) this.paintStep(c, r0, skip, T, { l: k, clips: [] }, d); return; }
    if (!r) return;
    const plain = (k, r) => {
      if (!k.m.fo) return this.src(k, r);
      const g = this.buf('s' + d, r);
      this.paintGroup(g.ctx, r, skip, T, k.id, d + 1);
      if (k.mask && k.mask.m.v !== 0) this.cutMask(g, k.mask, r);
      return g;
    };
    const ef = l.m.ef, R = ef ? this.grow(r, ef[0] + 1) : r, src = (k, r) => { if (!k.m.ef) return plain(k, r); const q = this.grow(r, k.m.ef[0] + 1); return this.edge(plain(k, q), k.m.ef, r, q); };
    let s = plain(l, R);
    if (clips.length) { // 剪裁的內容畫在外框裡面，外框最後才加
      const gc = this.buf('g' + d, R), G = gc.ctx;
      blit(G, s, R);
      for (const k of clips) {
        const q = this.part(k, R, T);
        if (!q) continue;
        if (k.m.aj) { this.adjust(G, k, q); continue; }
        const ks = src(k, q), cc = this.buf('c' + d, q), C = cc.ctx;
        blit(C, ks, q);
        C.save(); C.beginPath(); C.rect(q.x, q.y, q.w, q.h); C.clip(); C.globalCompositeOperation = 'destination-in'; blit(C, gc, q); C.restore();
        G.globalAlpha = k.m.a; G.globalCompositeOperation = gco(k.m.b); blit(G, cc, q);
        G.globalAlpha = 1; G.globalCompositeOperation = 'source-over';
      }
      s = gc;
    }
    if (ef) s = this.edge(s, ef, r, R);
    c.globalAlpha = l.m.a; c.globalCompositeOperation = gco(l.m.b);
    blit(c, s, r);
    if (s === this.L && this.active.size > 1) c.getImageData(0, 0, 1, 1); // 好幾個人同時畫：下一個圖層也要用 L，先真正畫完，否則瀏覽器會把整張 L 複製一份
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  /* 目前圖層以下的合成結果分塊快取；回傳可沿用的步驟數 */
  below(T, steps) {
    const has = (l, id) => l.id === id || (l.m.fo && (T.get(l.id) || []).some(k => has(k, id))), n = steps.findIndex(s => has(s.l, this.focus) || s.clips.some(k => has(k, this.focus)));
    if (n < 3) { this.sig = null; return 0; }
    const sig = [this.bg], busy = new Set([...this.active].map(a => a.l));
    let live = false;
    for (const l of this.layers.values()) if (l.wait && l.wait.show) busy.add(l.id);
    if (this.over) { busy.add(this.over.l); if (this.over.also) this.over.also.forEach(q => busy.add(q.l)); }
    const add = l => { sig.push(l, l.rev, l.m); if (busy.has(l.id)) live = true; if (l.mask) { sig.push(l.mask, l.mask.rev, l.mask.m); if (busy.has(l.mask.id)) live = true; } if (l.m.fo) (T.get(l.id) || []).forEach(add); };
    for (let i = 0; i < n; i++) { add(steps[i].l); steps[i].clips.forEach(add); }
    const old = this.sig, keep = !live && old && old.length === sig.length && sig.every((v, i) => v === old[i]);
    this.sig = live ? null : sig;
    if (!keep) this.tiles = null; // 連續兩次相同才值得快取
    return keep ? n : 0;
  }
  fill(c, r, T, steps, n) { // 用快取畫出 r 範圍內最下面 n 步的結果
    const U = this.under || (this.under = mk(this.w, this.h)), Z = 256, W = Math.ceil(this.w / Z);
    this.tiles = this.tiles || new Set();
    for (let y = Math.floor(r.y / Z); y * Z < r.y + r.h; y++) for (let x = Math.floor(r.x / Z); x * Z < r.x + r.w; x++) {
      if (this.tiles.has(y * W + x)) continue;
      this.tiles.add(y * W + x);
      const q = { x: x * Z, y: y * Z, w: Math.min(Z, this.w - x * Z), h: Math.min(Z, this.h - y * Z) };
      U.ctx.clearRect(q.x, q.y, q.w, q.h);
      if (this.bg) { U.ctx.fillStyle = this.bg; U.ctx.fillRect(q.x, q.y, q.w, q.h); }
      for (let i = 0; i < n; i++) this.paintStep(U.ctx, q, null, T, steps[i], 0);
    }
    blit(c, U, r);
  }
  /* 合併、復原、改合成模式這類一次性的大範圍更新：分幾幀算，畫面先維持原樣，全部算好才一次換上，不會停住也不會看到一塊塊更新。
     正在畫、正在預覽，或短時間內一直變（拖滑桿）時照舊馬上更新 */
  calm() {
    const now = performance.now();
    if (this.veil) {
      if (this.active.size || this.over) { this.veil = false; this.copy(); } // 開始畫了：換上目前算好的，其餘照樣慢慢補
      else if (!this.dirty.empty) { this.bigAt = now; return true; } // 又有新的變動：這一幀全部算完
      return false;
    }
    if (this.dirty.empty || !this.show || this.loading || this.active.size || this.over) return false;
    let n = 0;
    if (!this.whole) for (const v of this.cells.f) n += v;
    if (!this.whole && n < this.cells.f.length * .3) return false;
    const often = now - this.bigAt < 150;
    this.bigAt = now;
    if (often) return false;
    if (this.whole) this.lazy.f.fill(1); else this.lazy.or(this.cells);
    this.lazy.on = this.veil = true;
    this.dirty.reset(); this.cells.clear(); this.fine.clear(); this.whole = false;
    return false;
  }
  render(slow) { // slow：可以慢慢更新的部分，這一幀只做一些
    if (slow && this.calm()) slow = false;
    if (!this.lazy.on) return this.draw();
    const t = performance.now(), end = t + (this.veil ? 13 : 10);
    let r = false, now = t;
    do { // 一小塊一小塊做到約 10 毫秒。每塊的成本差很多（色調補償比單純複製慢十幾倍），所以邊做邊看時間
      const a = now;
      this.some(!slow); r = this.draw() || r;
      now = performance.now();
      if (slow) this.px = clamp(this.px * clamp(5 / Math.max(.3, now - a), .25, 2), 6.6e4, 1e6);
    } while (this.lazy.on && now + (now - t) / 3 < end);
    if (!this.veil) return r;
    if (this.lazy.on) return false;
    this.veil = this.stale = false; this.copy();
    return true;
  }
  draw() {
    for (const { s } of this.active) {
      const d = s.flush();
      this.take(s, d);
      if (s.tip && s.b.k !== 'liq') this.dirty.join(s.peek(d));
    }
    if (this.dirty.empty) return false;
    const T = this.tree(), rim = id => (T.get(id) || []).reduce((n, l) => l.m.v === 0 ? n : Math.max(n, (l.m.ef ? l.m.ef[0] + 1 : 0) + (l.m.fo ? rim(l.id) : 0)), 0), c = this.comp.ctx;
    const q = this.dirty.int(this.w, this.h), e = rim(''), thin = this.fine.on && !this.whole && !e && !this.active.size && !this.cells.on;
    if (!thin) this.coarse();
    const rs = q.w <= 0 || q.h <= 0 ? [] : this.whole || e ? [this.grow(q, e)] : (thin ? this.fine : this.cells).runs(q); // 邊界效果會影響到遠處，仍用整個矩形
    const all = rs.length === 1 && rs[0].w * rs[0].h > this.w * this.h * .6;
    this.dirty.reset(); this.cells.clear(); this.fine.clear(); this.whole = false;
    if (!rs.length) return false;
    if (rs.length === 1 && rs[0].w === this.w && rs[0].h === this.h) { const h = this.h >> 1; rs[0] = { x: 0, y: 0, w: this.w, h }; rs.push({ x: 0, y: h, w: this.w, h: this.h - h }); } // 整張也分兩塊合成，捨入才會和分格更新完全一樣
    const steps = this.steps(T, ''), n = this.below(T, steps), ov = thin && this.over && !this.over.also && !steps.some(s => s.clips.length || s.l.m.fo || s.l.m.aj || s.l.mask || (s.l.wait && s.l.wait.show)) ? this.over : null;
    if (ov) { for (const r of rs) { this.L.ctx.clearRect(r.x, r.y, r.w, r.h); ov.draw(this.L.ctx, r); } this.ahead = ov; } // 小塊很多：預覽的圖層先全部畫好，合成完再一起搬到畫面，不必每塊都等畫布
    for (const r of rs) {
      c.clearRect(r.x, r.y, r.w, r.h);
      if (n) this.fill(c, r, T, steps, n);
      else if (this.bg) { c.fillStyle = this.bg; c.fillRect(r.x, r.y, r.w, r.h); }
      for (let i = n; i < steps.length; i++) this.paintStep(c, r, null, T, steps[i], 0);
      if (ov) continue;
      if (this.show && !all && !this.veil) this.copy(r); else settled(this.comp); // 每格合成完就真正畫完，接著改暫存畫布才不會被整張複製
    }
    if (ov) { this.ahead = null; if (this.show && !all && !this.veil) for (const r of rs) this.copy(r); }
    if (all && !this.veil) { this.copy(); this.stale = false; }
    return true;
  }
  flat(bg, skip) {
    const c = mk(this.w, this.h);
    if (bg) { c.ctx.fillStyle = bg; c.ctx.fillRect(0, 0, this.w, this.h); }
    this.paintStack(c.ctx, { x: 0, y: 0, w: this.w, h: this.h }, skip);
    return c;
  }
}

/* ---------- 文字。an：0 靠前、1 置中（點的位置就是正中央）、2 靠後；lh 行距；ol 邊緣 [粗細, 顏色]；vf 直書時轉正括號與長音 ---------- */
const TURN = /[ー～〜—–―…‥（）()「」『』【】《》〈〉〔〕［］\[\]{}｛｝<>＜＞=＝~|｜\-]/;
function textLay(c, op) { // 設定字型並算出每段文字的位置與整體範圍
  const z = num(op.z, 4, 800, 40), fam = { sans: '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif', serif: '"Noto Serif TC","PMingLiU","Songti TC",serif', hand: '"DFKai-SB","BiauKai","Kaiti TC",cursive', round: '"Yuanti TC","Arial Rounded MT Bold","Microsoft JhengHei",sans-serif' }[op.ff] || 'sans-serif';
  c.font = `${op.bo ? '700 ' : ''}${z}px ${fam}`;
  c.textBaseline = 'top';
  const lines = String(op.x).slice(0, 2000).split('\n'), X = num(op.px, -1e4, 1e4, 0), Y = num(op.py, -1e4, 1e4, 0), lh = num(op.lh, .8, 3, 1.3), an = op.an === 1 || op.an === 2 ? op.an : 0, all = (lines.length - 1) * z * lh + z, it = [];
  if (op.ve) {
    const x0 = an === 1 ? X + all / 2 : X, cs = lines.map(s => [...s]), H = Math.max(...cs.map(s => s.length)) * z * 1.08, top = n => Y - (an === 1 ? H / 2 : an ? n * z * 1.08 : 0); // 置中時各行上緣對齊
    c.textAlign = 'center';
    cs.forEach((s, i) => s.forEach((ch, j) => it.push([ch, x0 - i * z * lh - z / 2, top(s.length) + j * z * 1.08, op.vf && TURN.test(ch)])));
    return { z, it, box: [x0 - all, Y - H * an / 2, all, H] };
  }
  const W = Math.max(...lines.map(s => c.measureText(s).width)), y0 = an === 1 ? Y - all / 2 : Y;
  c.textAlign = ['left', 'center', 'right'][an];
  lines.forEach((s, i) => it.push([s, X, y0 + i * z * lh]));
  return { z, it, box: [X - W * an / 2, y0, W, all] };
}
function drawText(c, op) {
  const { z, it } = textLay(c, op), put = f => {
    for (const [s, x, y, turn] of it) {
      if (!turn) { c[f](s, x, y); continue; }
      c.save(); c.translate(x, y + z / 2); c.rotate(Math.PI / 2); c.textBaseline = 'middle'; c[f](s, 0, 0); c.restore();
    }
  };
  if (op.c !== '' && Array.isArray(op.ol) && isColor(op.ol[1]) && op.ol[0] > 0) { c.strokeStyle = op.ol[1]; c.lineWidth = num(op.ol[0], 0, 100, 0) * 2; c.lineJoin = 'round'; put('strokeText'); }
  c.fillStyle = isColor(op.c) ? op.c : '#000';
  put('fillText');
}

/* ---------- 未信任資料檢查 ---------- */
/* ---------- 圖案重複鋪滿整張畫布。r＝一格的位置與大小；tl＝[角度, 排列, 間距]，排列：0 格狀、1 交錯、2 左右上下鏡射 ---------- */
const cleanTile = v => Array.isArray(v) && v.length === 3 && v.every(k => typeof k === 'number' && isFinite(k)) ? [clamp(v[0], -180, 180), clamp(Math.round(v[1]), 0, 2), clamp(Math.round(v[2]), 0, 2000)] : null;
const TILE_MAX = 16e6;
function tilePage(c, op, W, H) {
  const t = cleanTile(op.tl);
  if (!t) return;
  const [x, y, w, h] = op.r.map(v => Math.round(num(v, -1e4, 1e4, 1))), [an, how, gap] = t, cw = w + gap, ch = h + gap, nx = how === 2 ? 2 : 1, ny = how ? 2 : 1;
  if (w < 2 || h < 2 || cw * nx * ch * ny > TILE_MAX) return;
  const u = mk(cw * nx, ch * ny), q = u.ctx, im = op._im; // 先排好最小的重複單位，再整片鋪上去，接縫才不會露出來
  q.imageSmoothingQuality = 'high';
  if (how === 2) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { q.setTransform(i ? -1 : 1, 0, 0, j ? -1 : 1, i ? cw * 2 - gap : 0, j ? ch * 2 - gap : 0); q.drawImage(im, 0, 0, w, h); }
  else { q.drawImage(im, 0, 0, w, h); if (how) { const s = Math.round(cw / 2); q.drawImage(im, s, ch, w, h); q.drawImage(im, s - cw, ch, w, h); } }
  q.setTransform(1, 0, 0, 1, 0, 0);
  const p = c.createPattern(u, 'repeat'), a = an * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
  p.setTransform(new DOMMatrix(an ? [cs, sn, -sn, cs, x, y] : [1, 0, 0, 1, x, y]));
  c.fillStyle = p; c.fillRect(0, 0, W, H);
}
function cleanOp(o) {
  if (!o || typeof o !== 'object' || typeof o.i !== 'string' || typeof o.l !== 'string' || o.i.length > 60 || !/^[\w-]{1,40}$/.test(o.l) || !isFinite(o.t)) return null;
  if (o.c !== undefined && o.c !== '' && !isColor(o.c)) return null;
  const q = Object.assign({}, o);
  for (const k in q) if (k[0] === '_') delete q[k];
  if (q.s && !okSel(q.s)) delete q.s;
  if (q.sf !== undefined && !(q.s && typeof q.sf === 'number' && q.sf >= 1 && q.sf <= 200)) delete q.sf;
  fixOp(q);
  try {
    if (q.k === 'b') {
      q._p = dec(String(q.p), 3); if (q._p.length < 3) return null;
      if (q.vr && !(Array.isArray(q.vr) && q.vr.length === 2 && q.vr.every(v => typeof v === 'number' && isFinite(v)) && q.vr[0] < q.vr[1])) delete q.vr;
    }
    else if (q.k === 'g' || q.k === 'im' || q.k === 'xf') { const a = q[{ g: 'g', im: 'r', xf: 'm' }[q.k]]; if (!Array.isArray(a) || a.length < 4) return null; if (q.k === 'im' && q.tl !== undefined && !(q.tl = cleanTile(q.tl))) delete q.tl; }
    else if (q.k === 'pf' || q.k === 'ms') {
      const ok = (a, n) => Array.isArray(a) && a.length === n && a.every(v => typeof v === 'number' && Math.abs(v) <= 1e5);
      if (q.k === 'ms') { const g = q.mn; return ok(q.r, 4) && q.r[2] > 0 && q.r[3] > 0 && ok(g, 2) && g.every(v => Number.isInteger(v) && v >= 1 && v <= 8) && ok(q.mp, (g[0] + 1) * (g[1] + 1) * 2) ? q : null; }
      if (!ok(q.r, 4) || !(q.r[2] > 0 && q.r[3] > 0) || !ok(q.q, 8)) return null;
    } else if (!['f', 'clr', 'fl', 't', 'mg', 'am', 'lc', 'tn', 'ef'].includes(q.k)) return null;
  } catch { return null; }
  return q;
}
/* ---------- 網點：依濃度（越黑、越不透明越濃）把內容換成黑色網點。tn = [間距, 角度] ---------- */
const cleanTone = v => Array.isArray(v) && v.length === 2 && v.every(k => typeof k === 'number' && isFinite(k)) ? [clamp(Math.round(v[0] * 2) / 2, 3, 60), clamp(Math.round(v[1]), 0, 90)] : null;
let toneT = null;
function toneTable() { // 各位置要多濃才會上墨；依面積排序，所以濃度 30% 的地方剛好約有 30% 是黑的
  if (toneT) return toneT;
  const N = 256, n = 1024, c = new Float64Array(n + 1), g = new Float64Array(N);
  for (let i = 0; i < N; i++) g[i] = toneWave((i + .5) / N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) c[Math.round((g[x] + g[y] + 2) / 4 * n)]++;
  toneT = new Float32Array(n + 1);
  for (let i = n, s = 0; i >= 0; i--) { toneT[i] = (s + c[i] / 2) / (N * N); s += c[i]; }
  return toneT;
}
function toneWave(f) { f = f - Math.floor(f); if (f > .5) f = 1 - f; return f <= .25 ? 1 - 8 * f * f : 8 * (.5 - f) * (.5 - f) - 1; } // 只用四則運算的近似餘弦波
function toneRect(im, ox, oy, tn) {
  const d = im.data, w = im.width, h = im.height, T = toneTable(), [p, deg] = tn, rad = deg * Math.PI / 180, ca = Math.round(Math.cos(rad) * 1e6) / 1e6 / p, sa = Math.round(Math.sin(rad) * 1e6) / 1e6 / p, k = Math.max(1.4, p * .45);
  for (let y = 0, q = 0; y < h; y++) for (let x = 0; x < w; x++, q += 4) {
    const al = d[q + 3];
    if (!al) continue;
    const D = al * (255 - (d[q] * 299 + d[q + 1] * 587 + d[q + 2] * 114) / 1000) / 65025;
    let v = 0;
    if (D >= .996) v = 1;
    else if (D > .004) {
      const X = ox + x + .5, Y = oy + y + .5;
      v = clamp((D - T[Math.round((toneWave(X * ca + Y * sa) + toneWave(Y * ca - X * sa) + 2) * 256)]) * k + .5, 0, 1);
      v *= Math.min(1, D * k * 2); v = 1 - (1 - v) * Math.min(1, (1 - D) * k * 2);
    }
    d[q] = d[q + 1] = d[q + 2] = 0; d[q + 3] = Math.round(v * 255);
  }
}
function tintOn(x, col, r, again) {
  x.globalCompositeOperation = 'saturation'; x.fillStyle = '#000'; x.fillRect(r.x, r.y, r.w, r.h); // 去色
  x.globalCompositeOperation = 'screen'; x.fillStyle = col; x.fillRect(r.x, r.y, r.w, r.h);
  x.globalCompositeOperation = 'destination-in'; again(); // 還原透明度
  x.globalCompositeOperation = 'source-over';
}
function tintHex(c, col) { // 單一顏色套用圖層顏色後的樣子
  const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), a = p(c), b = p(col), y = .3 * a[0] + .59 * a[1] + .11 * a[2];
  return '#' + b.map(v => Math.round(v + y - v * y / 255).toString(16).padStart(2, '0')).join('');
}
/* 濾鏡參數以前存在 v，和復原的版本號撞名；載入舊紀錄時搬到 fv。已經被版本號蓋掉的參數維持原樣（畫面不變） */
function fixOp(o) {
  if (o.k === 'fl' && Array.isArray(o.v)) { if (!o.fv) o.fv = o.v; delete o.v; }
  if (o.v !== undefined && typeof o.v !== 'number') o.v = 1;
  return o;
}
Doc.xfMin = 1e6; // 超過這麼多像素，變形就分幾幀做
const bareOp = o => { const q = {}; for (const k in o) if (k[0] !== '_') q[k] = o[k]; return q; };
const okPoly = (s, n = 600) => { try { return typeof s === 'string' && s.length < n && dec(s, 2).length >= 6; } catch { return false; } };
const cleanEdge = v => Array.isArray(v) && typeof v[0] === 'number' && v[0] >= 1 && typeof v[1] === 'string' && /^#[0-9a-f]{6}$/i.test(v[1]) ? [Math.min(60, Math.round(v[0])), v[1]] : null; // 邊界效果 [粗細, 顏色]
function cleanMeta(m) { // fr：漫畫分格的外框（資料夾）；fb：分格裡的框線圖層；bl：對話框的本體與尾巴
  m = m || {};
  return { n: String(m.n || '圖層').slice(0, 60), o: num(m.o, -1e9, 1e9, 0), v: m.v === 0 ? 0 : 1, a: num(m.a, 0, 1, 1), b: BLEND_SET.has(m.b) || (m.fo && m.b === 'pass') ? m.b : 'source-over', ...(m.fo ? { fo: 1, ...(okPoly(m.fr) ? { fr: m.fr } : {}) } : { ...(cleanAdj(m.aj) ? { aj: cleanAdj(m.aj) } : {}), ...(m.fb ? { fb: 1 } : {}), ...(Array.isArray(m.bl) && m.bl.length && m.bl.length <= 24 && m.bl.every(s => okPoly(s, 3000)) ? { bl: m.bl.slice() } : {}), ...(m.lc && isColor(m.lc) ? { lc: m.lc } : {}), ...(cleanTone(m.tn) ? { tn: cleanTone(m.tn) } : {}) }), ...(typeof m.mo === 'string' && /^[\w-]{1,40}$/.test(m.mo) ? { mo: m.mo } : {}), ...(typeof m.pa === 'string' && /^[\w-]{1,40}$/.test(m.pa) ? { pa: m.pa } : {}), ...(cleanEdge(m.ef) && !m.aj ? { ef: cleanEdge(m.ef) } : {}), cl: m.cl ? 1 : 0, al: m.al ? 1 : 0, lk: m.lk ? 1 : 0, rf: m.rf ? 1 : 0, dr: m.dr ? 1 : 0, del: m.del ? 1 : 0 };
}

/* ---------- PSD 讀取 ---------- */
const PSD_NEAR = { lbrn: 'multiply', dkCl: 'darken', lgCl: 'lighten', vLit: 'hard-light', lLit: 'hard-light', pLit: 'hard-light', hMix: 'hard-light', fsub: 'difference', fdiv: 'color-dodge', diss: 'source-over' }; // 沒有的合成模式用最接近的代替
const PSD_ADJ = new Set(['levl', 'curv', 'hue ', 'hue2', 'brit', 'CgEd', 'blnc', 'selc', 'thrs', 'post', 'nvrt', 'grdm', 'expA', 'vibA', 'blwh', 'phfl', 'mixr', 'clrL', 'SoCo', 'GdFl', 'PtFl']);
async function inflate(u, max) {
  const r = new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(), o = new Uint8Array(max);
  for (let n = 0; ;) { const { done, value } = await r.read(); if (done) return o; if (n + value.length > max) { o.set(value.subarray(0, max - n), n); r.cancel(); return o; } o.set(value, n); n += value.length; }
}
/* 傳回 { w, h, layers（由下到上）, flat() }；每個圖層的 pixels()、maskPixels() 要用時才解開 */
function parsePSD(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf);
  let p = 0;
  const u8 = () => v.getUint8(p++), u16 = () => (p += 2, v.getUint16(p - 2)), i16 = () => (p += 2, v.getInt16(p - 2)), u32 = () => (p += 4, v.getUint32(p - 4)), i32 = () => (p += 4, v.getInt32(p - 4)), str = n => { if (p + n > u.length) throw new Error('檔案不完整'); let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(u[p++]); return s; };
  if (str(4) !== '8BPS') throw new Error('這不是 PSD 檔');
  if (u16() !== 1) throw new Error('不支援 PSB（大型文件格式），請另存成 PSD');
  p += 6;
  const nc = u16(), h = u32(), w = u32(), depth = u16(), mode = u16(), B = depth / 8;
  if (mode !== 3 && mode !== 1) throw new Error('只支援 RGB 或灰階的 PSD，請先轉換色彩模式');
  if (depth !== 8 && depth !== 16) throw new Error('只支援 8 或 16 位元的 PSD');
  if (!w || !h || w > 30000 || h > 30000 || w * h > 2e8) throw new Error('畫布尺寸過大');
  const skip = () => { const n = u32(); p += n; };
  skip(); skip(); // 色表、影像資源
  const end = u32() + p, layers = [], nCol = mode === 3 ? 3 : 1;
  const plane = async (at, len, cw, ch, comp, lens) => { // 一個色版，一律變成 8 位元
    const n = cw * ch, o = new Uint8Array(n), row = cw * B;
    let d = null;
    if (comp === 0) d = u.subarray(at, at + len);
    else if (comp === 1) {
      d = new Uint8Array(row * ch);
      for (let y = 0, q = at; y < ch; y++) {
        const stop = q + lens(y);
        let x = y * row;
        const lim = x + row;
        while (q < stop && x < lim) { const c = u[q++]; if (c < 128) { const k = Math.min(c + 1, lim - x); d.set(u.subarray(q, q + k), x); q += c + 1; x += k; } else if (c > 128) { const k = Math.min(257 - c, lim - x); d.fill(u[q++], x, x + k); x += k; } }
        q = stop;
      }
    } else if (comp === 2 || comp === 3) {
      d = await inflate(u.subarray(at, at + len), row * ch);
      if (comp === 3) for (let y = 0; y < ch; y++) {
        const s = y * row;
        if (B === 1) for (let x = 1; x < cw; x++) d[s + x] = d[s + x] + d[s + x - 1];
        else for (let x = 1; x < cw; x++) { const i = s + x * 2, t = ((d[i] << 8 | d[i + 1]) + (d[i - 2] << 8 | d[i - 1])) & 65535; d[i] = t >> 8; d[i + 1] = t & 255; }
      }
    } else throw new Error('不認得的壓縮方式');
    if (B === 1) o.set(d.subarray(0, n)); else for (let i = 0; i < n; i++) o[i] = Math.round(((d[i * 2] << 8) | d[i * 2 + 1]) / 257);
    return o;
  };
  const chan = (c, cw, ch) => { // 圖層裡的色版：壓縮方式＋資料
    if (c.len < 2 || cw <= 0 || ch <= 0) return null;
    const comp = v.getUint16(c.at), at = c.at + 2;
    if (comp !== 1) return plane(at, c.len - 2, cw, ch, comp);
    return plane(at + ch * 2, 0, cw, ch, 1, y => v.getUint16(at + y * 2));
  };
  const crop = (r, get) => { // 只留畫布內的部分
    const x0 = Math.max(0, r.l), y0 = Math.max(0, r.t), x1 = Math.min(w, r.r), y1 = Math.min(h, r.b);
    if (x1 <= x0 || y1 <= y0) return null;
    const im = new ImageData(x1 - x0, y1 - y0), cw = r.r - r.l;
    for (let y = y0, i = 0; y < y1; y++) for (let x = x0, k = (y - r.t) * cw + x0 - r.l; x < x1; x++, k++, i += 4) get(im.data, i, k);
    return { x: x0, y: y0, im };
  };
  const color = (C, A) => { const [R, G, Z] = nCol === 3 ? C : [C[0], C[0], C[0]]; return (d, i, k) => { d[i] = R ? R[k] : 0; d[i + 1] = G ? G[k] : 0; d[i + 2] = Z ? Z[k] : 0; d[i + 3] = A ? A[k] : 255; }; };
  const big = r => (r.r - r.l) * (r.b - r.t) > 2e8 || r.r < r.l || r.b < r.t;
  const readLayers = () => {
    const n = Math.abs(i16()), rs = [];
    for (let i = 0; i < n; i++) {
      const t = i32(), l = i32(), b = i32(), r = i32(), k = u16(), ch = [];
      for (let j = 0; j < k; j++) ch.push({ id: i16(), len: u32() });
      const L = { r: { t, l, b, r }, ch, name: '', sec: 0, mask: null, fill: 1, adj: false, fx: false };
      if (str(4) !== '8BIM') throw new Error('圖層資料損壞');
      L.key = str(4); L.a = u8() / 255; L.cl = u8(); const f = u8(); u8(); L.v = f & 2 ? 0 : 1; L.al = f & 1;
      const stop = u32() + p, ml = u32() + p;
      if (ml - p >= 18) { L.mask = { r: { t: i32(), l: i32(), b: i32(), r: i32() }, def: u8() }; L.mask.off = u8() & 2 ? 1 : 0; }
      p = ml; skip();
      const pl = u8(), ps = p; L.name = str(pl); p = ps - 1 + Math.ceil((pl + 1) / 4) * 4;
      while (p + 12 <= stop) {
        const sg = str(4), key = str(4), len = u32(), at = p;
        if (sg !== '8BIM' && sg !== '8B64') break;
        if (key === 'luni') { const m = Math.min(u32(), 255); let s = ''; for (let j = 0; j < m; j++) { const c = u16(); if (c) s += String.fromCharCode(c); } L.name = s; }
        else if (key === 'lsct' || key === 'lsdk') { L.sec = u32(); if (len >= 12 && str(4) === '8BIM') L.gkey = str(4); }
        else if (key === 'iOpa') L.fill = u8() / 255;
        else if (PSD_ADJ.has(key)) L.adj = true;
        else if (key === 'lfx2' || key === 'lrFX') L.fx = true;
        p = at + len + (len & 1);
      }
      p = stop; rs.push(L);
    }
    for (const L of rs) {
      for (const c of L.ch) { c.at = p; p += c.len; }
      if (p > u.length) throw new Error('檔案不完整，請重新存檔或下載');
      const get = id => L.ch.find(c => c.id === id), R = L.r, cw = R.r - R.l, chh = R.b - R.t;
      L.pixels = async () => {
        if (big(R) || !get(0)) return null;
        const C = [];
        for (let j = 0; j < nCol; j++) C.push(get(j) ? await chan(get(j), cw, chh) : null);
        return C[0] ? crop(R, color(C, get(-1) ? await chan(get(-1), cw, chh) : null)) : null;
      };
      L.maskPixels = async () => { // 這裡的蒙版：濃的地方＝隱藏
        const M = L.mask, c = get(-2);
        if (!M || !c || big(M.r)) return null;
        const q = await chan(c, M.r.r - M.r.l, M.r.b - M.r.t), im = new ImageData(w, h), D = im.data;
        for (let i = 3; i < D.length; i += 4) D[i] = 255 - M.def;
        if (q) { const cwm = M.r.r - M.r.l; for (let y = Math.max(0, M.r.t); y < Math.min(h, M.r.b); y++) for (let x = Math.max(0, M.r.l); x < Math.min(w, M.r.r); x++) D[(y * w + x) * 4 + 3] = 255 - q[(y - M.r.t) * cwm + x - M.r.l]; }
        return { x: 0, y: 0, im };
      };
      layers.push(L);
    }
  };
  if (end - p >= 6) {
    const n = u32(), at = p;
    if (n) readLayers();
    p = at + n;
    if (!layers.length && p + 4 < end) { // 16 位元的圖層放在後面的附加資料裡
      skip();
      while (p + 12 <= end) { const sg = str(4), key = str(4), len = u32(), q = p; if (sg !== '8BIM' && sg !== '8B64') break; if (key === 'Lr16' || key === 'Layr') { readLayers(); break; } p = q + Math.ceil(len / 4) * 4; }
    }
  }
  const flat = async () => { // 沒有圖層資料時，用合併好的影像
    const comp = v.getUint16(end), at = end + 2, C = [], use = Math.min(nc, nCol + 1), row = w * B;
    if (comp === 1) {
      let q = at + nc * h * 2;
      for (let c = 0; c < use; c++) { const s = q, o = at + c * h * 2; for (let y = 0; y < h; y++) q += v.getUint16(o + y * 2); C.push(await plane(s, 0, w, h, 1, y => v.getUint16(o + y * 2))); }
    } else if (comp === 0) for (let c = 0; c < use; c++) C.push(await plane(at + c * row * h, row * h, w, h, 0));
    else throw new Error('不認得的壓縮方式');
    return crop({ t: 0, l: 0, b: h, r: w }, color(C, C[nCol]));
  };
  return { w, h, layers, flat };
}

/* ---------- PSD 匯出（保留圖層） ---------- */
function toPSD(doc) {
  const parts = [], W = doc.w, H = doc.h;
  const u8 = (...a) => Uint8Array.from(a), be = (v, n) => { const a = new Uint8Array(n); for (let i = n - 1; i >= 0; i--) { a[i] = v & 255; v = Math.floor(v / 256); } return a; };
  const asc = s => Uint8Array.from(s, c => c.charCodeAt(0)), size = a => a.reduce((s, b) => s + b.length, 0);
  const pack = (d, w, h, ch) => { // PackBits
    const rows = [], lens = new Uint8Array(h * 2), row = new Uint8Array(w);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) row[x] = d[(y * w + x) * 4 + ch];
      const o = [];
      let i = 0;
      while (i < w) {
        let n = 1;
        while (i + n < w && n < 128 && row[i + n] === row[i]) n++;
        if (n > 2) { o.push(257 - n, row[i]); i += n; continue; }
        const s = i;
        while (i < w && i - s < 128 && !(i + 2 < w && row[i] === row[i + 1] && row[i] === row[i + 2])) i++;
        o.push(i - s - 1);
        for (let k = s; k < i; k++) o.push(row[k]);
      }
      lens[y * 2] = o.length >> 8; lens[y * 2 + 1] = o.length & 255;
      rows.push(Uint8Array.from(o));
    }
    return { lens, rows };
  };
  parts.push(asc('8BPS'), be(1, 2), new Uint8Array(6), be(3, 2), be(H, 4), be(W, 4), be(8, 2), be(3, 2), be(0, 4), be(0, 4));
  const layers = [];
  if (doc.bg) { const c = mk(W, H); c.ctx.fillStyle = doc.bg; c.ctx.fillRect(0, 0, W, H); layers.push({ cv: c, m: cleanMeta({ n: '紙張' }) }); }
  const T = doc.tree(), none = mk(W, H), walk = k => { for (const l of T.get(k) || []) { if (l.m.fo) { layers.push({ cv: none, m: cleanMeta({ n: '</Layer group>' }), sec: 3 }); walk(l.id); layers.push({ cv: none, m: l.m, sec: 1, mask: l.mask }); } else if (l.m.ef) { const f = { x: 0, y: 0, w: W, h: H }, c = mk(W, H); c.ctx.drawImage(doc.edge(doc.src(l, f), l.m.ef, f, f), 0, 0); layers.push({ cv: c, m: l.m }); } else if (l.m.lc || l.m.tn) { const c = mk(W, H); c.ctx.drawImage(doc.look(l, l.cv, { x: 0, y: 0, w: W, h: H }), 0, 0); layers.push({ cv: c, m: l.m, mask: l.mask }); } else layers.push(l); } };
  walk('');
  const recs = [], data = [];
  for (const l of layers) {
    const full = l.cv.ctx.getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (full[(y * W + x) * 4 + 3]) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; y1 = y + 1; }
    if (x1 <= x0) { x0 = y0 = 0; x1 = y1 = 1; }
    const w = x1 - x0, h = y1 - y0, d = l.cv.ctx.getImageData(x0, y0, w, h).data, chs = [3, 0, 1, 2].map(c => pack(d, w, h, c));
    let mb = null;
    if (l.mask) { const md = l.mask.cv.ctx.getImageData(0, 0, W, H).data; for (let i = 3; i < md.length; i += 4) md[i] = 255 - md[i]; mb = [be(0, 4), be(0, 4), be(H, 4), be(W, 4), u8(255, l.mask.m.v === 0 ? 2 : 0, 0, 0)]; chs.push(pack(md, W, H, 3)); }
    const key = l.m.b === 'pass' ? 'pass' : (BLENDS.find(b => b[0] === l.m.b) || BLENDS[0])[2], nm = [...l.m.n], luni = [be(l.m.n.length, 4)];
    for (let i = 0; i < l.m.n.length; i++) luni.push(be(l.m.n.charCodeAt(i), 2));
    if (l.m.n.length % 2) luni.push(be(0, 2));
    const pas = asc(nm.map(c => c.charCodeAt(0) < 128 ? c : '_').join('').slice(0, 31)), pad = (4 - (pas.length + 1) % 4) % 4;
    const extra = [...(mb ? [be(20, 4), ...mb] : [be(0, 4)]), be(0, 4), u8(pas.length), pas, new Uint8Array(pad), asc('8BIMluni'), be(size(luni), 4), ...luni, ...(l.sec ? [asc('8BIMlsct'), be(12, 4), be(l.sec, 4), asc('8BIM' + key)] : [])];
    recs.push(be(y0, 4), be(x0, 4), be(y1, 4), be(x1, 4), be(chs.length, 2));
    chs.forEach((c, i) => recs.push(be([65535, 0, 1, 2, 65534][i], 2), be(2 + c.lens.length + size(c.rows), 4)));
    recs.push(asc('8BIM' + key), u8(Math.round(l.m.a * 255), l.m.cl ? 1 : 0, (l.m.v ? 0 : 2) | (l.m.al ? 1 : 0), 0), be(size(extra), 4), ...extra);
    for (const c of chs) data.push(be(1, 2), c.lens, ...c.rows);
  }
  const info = [be(layers.length, 2), ...recs, ...data];
  let n = size(info);
  if (n % 2) { info.push(u8(0)); n++; }
  parts.push(be(n + 8, 4), be(n, 4), ...info, be(0, 4));
  const m = doc.flat(doc.bg || '#ffffff').ctx.getImageData(0, 0, W, H).data, mc = [0, 1, 2].map(c => pack(m, W, H, c));
  parts.push(be(1, 2), ...mc.map(c => c.lens), ...mc.flatMap(c => c.rows));
  return new Blob(parts, { type: 'image/vnd.adobe.photoshop' });
}
