/* 濾鏡與填色範圍的計算。主執行緒和背景（Web Worker）共用這一份，結果才會完全相同。這裡不能用到畫布或網頁的東西 */
'use strict';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const num = (v, a, b, d) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d;
function rng(s) { return rngOf({ a: s }); }
function rngOf(R) { // R.a 是目前的狀態，可以先記下來再還原
  return () => {
    const a = R.a = R.a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const M = Math.max(r, g, b), d = M - Math.min(r, g, b);
  let h = 0;
  if (d) h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, M ? d / M : 0, M];
}
function hsv2rgb(h, s, v) {
  const f = n => { const k = (n + h / 60) % 6; return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255; };
  return [f(5), f(3), f(1)];
}

/* ---------- 濾鏡 ---------- */
/* 計算用的暫存陣列重複使用；fxFree() 釋放 */
let fxTmp = [];
const fxF32 = (k, n) => { let a = fxTmp[k]; if (!a || a.length < n) a = fxTmp[k] = new Float32Array(n); return a; };
const fxFree = () => { fxTmp = []; };
function toPre(d, f) { for (let i = 0; i < d.length; i += 4) { const A = d[i + 3]; if (!A) { f[i] = f[i + 1] = f[i + 2] = f[i + 3] = 0; continue; } const a = A / 255; f[i] = d[i] * a; f[i + 1] = d[i + 1] * a; f[i + 2] = d[i + 2] * a; f[i + 3] = A; } }
/* 加減的順序和次數不能改：浮點數的捨入不同，結果就可能差 1 階 */
function boxBlur(d, w, h, r) {
  const L = w * 4, n = L * h, f = fxF32(0, n), g = fxF32(1, n), k = 1 / (2 * r + 1), V = new Float64Array(L);
  toPre(d, f);
  for (let t = 0; t < 2; t++) {
    for (let y = 0; y < h; y++) { // 橫向：四個色版一起算
      const o = y * L, z = o + L - 4;
      let a = f[o] * r, b = f[o + 1] * r, c = f[o + 2] * r, e = f[o + 3] * r;
      for (let i = 0; i <= r; i++) { const p = Math.min(o + i * 4, z); a += f[p]; b += f[p + 1]; c += f[p + 2]; e += f[p + 3]; }
      for (let i = o, p = o + (r + 1) * 4, q = o - r * 4; i <= z; i += 4, p += 4, q += 4) {
        g[i] = a * k; g[i + 1] = b * k; g[i + 2] = c * k; g[i + 3] = e * k;
        const P = p < z ? p : z, Q = q > o ? q : o;
        a += f[P] - f[Q]; b += f[P + 1] - f[Q + 1]; c += f[P + 2] - f[Q + 2]; e += f[P + 3] - f[Q + 3];
      }
    }
    for (let i = 0; i < L; i++) V[i] = g[i] * r; // 直向：逐列處理，V 是每一欄目前的累加值
    for (let y = 0; y <= r; y++) for (let i = 0, p = Math.min(y, h - 1) * L; i < L; i++) V[i] += g[p + i];
    for (let y = 0; y < h; y++) for (let i = 0, o = y * L, p = Math.min(y + r + 1, h - 1) * L, q = Math.max(y - r, 0) * L; i < L; i++) { f[o + i] = V[i] * k; V[i] += g[p + i] - g[q + i]; }
  }
  for (let i = 0; i < n; i += 4) { const a = f[i + 3] / 255; d[i + 3] = f[i + 3]; if (a > .002) { d[i] = f[i] / a; d[i + 1] = f[i + 1] / a; d[i + 2] = f[i + 2] / a; } }
}
/* 銳利化：和半徑 1 的方框模糊比較。只看上下左右各一格，逐列處理；數值小，直接相加沒有誤差 */
function sharpen(d, w, h, s) {
  const L = w * 4, n = L * h, f = fxF32(0, n), g = fxF32(1, n), k = 1 / 3, o = new Uint8ClampedArray(3);
  toPre(d, f);
  for (let t = 0; t < 2; t++) {
    for (let y = 0; y < h; y++) {
      const a = y * L, z = a + L;
      if (w === 1) { for (let i = a; i < z; i++) g[i] = (f[i] + f[i] + f[i]) * k; continue; }
      for (let i = a; i < a + 4; i++) { g[i] = (f[i] + f[i] + f[i + 4]) * k; const e = i + L - 4; g[e] = (f[e - 4] + f[e] + f[e]) * k; }
      for (let i = a + 4; i < z - 4; i++) g[i] = (f[i - 4] + f[i] + f[i + 4]) * k;
    }
    for (let y = 0; y < h; y++) { const a = y * L, u = y ? a - L : a, v = y < h - 1 ? a + L : a; for (let i = 0; i < L; i++) f[a + i] = (g[u + i] + g[a + i] + g[v + i]) * k; }
  }
  for (let i = 0; i < n; i += 4) {
    if (!d[i + 3]) continue;
    const a = f[i + 3] / 255;
    if (a > .002) { o[0] = f[i] / a; o[1] = f[i + 1] / a; o[2] = f[i + 2] / a; } else { o[0] = d[i]; o[1] = d[i + 1]; o[2] = d[i + 2]; }
    d[i] += (d[i] - o[0]) * s / 50; d[i + 1] += (d[i + 1] - o[1]) * s / 50; d[i + 2] += (d[i + 2] - o[2]) * s / 50;
  }
}
/* 色調曲線：控制點 [x, y, x, y…]（0–255，x 遞增）→ 256 階對照表，用不會過衝的三次曲線連接 */
function cleanCurve(p) {
  const o = [];
  if (Array.isArray(p)) for (let i = 0; i + 1 < p.length && o.length < 32; i += 2) { const x = Math.round(num(p[i], 0, 255, 0)), y = Math.round(num(p[i + 1], 0, 255, 0)); if (!o.length || x > o[o.length - 2]) o.push(x, y); }
  return o.length < 4 ? [0, 0, 255, 255] : o;
}
function curveLut(p) {
  const q = cleanCurve(p), n = q.length / 2, X = i => q[i * 2], Y = i => q[i * 2 + 1], s = [], m = [], o = new Uint8ClampedArray(256);
  for (let i = 0; i < n - 1; i++) s.push((Y(i + 1) - Y(i)) / (X(i + 1) - X(i)));
  for (let i = 0; i < n; i++) m.push(i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : 2 * s[i - 1] * s[i] / (s[i - 1] + s[i]));
  for (let x = 0, k = 0; x < 256; x++) {
    if (x <= X(0)) { o[x] = Y(0); continue; }
    if (x >= X(n - 1)) { o[x] = Y(n - 1); continue; }
    while (x > X(k + 1)) k++;
    const w = X(k + 1) - X(k), t = (x - X(k)) / w, a = t * t, b = a * t;
    o[x] = (2 * b - 3 * a + 1) * Y(k) + (b - 2 * a + t) * w * m[k] + (3 * a - 2 * b) * Y(k + 1) + (b - a) * w * m[k + 1];
  }
  return o;
}
const FILTERS = {
  curve: { n: '色調曲線', p: [] },
  hsl: { n: '色相・彩度・明度', p: [['色相', -180, 180, 0], ['彩度', -100, 100, 0], ['明度', -100, 100, 0]] },
  bc: { n: '亮度・對比度', p: [['亮度', -100, 100, 0], ['對比度', -100, 100, 0]] },
  lv: { n: '色調補償', p: [['陰影輸入', 0, 254, 0], ['中間調 ×100', 10, 400, 100], ['亮部輸入', 1, 255, 255]] },
  cb: { n: '色彩平衡', p: [['青 — 紅', -100, 100, 0], ['洋紅 — 綠', -100, 100, 0], ['黃 — 藍', -100, 100, 0]] },
  blur: { n: '高斯模糊', p: [['模糊範圍', 1, 60, 6]] },
  sharp: { n: '銳利化', p: [['強度', 10, 300, 80]] },
  post: { n: '色調分離', p: [['階調數', 2, 20, 4]] },
  gm: { n: '漸層對應', p: [] },
  thr: { n: '二值化', p: [['臨界值', 1, 254, 128]] },
  l2a: { n: '將亮度轉換為不透明度', p: [] },
  inv: { n: '反轉色調', p: [] },
  gray: { n: '灰階', p: [] },
  noise: { n: '雜訊', p: [['強度', 1, 100, 20]] },
  lw: { n: '線寬修正', p: [['方向', 0, 1, 0], ['變化量', .5, 10, 1], ['保留細線', 0, 1, 1]] }, // 0 加粗、1 變細
  mb: { n: '動態模糊', p: [['角度', -180, 180, 0], ['距離', 2, 400, 40], ['方向', 0, 1, 0]] }, // 0 兩側、1 單側
  rb: { n: '放射狀模糊', p: [['方式', 0, 1, 0], ['強度', 1, 100, 30], ['中心 X', -3e4, 3e4, 0], ['中心 Y', -3e4, 3e4, 0]] }, // 0 放射、1 旋轉
  mo: { n: '馬賽克', p: [['方塊大小', 2, 200, 16]] }
};
/* 每個有內容的像素到最近空白處的距離 */
function depthMap(d, w, h, th) {
  const N = w * h, far = w + h, g = new Int32Array(N), o = new Float32Array(N), v = new Int32Array(w), f = new Float64Array(w), z = new Float64Array(w + 1);
  for (let i = 0; i < N; i++) g[i] = d[i * 4 + 3] < th ? 0 : i < w ? far : g[i - w] + 1;
  for (let i = N - w - 1; i >= 0; i--) if (g[i + w] + 1 < g[i]) g[i] = g[i + w] + 1;
  for (let y = 0; y < h; y++) {
    const r = y * w;
    let k = -1;
    for (let x = 0; x < w; x++) {
      const q = g[r + x] * g[r + x] + x * x;
      let t = -1e9;
      while (k >= 0) { t = (q - f[k]) / (2 * (x - v[k])); if (t > z[k]) break; k--; t = -1e9; }
      k++; v[k] = x; f[k] = q; z[k] = t;
    }
    for (let x = 0, j = 0; x < w; x++) { while (j < k && z[j + 1] < x) j++; const a = g[r + v[j]], b = x - v[j]; o[r + x] = Math.sqrt(a * a + b * b); }
  }
  return o;
}
/* 線寬修正：邊緣的像素往外（或往內）推 r 像素，邊緣保持平滑。keep：變細時，太細的線留下中心線而不是消失 */
function lineWidth(d, w, h, thin, r, keep) {
  const N = w * h, A = new Uint8Array(N), R = Math.ceil(r), K = [];
  for (let i = 0; i < N; i++) A[i] = thin ? 255 - d[i * 4 + 3] : d[i * 4 + 3];
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const q = Math.round(Math.min(1, r + 1 - Math.sqrt(x * x + y * y)) * 256); if ((x || y) && q > 0) K.push([x, y, q]); }
  K.sort((a, b) => b[2] - a[2] || a[1] - b[1] || a[0] - b[0]);
  const O = A.slice(), from = thin ? null : new Int32Array(N).fill(-1);
  const sets = Array.from({ length: 16 }, (_, m) => { // 某個方向的鄰居一樣濃或更濃時，那個方向由鄰居負責（1 右 2 左 4 下 8 上）
    const k = K.filter(([x, y]) => !(m & 1 && x > 0) && !(m & 2 && x < 0) && !(m & 4 && y > 0) && !(m & 8 && y < 0));
    return [0, 1, 2].map(c => Int32Array.from(k, v => v[c])).concat([Int32Array.from(k, v => v[1] * w + v[0])]);
  });
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const a = A[i];
    if (!a) continue;
    const m = (x < w - 1 && A[i + 1] >= a ? 1 : 0) | (x && A[i - 1] >= a ? 2 : 0) | (y < h - 1 && A[i + w] >= a ? 4 : 0) | (y && A[i - w] >= a ? 8 : 0);
    if (m === 15) continue;
    const [kx, ky, kq, ko] = sets[m], n = kq.length, safe = x >= R && y >= R && x < w - R && y < h - R;
    for (let k = 0; k < n; k++) {
      if (!safe) { const X = x + kx[k], Y = y + ky[k]; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; }
      const t = (a * kq[k] + 128) >> 8, j = i + ko[k];
      if (t > O[j]) { O[j] = t; if (from) from[j] = i; }
    }
  }
  if (!thin) {
    const s = new Uint32Array(d.buffer, d.byteOffset, N), c = s.slice();
    for (let i = 0; i < N; i++) if (from[i] >= 0) s[i] = ((c[from[i]] & 0xffffff) | O[i] << 24) >>> 0;
    return;
  }
  const D = keep ? depthMap(d, w, h, 64) : null, U = [[1, 0, 1], [0, 1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2]];
  const ridge = (i, x, y) => { // 是不是一條細線的中心
    const c = D[i], at = (a, b) => x + a < 0 || y + b < 0 || x + a >= w || y + b >= h ? c : D[i + b * w + a];
    if (!c || c > r + 1) return false;
    for (const [a, b] of U) if (at(3 * a, 3 * b) > c + 1.5 || at(-3 * a, -3 * b) > c + 1.5) return false; // 粗塊的尖角，不是細線
    for (const [a, b, l] of U) {
      const m = Math.min(c, l * .8);
      if (at(-a, -b) < c && at(a, b) <= c && c - at(-2 * a, -2 * b) >= m && c - at(2 * a, 2 * b) >= m) return true;
    }
    return false;
  };
  if (D) for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (O[i] !== A[i] && ridge(i, x, y)) { // 中心線留原本的濃度，兩旁帶一點淡邊，看起來才平滑
    const a = 255 - A[i], e = j => { const v = Math.max(255 - (a * 90 >> 8), A[j]); if (v < O[j]) O[j] = v; };
    O[i] = A[i];
    if (x) e(i - 1); if (x < w - 1) e(i + 1); if (y) e(i - w); if (y < h - 1) e(i + w);
  }
  for (let i = 0; i < N; i++) if (O[i] !== A[i]) d[i * 4 + 3] = 255 - O[i];
}
/* 動態模糊：沿著斜線累加，再用前後相減求平均，距離再長速度也一樣。位置誤差在 1/8 像素內 */
/* at：d 只是整張畫布 W×H 裡從 (x, y) 開始的一塊，內容都在 c 裡。座標仍用整張的，結果才會和整張計算一樣 */
function motionBlur(d, w, h, deg, len, one, at = { x: 0, y: 0, W: w, H: h, c: { x: 0, y: 0, w, h } }) {
  const a = deg * Math.PI / 180, dx = Math.abs(deg) === 90 ? 0 : Math.cos(a), dy = deg % 180 ? -Math.sin(a) : 0, X = Math.abs(dx) >= Math.abs(dy), n = X ? at.W : at.H, m = X ? at.H : at.W, su = X ? 4 : w * 4, sv = X ? w * 4 : 4, sl = X ? dy / dx : dx / dy, K = sl ? 4 : 1;
  const e = Math.max(0, len - 1) * Math.abs(X ? dx : dy), fw = (X ? dx : dy) > 0, lo = one ? fw ? e : 0 : e / 2, hi = one ? fw ? 0 : e : e / 2; // 單側：痕跡往角度的方向延伸
  const S = d.slice(), P = new Float64Array((n + 2) * 4), far = sl * (n - 1), c = at.c;
  const U0 = X ? at.x : at.y, U1 = U0 + (X ? w : h), V0 = X ? at.y : at.x, V1 = V0 + (X ? h : w), C0 = X ? c.x : c.y, C1 = C0 + (X ? c.w : c.h), B0 = X ? c.y : c.x, B1 = B0 + (X ? c.h : c.w); // U 沿線、V 橫跨；C、B 是內容的範圍
  for (let q = Math.floor((Math.min(0, -far) - .5) * K) - 1, Q = Math.ceil((Math.max(0, -far) + m) * K) + 1; q <= Q; q++) {
    const o = q / K, ya = o + sl * C0, yb = o + sl * (C1 - 1);
    if (Math.max(ya, yb) < B0 - 2 || Math.min(ya, yb) > B1 + 1) continue; // 這條線沒有經過內容
    let x0 = 0, x1 = n - 1;
    while (x0 < n && !(o + sl * x0 >= -.5 && o + sl * x0 < m - .5)) x0++;
    while (x1 >= x0 && !(o + sl * x1 >= -.5 && o + sl * x1 < m - .5)) x1--;
    if (x1 < x0) continue;
    const a0 = Math.max(x0, C0), a1 = Math.min(x1, C1 - 1);
    if (a1 < a0) continue;
    let r = 0, g = 0, b = 0, s = 0, i = a0 * 4;
    const p0 = Math.max(x0, Math.floor(U0 - lo) - 1), p1 = Math.min(x1, Math.ceil(U1 + hi) + 1) + 1;
    if (p0 < a0) P.fill(0, p0 * 4, i);
    P[i] = P[i + 1] = P[i + 2] = P[i + 3] = 0;
    for (let x = a0; x <= a1; x++) {
      const y = o + sl * x, j = Math.floor(y), f = y - j, k = (x - U0) * su;
      if (f < 1) { const v = j < 0 ? 0 : j; if (v >= V0 && v < V1) { const t = k + (v - V0) * sv, A = S[t + 3] * (1 - f); if (A) { r += S[t] * A; g += S[t + 1] * A; b += S[t + 2] * A; s += A; } } }
      if (f > 0) { const v = j + 1 >= m ? m - 1 : j + 1; if (v >= V0 && v < V1) { const t = k + (v - V0) * sv, A = S[t + 3] * f; if (A) { r += S[t] * A; g += S[t + 1] * A; b += S[t + 2] * A; s += A; } } }
      i += 4; P[i] = r; P[i + 1] = g; P[i + 2] = b; P[i + 3] = s;
    }
    if (!s) continue;
    for (let x = a1 + 2; x <= p1; x++) { i += 4; P[i] = r; P[i + 1] = g; P[i + 2] = b; P[i + 3] = s; }
    for (let x = Math.max(x0, U0), E = Math.min(x1, U1 - 1); x <= E; x++) {
      const y = Math.ceil((q - .5) / K + sl * x);
      if (y < V0 || y >= V1 || Math.floor((y - sl * x) * K + .5) !== q) continue;
      const u = Math.max(x0, x - lo), v = Math.min(x1 + 1, x + 1 + hi), ui = Math.min(x1, Math.floor(u)), vi = Math.min(x1, Math.floor(v)), uf = u - ui, vf = v - vi, c = ui * 4, e1 = vi * 4, t = (x - U0) * su + (y - V0) * sv;
      const A = P[e1 + 3] + (P[e1 + 7] - P[e1 + 3]) * vf - P[c + 3] - (P[c + 7] - P[c + 3]) * uf, al = A / (v - u);
      if (!(al >= .5)) { d[t] = d[t + 1] = d[t + 2] = d[t + 3] = 0; continue; }
      d[t] = (P[e1] + (P[e1 + 4] - P[e1]) * vf - P[c] - (P[c + 4] - P[c]) * uf) / A; d[t + 1] = (P[e1 + 1] + (P[e1 + 5] - P[e1 + 1]) * vf - P[c + 1] - (P[c + 5] - P[c + 1]) * uf) / A; d[t + 2] = (P[e1 + 2] + (P[e1 + 6] - P[e1 + 2]) * vf - P[c + 2] - (P[c + 6] - P[c + 2]) * uf) / A; d[t + 3] = al;
    }
  }
}
/* 放射狀模糊：分幾次疊加，每次的間隔放大 m 倍，少量取樣就有細密的結果 */
function radialBlur(d, w, h, rot, pow, cx, cy) {
  if (w * h > 3.2e6) { // 大畫布：模糊的部分用一半解析度計算，中心附近幾乎不模糊的地方沿用原圖
    const W = Math.ceil(w / 2), H = Math.ceil(h / 2), e = new Uint8ClampedArray(W * H * 4), span = rot ? pow / 100 * Math.PI / 3 : pow / 100 * .6, P = new Float64Array(4);
    for (let y = 0, t = 0; y < H; y++) for (let x = 0; x < W; x++, t += 4) {
      let r = 0, g = 0, b = 0, s = 0, n = 0;
      for (let j = y * 2; j < Math.min(h, y * 2 + 2); j++) for (let i = x * 2; i < Math.min(w, x * 2 + 2); i++) { const k = (j * w + i) * 4, A = d[k + 3]; r += d[k] * A; g += d[k + 1] * A; b += d[k + 2] * A; s += A; n++; }
      if (s) { e[t] = r / s; e[t + 1] = g / s; e[t + 2] = b / s; e[t + 3] = s / n; }
    }
    radialBlur(e, W, H, rot, pow, cx / 2, cy / 2);
    for (let y = 0, t = 0; y < h; y++) {
      const v = (y + .5) / 2 - .5, fv = Math.floor(v), vy = v - fv, y0 = Math.max(0, fv) * W, y1 = Math.min(H - 1, fv + 1) * W, Y = (y + .5 - cy) ** 2;
      for (let x = 0; x < w; x++, t += 4) {
        const f = Math.min(1, (Math.sqrt((x + .5 - cx) ** 2 + Y) * span - 1) / 4);
        if (!(f > 0)) continue;
        const u = (x + .5) / 2 - .5, fu = Math.floor(u), ux = u - fu, x0 = Math.max(0, fu), x1 = Math.min(W - 1, fu + 1), A = d[t + 3] * (1 - f);
        P[0] = d[t] * A; P[1] = d[t + 1] * A; P[2] = d[t + 2] * A; P[3] = A;
        for (let q = 0; q < 4; q++) { const k = ((q & 2 ? y1 : y0) + (q & 1 ? x1 : x0)) * 4, B = e[k + 3] * (q & 1 ? ux : 1 - ux) * (q & 2 ? vy : 1 - vy) * f; if (B) { P[0] += e[k] * B; P[1] += e[k + 1] * B; P[2] += e[k + 2] * B; P[3] += B; } }
        const s = P[3];
        if (s < .5) { d[t] = d[t + 1] = d[t + 2] = d[t + 3] = 0; } else { d[t] = P[0] / s; d[t + 1] = P[1] / s; d[t + 2] = P[2] / s; d[t + 3] = s; }
      }
    }
    return;
  }
  const R = Math.sqrt(Math.max(cx * cx, (w - cx) ** 2) + Math.max(cy * cy, (h - cy) ** 2)), k = pow / 100, span = rot ? k * Math.PI / 3 : k * .6, tot = Math.max(2, Math.min(1700, R * span)), ps = tot <= 9 ? 1 : tot <= 100 ? 2 : 3, m = Math.ceil(Math.pow(tot, 1 / ps) - 1e-9), last = Math.pow(m, ps) - 1, N = w * h;
  let F = fxF32(0, N * 4), G = fxF32(1, N * 4);
  const C = new Uint8Array(N);
  for (let i = 0; i < N * 4; i += 4) { const a = d[i + 3] / 255; F[i] = d[i] * a; F[i + 1] = d[i + 1] * a; F[i + 2] = d[i + 2] * a; F[i + 3] = d[i + 3]; }
  for (let p = 0, step = 1; p < ps; p++, step *= m) {
    G.fill(0, 0, N * 4); C.fill(0);
    for (let j = 0; j < m; j++) {
      const t = (rot ? j - (m - 1) / 2 : j) * step / last, sc = rot ? 1 : Math.pow(1 - span, t), A = rot ? Math.cos(span * t) : sc, B = rot ? Math.sin(span * t) : 0;
      const edge = (x, y) => { // 取樣點靠近畫布邊緣時
        const X = x + .5 - cx, Y = y + .5 - cy, u = A * X - B * Y + cx - .5, v = B * X + A * Y + cy - .5;
        if (!(u >= -.5 && v >= -.5 && u < w - .5 && v < h - .5)) return;
        const fu = Math.floor(u), fv = Math.floor(v), ux = u - fu, vy = v - fv, o = (y * w + x) * 4, a = (Math.max(0, fv) * w + Math.max(0, fu)) * 4, b = fu < 0 || fu + 1 >= w ? a : a + 4, e = fv < 0 || fv + 1 >= h ? 0 : w * 4;
        C[y * w + x]++;
        for (let k = 0; k < 4; k++) G[o + k] += F[a + k] * (1 - ux) * (1 - vy) + F[b + k] * ux * (1 - vy) + F[a + e + k] * (1 - ux) * vy + F[b + e + k] * ux * vy;
      };
      const w4 = w * 4, cut = (p, s, hi) => s > 1e-12 ? [(1e-6 - p) / s, (hi - p) / s] : s < -1e-12 ? [(hi - p) / s, (1e-6 - p) / s] : p >= 0 && p < hi ? [0, w] : [1, 0]; // 整列裡不必檢查邊界的範圍
      for (let y = 0; y < h; y++) {
        const Y = y + .5 - cy, u0 = A * (.5 - cx) - B * Y + cx - .5, v0 = B * (.5 - cx) + A * Y + cy - .5, [a0, a1] = cut(u0, A, w - 1.001), [b0, b1] = cut(v0, B, h - 1.001);
        const xs = Math.min(w, Math.max(0, Math.ceil(Math.max(a0, b0)))), xe = Math.max(xs, Math.min(w, Math.floor(Math.min(a1, b1))));
        for (let x = 0; x < xs; x++) edge(x, y);
        for (let x = xs, o = (y * w + xs) * 4, c = y * w + xs; x < xe; x++, o += 4, c++) {
          const u = u0 + A * x, v = v0 + B * x, fu = u | 0, fv = v | 0, a = (fv * w + fu) * 4, e = a + w4, s0 = F[a + 3], s1 = F[a + 7], s2 = F[e + 3], s3 = F[e + 7];
          C[c]++;
          if (s0 + s1 + s2 + s3 === 0) continue;
          const ux = u - fu, vy = v - fv, k3 = ux * vy, k1 = ux - k3, k2 = vy - k3, k0 = 1 - ux - k2;
          G[o] += F[a] * k0 + F[a + 4] * k1 + F[e] * k2 + F[e + 4] * k3;
          G[o + 1] += F[a + 1] * k0 + F[a + 5] * k1 + F[e + 1] * k2 + F[e + 5] * k3;
          G[o + 2] += F[a + 2] * k0 + F[a + 6] * k1 + F[e + 2] * k2 + F[e + 6] * k3;
          G[o + 3] += s0 * k0 + s1 * k1 + s2 * k2 + s3 * k3;
        }
        for (let x = xe; x < w; x++) edge(x, y);
      }
    }
    for (let c = 0, o = 0; c < N; c++, o += 4) { const q = C[c]; if (q) { G[o] /= q; G[o + 1] /= q; G[o + 2] /= q; G[o + 3] /= q; } else { G[o] = F[o]; G[o + 1] = F[o + 1]; G[o + 2] = F[o + 2]; G[o + 3] = F[o + 3]; } }
    [F, G] = [G, F];
  }
  for (let i = 0; i < N * 4; i += 4) { const a = F[i + 3]; if (a < .5) { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; continue; } const s = 255 / a; d[i] = F[i] * s; d[i + 1] = F[i + 1] * s; d[i + 2] = F[i + 2] * s; d[i + 3] = a; }
}
function mosaic(d, w, h, s) {
  for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
    const xe = Math.min(w, x + s), ye = Math.min(h, y + s);
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = y; j < ye; j++) for (let i = (j * w + x) * 4, e = (j * w + xe) * 4; i < e; i += 4) { const A = d[i + 3]; if (A) { r += d[i] * A; g += d[i + 1] * A; b += d[i + 2] * A; a += A; } }
    if (!a) continue;
    r = Math.round(r / a); g = Math.round(g / a); b = Math.round(b / a); a = Math.round(a / ((xe - x) * (ye - y)));
    for (let j = y; j < ye; j++) for (let i = (j * w + x) * 4, e = (j * w + xe) * 4; i < e; i += 4) { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a; }
  }
}
function runFilter(im, k, v, seed, at) {
  const d = im.data, w = im.width, h = im.height, N = d.length;
  if (k === 'blur') return boxBlur(d, w, h, Math.round(v[0]));
  if (k === 'mb') return motionBlur(d, w, h, v[0], v[1], v[2] >= .5, at);
  if (k === 'rb') return radialBlur(d, w, h, v[0] >= .5, v[1], v[2], v[3]);
  if (k === 'mo') return mosaic(d, w, h, Math.round(v[0]));
  if (k === 'lw') return lineWidth(d, w, h, v[0] >= .5, v[1], v[2] >= .5);
  if (k === 'sharp') return sharpen(d, w, h, v[0]);
  const T = pixLut(k, v);
  if (T) { const [R, G, B] = T; for (let i = 0; i < N; i += 4) if (d[i + 3]) { d[i] = R[d[i]]; d[i + 1] = G[d[i + 1]]; d[i + 2] = B[d[i + 2]]; } return; }
  const f = pixFilter(k, v, seed);
  if (k !== 'hsl') { for (let i = 0; i < N; i += 4) if (d[i + 3]) f(d, i); return; }
  const u = new Uint32Array(d.buffer, d.byteOffset, N >> 2), K = new Int32Array(65536).fill(-1), V = new Uint32Array(65536), s = new Uint8ClampedArray(4), su = new Uint32Array(s.buffer); // 算過的顏色記下來
  for (let i = 0; i < u.length; i++) {
    const p = u[i];
    if (!(p >>> 24)) continue;
    const o = p & 0xffffff, h = Math.imul(o, 0x9E3779B1) >>> 16;
    if (K[h] !== o) { su[0] = o; f(s, 0); V[h] = su[0] & 0xffffff; K[h] = o; }
    u[i] = (V[h] | p & 0xff000000) >>> 0;
  }
}
/* 每個色版各自查表就能完成的濾鏡：傳回三張 256 階的表 */
function pixLut(k, v) {
  if (k === 'curve') { const [A, R, G, B] = [0, 1, 2, 3].map(i => curveLut(Array.isArray(v) ? v[i] : null)); return [R, G, B].map(c => c.map(x => A[x])); } // v：[RGB, 紅, 綠, 藍]
  const lut = f => Uint8ClampedArray.from({ length: 256 }, (_, i) => f(i)), all = f => { const t = lut(f); return [t, t, t]; };
  if (k === 'bc') { const c = Math.tan((clamp(v[1], -99, 99) + 100) / 400 * Math.PI); return all(i => (i - 128) * c + 128 + v[0] * 1.28); }
  if (k === 'lv') return all(i => 255 * Math.pow(clamp((i - v[0]) / Math.max(1, v[2] - v[0]), 0, 1), 100 / v[1]));
  if (k === 'post') { const n = Math.round(v[0]); return all(i => Math.min(n - 1, Math.floor(i * n / 256)) * 255 / (n - 1)); }
  if (k === 'cb') return [0, 1, 2].map(c => lut(i => i + v[c] * .8));
  if (k === 'inv') return all(i => 255 - i);
  return null;
}
/* 只看單一像素的濾鏡：傳回 (資料, 位置) 的函式，直接改寫。色調補償圖層也用同一套 */
function pixFilter(k, v, seed) {
  const T = pixLut(k, v);
  if (T) { const [R, G, B] = T; return (d, i) => { d[i] = R[d[i]]; d[i + 1] = G[d[i + 1]]; d[i + 2] = B[d[i + 2]]; }; }
  const lum = (d, i) => .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2];
  if (k === 'gm') { // 漸層對應：[暗部, 中間, 亮部]
    const C = v.map(s => [1, 3, 5].map(j => parseInt(s.slice(j, j + 2), 16))), L = [0, 1, 2].map(j => Uint8ClampedArray.from({ length: 256 }, (_, i) => { const t = i / 255 * 2, n = t < 1 ? 0 : 1; return Math.round(C[n][j] + (C[n + 1][j] - C[n][j]) * (t - n)); }));
    return (d, i) => { const y = Math.round(lum(d, i)); d[i] = L[0][y]; d[i + 1] = L[1][y]; d[i + 2] = L[2][y]; };
  }
  if (k === 'gray') return (d, i) => { d[i] = d[i + 1] = d[i + 2] = lum(d, i); };
  if (k === 'thr') return (d, i) => { d[i] = d[i + 1] = d[i + 2] = lum(d, i) >= v[0] ? 255 : 0; };
  if (k === 'l2a') return (d, i) => { d[i + 3] = d[i + 3] * (255 - lum(d, i)) / 255; d[i] = d[i + 1] = d[i + 2] = 0; };
  if (k === 'noise') { const rnd = rng(seed); return (d, i) => { const n = (rnd() - .5) * v[0] * 2.5; d[i] = d[i] + n; d[i + 1] = d[i + 1] + n; d[i + 2] = d[i + 2] + n; }; }
  if (k === 'hsl') return (d, i) => { // rgb2hsv、hsv2rgb 攤開來寫，不建立陣列
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, M = Math.max(r, g, b), D = M - Math.min(r, g, b), l = v[2] / 100;
    let H = 0, S = M ? D / M : 0;
    if (D) H = M === r ? ((g - b) / D + 6) % 6 : M === g ? (b - r) / D + 2 : (r - g) / D + 4;
    H = (H * 60 + v[0] + 360) % 360;
    S = clamp(v[1] > 0 ? S + (1 - S) * S * v[1] / 50 : S * (1 + v[1] / 100), 0, 1);
    for (let j = 0; j < 3; j++) { const k = (5 - j * 2 + H / 60) % 6, q = (M - M * S * Math.max(0, Math.min(k, 4 - k, 1))) * 255; d[i + j] = l > 0 ? q + (255 - q) * l : q * (1 + l); }
  };
  return () => {};
}
/* 濾鏡參數檢查；曲線與漸層對應不是滑桿數值 */
const GM0 = ['#2b1d4a', '#d9607a', '#ffe9b8'];
const filterVals = (k, v) => k === 'curve' ? v : k === 'gm' ? GM0.map((c, i) => Array.isArray(v) && /^#[0-9a-f]{6}$/i.test(v[i]) ? v[i] : c) : FILTERS[k].p.map((q, i) => num((v || [])[i], q[1], q[2], q[3]));

/* ---------- 只算需要的範圍 ---------- */
/* 底圖 b = { d, x, y, w, h }：圖層裡有內容的一塊，外面都是透明的 */
const rcGrow = (r, n, W, H) => { const x = Math.max(0, r.x - n), y = Math.max(0, r.y - n); return { x, y, w: Math.min(W, r.x + r.w + n) - x, h: Math.min(H, r.y + r.h + n) - y }; };
const rcMeet = (a, b) => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y), w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y; return w > 0 && h > 0 ? { x, y, w, h } : null; };
function fxBox(b) { // 真正有內容的矩形
  if (b.c !== undefined) return b.c;
  const u = new Uint32Array(b.d.buffer, b.d.byteOffset, b.w * b.h), { w, h } = b;
  let x0 = w, x1 = -1, y0 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let i = 0;
    while (i < w && !(u[o + i] >>> 24)) i++;
    if (i === w) continue;
    if (y0 < 0) y0 = y;
    y1 = y;
    if (i < x0) x0 = i;
    for (i = w - 1; i > x1; i--) if (u[o + i] >>> 24) { x1 = i; break; }
  }
  return b.c = x1 < 0 ? null : { x: b.x + x0, y: b.y + y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
function fxCrop(b, r) { // 取出 r 這塊；超出底圖的部分是透明
  const o = new Uint8ClampedArray(r.w * r.h * 4), q = rcMeet(b, r);
  if (q) for (let y = q.y; y < q.y + q.h; y++) { const s = ((y - b.y) * b.w + q.x - b.x) * 4; o.set(b.d.subarray(s, s + q.w * 4), ((y - r.y) * r.w + q.x - r.x) * 4); }
  return { d: o, ...r };
}
/* 算出濾鏡的結果：傳回 { d, x, y, w, h }，這塊以外都不會改變；沒有內容時傳回 null。
   sel：只需要這個矩形內的結果。結果必須和整張一起算完全相同，做不到的就多算一些 */
function fxFull(b, W, H, k, v, seed, sel) {
  const c = fxBox(b), P = (b, r) => { const q = fxCrop(b, r); return { data: q.d, width: r.w, height: r.h }; };
  if (!c || (sel && !(sel = rcMeet(sel, { x: 0, y: 0, w: W, h: H })))) return null;
  let r = c, out = null; // r：計算範圍；out：會改變的範圍
  if (k === 'rb') r = { x: 0, y: 0, w: W, h: H };
  else if (k === 'mo') { // 對齊方塊
    const s = Math.round(v[0]), q = sel ? rcMeet(c, rcGrow(sel, s, W, H)) : c;
    if (!q) return null;
    const x = Math.floor(q.x / s) * s, y = Math.floor(q.y / s) * s;
    r = { x, y, w: Math.min(W, Math.ceil((q.x + q.w) / s) * s) - x, h: Math.min(H, Math.ceil((q.y + q.h) / s) * s) - y };
  } else if (k === 'blur') { // 累加從左邊和上面開始，捨入和起點有關：只能省略右邊和下面
    const n = Math.round(v[0]) * 2 + 2;
    r = rcGrow(c, n, W, H);
    if (sel) { const q = rcGrow(sel, n, W, H); r.w = Math.min(r.x + r.w, q.x + q.w) - r.x; r.h = Math.min(r.y + r.h, q.y + q.h) - r.y; }
  } else if (k === 'sharp') { r = sel ? rcMeet(c, sel) : c; if (!r) return null; out = r; r = rcGrow(r, 4, W, H); }
  else if (k === 'mb') r = rcGrow(c, Math.ceil(v[1]) + 2, W, H);
  else if (k === 'lw') {
    const n = Math.ceil(v[1]), thin = v[0] >= .5;
    r = rcGrow(c, n + 2, W, H);
    if (sel && !(thin && v[2] >= .5)) r = rcMeet(r, rcGrow(sel, n * 2 + 4, W, H)); // 保留細線會沿著線一格一格影響下去，只能全算
  } else if (sel) r = rcMeet(c, sel);
  if (!r || r.w <= 0 || r.h <= 0) return null;
  out = out || r;
  if (sel) out = rcMeet(out, sel);
  if (!out) return null;
  const im = P(b, r);
  if (k === 'noise') fxNoise(b, r, im, v, seed); else runFilter(im, k, v, seed, { x: r.x, y: r.y, W, H, c });
  const q = { d: im.data, ...r };
  return out.x === r.x && out.y === r.y && out.w === r.w && out.h === r.h ? q : fxCrop(q, out);
}
/* 雜訊：亂數是每個有內容的像素依序取一個。先數出前面有幾個，就能直接跳到那裡 */
function fxNoise(b, r, im, v, seed) {
  const u = new Uint32Array(b.d.buffer, b.d.byteOffset, b.w * b.h), d = im.data;
  if (!b.cnt) { b.cnt = new Uint32Array(b.h + 1); for (let y = 0, n = 0; y < b.h; y++) { for (let i = y * b.w, e = i + b.w; i < e; i++) if (u[i] >>> 24) n++; b.cnt[y + 1] = n; } }
  const R = { a: 0 }, rnd = rngOf(R);
  for (let y = 0; y < r.h; y++) {
    const Y = y + r.y - b.y;
    let n = b.cnt[Y];
    for (let i = Y * b.w, e = i + r.x - b.x; i < e; i++) if (u[i] >>> 24) n++;
    R.a = seed + Math.imul(n, 0x6D2B79F5) | 0;
    for (let i = y * r.w * 4, e = i + r.w * 4; i < e; i += 4) if (d[i + 3]) { const q = (rnd() - .5) * v[0] * 2.5; d[i] = d[i] + q; d[i + 1] = d[i + 1] + q; d[i + 2] = d[i + 2] + q; }
  }
}
/* 拖曳滑桿時的縮小版：整張畫布縮到約 50 萬像素以內，和位置、距離有關的參數跟著縮小 */
const FXMAX = 5e5;
function fxSmall(b, W, H) {
  if (b.s) return b.s;
  const k = Math.min(1, Math.sqrt(FXMAX / (W * H))), w = Math.max(1, Math.floor(W * k)), h = Math.max(1, Math.floor(H * k)), o = new Uint8ClampedArray(w * h * 4), d = b.d;
  for (let y = 0, t = 0; y < h; y++) {
    const y0 = Math.max(b.y, Math.floor(y * H / h)), y1 = Math.min(b.y + b.h, Math.max(Math.floor((y + 1) * H / h), Math.floor(y * H / h) + 1)), n0 = Math.floor((y + 1) * H / h) - Math.floor(y * H / h);
    for (let x = 0; x < w; x++, t += 4) {
      const X0 = Math.floor(x * W / w), X1 = Math.floor((x + 1) * W / w), x0 = Math.max(b.x, X0), x1 = Math.min(b.x + b.w, X1);
      let r = 0, g = 0, e = 0, a = 0;
      for (let j = y0; j < y1; j++) for (let i = ((j - b.y) * b.w + x0 - b.x) * 4, z = i + (x1 - x0) * 4; i < z; i += 4) { const A = d[i + 3]; if (A) { r += d[i] * A; g += d[i + 1] * A; e += d[i + 2] * A; a += A; } }
      if (a) { o[t] = r / a; o[t + 1] = g / a; o[t + 2] = e / a; o[t + 3] = a / ((X1 - X0) * n0); }
    }
  }
  return b.s = { d: o, w, h };
}
function fxPreview(b, W, H, k, v, seed) {
  const s = fxSmall(b, W, H), K = s.w / W, d = s.d.slice(), { w, h } = s;
  if (k === 'mo') { // 方塊縮小後不是整數，邊界取最近的像素
    const z = Math.max(1, Math.round(v[0]) * K), at = i => Math.round(i * z);
    for (let j = 0; at(j) < h; j++) for (let i = 0; at(i) < w; i++) {
      const x0 = at(i), x1 = Math.min(w, at(i + 1)), y0 = at(j), y1 = Math.min(h, at(j + 1)), q = fxCrop({ d: s.d, x: 0, y: 0, w, h }, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      mosaic(q.d, q.w, q.h, Math.max(q.w, q.h));
      for (let y = 0; y < q.h; y++) d.set(q.d.subarray(y * q.w * 4, (y + 1) * q.w * 4), ((y0 + y) * w + x0) * 4);
    }
  } else runFilter({ data: d, width: w, height: h }, k, k === 'blur' ? [v[0] * K] : k === 'mb' ? [v[0], Math.max(1, v[1] * K), v[2]] : k === 'rb' ? [v[0], v[1], v[2] * K, v[3] * K] : v, seed);
  return { d, x: 0, y: 0, w, h, k: K };
}
/* 選擇範圍的邊界暈開：a 是不透明度，做三次方框模糊，傳回 RGBA */
function fxSoft(d, w, h, R) {
  const n = w * h, k = 1 / (R * 2 + 1);
  let a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = d[i * 4 + 3];
  const V = new Float64Array(w);
  for (let t = 0; t < 3; t++) {
    for (let y = 0; y < h; y++) {
      const o = y * w, e = o + w - 1;
      let v = a[o] * (R + 1);
      for (let i = 1; i <= R; i++) v += a[o + Math.min(i, w - 1)];
      for (let i = 0; i < w; i++) { b[o + i] = v * k; v += (i + R + 1 < w ? a[o + i + R + 1] : a[e]) - (i >= R ? a[o + i - R] : a[o]); }
    }
    for (let x = 0; x < w; x++) V[x] = b[x] * (R + 1);
    for (let i = 1; i <= R; i++) for (let x = 0, p = Math.min(i, h - 1) * w; x < w; x++) V[x] += b[p + x];
    for (let y = 0; y < h; y++) for (let x = 0, o = y * w, p = Math.min(y + R + 1, h - 1) * w, q = Math.max(y - R, 0) * w; x < w; x++) { a[o + x] = V[x] * k; V[x] += b[p + x] - b[q + x]; }
  }
  for (let i = 0; i < n; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 0; d[i * 4 + 3] = a[i] + .5; }
}

/* ---------- 座標壓縮 ---------- */
function enc(a, st) {
  const l = new Array(st).fill(0);
  let s = '';
  for (let i = 0; i < a.length; i++) {
    const k = i % st, d = a[i] - l[k];
    l[k] = a[i];
    let v = d < 0 ? -d * 2 - 1 : d * 2;
    while (v > 127) { s += String.fromCharCode(v & 127 | 128); v = Math.floor(v / 128); }
    s += String.fromCharCode(v);
  }
  return btoa(s);
}

/* ---------- 遮罩與輪廓 ---------- */
function dilate(m, w, h, r) { // 遮罩往外長 r 像素（方形）。先左右、再上下，上下一次處理四個像素
  if (r <= 0) return m;
  const W = Math.ceil(w / 4), B = new Uint8Array(W * 4 * (h + r * 2)), A = new Uint32Array(B.buffer), out = new Uint8Array(w * h), E = w * h;
  let e = -1; // 下一個空格的位置；跨列時沿用，不重複掃描
  for (let i = m.indexOf(1); i >= 0 && i < E;) {
    const y = Math.floor(i / w), o = y * w, q = (y + r) * W * 4;
    if (e < i) { e = m.indexOf(0, i); if (e < 0) e = E; }
    const b = Math.min(e, o + w); // 一段連續的像素
    B.fill(1, q + Math.max(0, i - o - r), q + Math.min(w, b - o + r));
    i = b < E && m[b] ? b : m.indexOf(1, b);
  }
  if (r < 3) { // 最常用的 1、2 像素：三列或五列一次併完
    const o = w & 3 ? A : new Uint32Array(out.buffer), a = W, b = W * 2, c = W * 3, d = W * 4;
    if (r === 1) for (let k = 0, e = W * h; k < e; k++) o[k] = A[k] | A[k + a] | A[k + b];
    else for (let k = 0, e = W * h; k < e; k++) o[k] = A[k] | A[k + a] | A[k + b] | A[k + c] | A[k + d];
    if (o !== A) return out;
  } else for (let n = 1, L = r * 2 + 1; n < L;) { // 視窗長度倍增：a[y] |= a[y + t]
    const t = Math.min(n, L - n), d = t * W;
    for (let k = 0, e = A.length - d; k < e; k++) A[k] |= A[k + d];
    n += t;
  }
  for (let y = 0; y < h; y++) out.set(B.subarray(y * W * 4, y * W * 4 + w), y * w);
  return out;
}
/* 從 seeds 往上下左右流，碰到 m 裡等於 shut 的像素就停（m 只有 0 和 1）。傳回流到的地方 */
function spread(m, w, h, seeds, shut) {
  // 每次填滿兩道牆之間的一整段。先逐格走 32 格，還沒碰到才用內建搜尋：線條很密時，每段都呼叫反而慢
  const out = new Uint8Array(w * h), st = seeds.slice(), rows = [], row = y => rows[y] || (rows[y] = m.subarray(y * w, y * w + w));
  const next = (v, k, e, y) => { // 從 k 往右找第一個等於 v 的位置，最遠到 e
    for (const n = Math.min(e, k + 32); k < n; k++) if (m[k] === v) return k;
    if (k >= e) return e;
    const o = y * w, j = row(y).indexOf(v, k - o);
    return j < 0 ? e : Math.min(e, o + j);
  };
  while (st.length) {
    const i = st.pop();
    if (out[i] || m[i] === shut) continue;
    const y = Math.floor(i / w), o = y * w, b = next(shut, i, o + w, y);
    let a = i;
    for (const n = Math.max(o, i - 32); a > n && m[a - 1] !== shut;) a--;
    if (a > o && m[a - 1] !== shut) a = o + row(y).lastIndexOf(shut, a - o - 1) + 1;
    if (b - a < 32) for (let k = a; k < b; k++) out[k] = 1; else out.fill(1, a, b);
    for (let n = y - 1; n <= y + 1; n += 2) {
      if (n < 0 || n >= h) continue;
      const d = (n - y) * w, e = b + d;
      for (let k = a + d; k < e;) {
        if (m[k] === shut) { k = next(1 - shut, k, e, n); continue; }
        if (!out[k]) st.push(k);
        k = next(shut, k, e, n);
      }
    }
  }
  return out;
}
/* 填色與自動選取：從 (sx, sy) 流到顏色相近的地方 */
function flood(im, sx, sy, tol, gap, grow, contiguous = true) {
  const { width: w, height: h, data: d } = im, N = w * h, q = (sy * w + sx) * 4, R = d[q], G = d[q + 1], B = d[q + 2], A = d[q + 3], bar = new Uint8Array(N);
  const t = tol * 2.55, u = new Uint32Array(d.buffer, d.byteOffset, N), U = u[sy * w + sx];
  for (let i = 0, last = U, on = 0; i < N; i++) { // 顏色和前一個像素相同就沿用判斷
    const v = u[i];
    if (v !== last) { last = v; const j = i * 4; on = Math.abs(d[j] - R) > t || Math.abs(d[j + 1] - G) > t || Math.abs(d[j + 2] - B) > t || Math.abs(d[j + 3] - A) > t ? 1 : 0; }
    if (on) bar[i] = 1;
  }
  let out;
  if (!contiguous) out = flipped(bar);
  else {
    let wall = gap ? dilate(bar, w, h, gap) : bar;
    if (wall[sy * w + sx]) { wall = bar; gap = 0; }
    out = spread(wall, w, h, [sy * w + sx], 1);
    if (gap) {
      out = dilate(out, w, h, gap);
      const n = N >> 2, o = new Uint32Array(out.buffer, 0, n), q = new Uint32Array(bar.buffer, 0, n);
      for (let k = 0; k < n; k++) o[k] &= ~q[k];
      for (let i = n * 4; i < N; i++) if (bar[i]) out[i] = 0;
    }
  }
  return dilate(out, w, h, grow);
}
function rdp(p, eps) {
  const n = p.length / 2, keep = new Uint8Array(n), st = [[0, n - 1]];
  keep[0] = keep[n - 1] = 1;
  while (st.length) {
    const [a, b] = st.pop();
    if (b - a < 2) continue;
    const x = p[a * 2], y = p[a * 2 + 1], dx = p[b * 2] - x, dy = p[b * 2 + 1] - y, L = Math.hypot(dx, dy);
    let m = 0, k = -1;
    for (let i = a + 1; i < b; i++) {
      const u = p[i * 2] - x, v = p[i * 2 + 1] - y, q = L ? Math.abs(u * dy - v * dx) / L : Math.hypot(u, v);
      if (q > m) { m = q; k = i; }
    }
    if (m > eps) { keep[k] = 1; st.push([a, k], [k, b]); }
  }
  const o = [];
  for (let i = 0; i < n; i++) if (keep[i]) o.push(p[i * 2], p[i * 2 + 1]);
  return o;
}
function flipped(m) { // 遮罩裡外對調，四個一組
  const o = new Uint8Array(m.length), n = m.length >> 2, a = new Uint32Array(m.buffer, m.byteOffset, n), b = new Uint32Array(o.buffer, 0, n);
  for (let k = 0; k < n; k++) b[k] = a[k] ^ 0x1010101;
  for (let i = n * 4; i < m.length; i++) o[i] = m[i] ^ 1;
  return o;
}
function trace(m, w, h, ox = 0, oy = 0) { // 遮罩 → 輪廓多邊形。m 只是畫布上的一塊時，ox、oy 是它的左上角
  const seen = new Uint8Array(w * h), at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x], out = [];
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  // 方向 d 前方右側 / 左側像素相對於頂點的偏移
  const RX = [0, -1, -1, 0], RY = [0, 0, -1, -1], LX = [0, 0, -1, -1], LY = [-1, 0, 0, -1];
  const N = w * h, M = new Uint32Array(m.buffer, m.byteOffset, N >> 2), sh = (4 - w % 4) % 4 * 8, back = Math.ceil(w / 4); // 輪廓只會從「自己有、上面沒有」的像素開始：四個一組，都不是就跳過
  for (let i = 0; i < N; i++) {
    if (i >= w && !(i & 3)) {
      const E = N >> 2;
      let k = i >> 2;
      if (sh) while (k < E && !(M[k] & ~(M[k - back] >>> sh | M[k - back + 1] << 32 - sh))) k++;
      else while (k < E && !(M[k] & ~M[k - back])) k++;
      i = k << 2;
      if (i >= N) break;
    }
    if (!m[i] || seen[i] || (i >= w && m[i - w])) continue;
    const y = Math.floor(i / w), x = i - y * w, p = [];
    let vx = x, vy = y, d = 0;
    do {
      if (d === 0) seen[vy * w + vx] = 1;
      p.push(vx * 2 + DX[d], vy * 2 + DY[d]);
      vx += DX[d]; vy += DY[d];
      if (!at(vx + RX[d], vy + RY[d])) d = (d + 1) & 3;
      else if (at(vx + LX[d], vy + LY[d])) d = (d + 3) & 3;
    } while (vx !== x || vy !== y || d !== 0);
    p.push(p[0], p[1]);
    const s = rdp(p, .75);
    if (ox || oy) for (let k = 0; k < s.length; k += 2) { s[k] += ox * 2; s[k + 1] += oy * 2; }
    if (s.length >= 6) out.push(enc(s, 2));
  }
  return out;
}
/* 圍起來填色、漏塗補色：從範圍的邊緣往內流，流不到的地方就是封閉的區域 */
function closedIn(M, open, W, H, gap, grow) { // M 範圍、open 可以流動的像素；傳回封閉區域的遮罩。只計算範圍附近
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) { const r = y * W, a = M.indexOf(1, r); if (a < 0) break; if (a >= r + W) { y = Math.floor(a / W) - 1; continue; } const b = M.lastIndexOf(1, r + W - 1) - r; if (y < y0) y0 = y; y1 = y; x0 = Math.min(x0, a - r); x1 = Math.max(x1, b); }
  if (y1 < 0) return null;
  const p = gap * 2 + grow + 2;
  x0 = Math.max(0, x0 - p); y0 = Math.max(0, y0 - p); x1 = Math.min(W, x1 + 1 + p); y1 = Math.min(H, y1 + 1 + p);
  const w = x1 - x0, h = y1 - y0, cut = m => { const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) o.set(m.subarray((y + y0) * W + x0, (y + y0) * W + x1), y * w); return o; }, c = closedBox(cut(M), cut(open), w, h, gap, grow);
  if (!c) return null;
  const out = new Uint8Array(W * H);
  for (let y = 0; y < h; y++) out.set(c.subarray(y * w, y * w + w), (y + y0) * W + x0);
  return out;
}
function closedBox(M, open, W, H, gap, grow) {
  const N = W * H, n = N >> 2, tail = n * 4, seeds = [], words = m => new Uint32Array(m.buffer, m.byteOffset, n); // 遮罩四個像素一組算，最後不足四個的逐個算
  for (let y = 0, i = 0; y < H; y++) for (let x = 0, in1 = y > 0 && y < H - 1; x < W; x++, i++) {
    if (!M[i]) continue;
    if (in1 && x && x < W - 1 ? !(M[i - 1] & M[i + 1] & M[i - W] & M[i + W]) : (x && !M[i - 1]) || (x < W - 1 && !M[i + 1]) || (y && !M[i - W]) || (y < H - 1 && !M[i + W])) seeds.push(i);
  }
  if (!seeds.length) for (let i = 0; i < N; i++) if (i < W || i >= N - W || i % W === 0 || i % W === W - 1) seeds.push(i); // 圈住整張畫布：從畫布邊緣流入
  const not = (a, b) => { // a 有、b 沒有的地方
    const o = new Uint8Array(N), q = words(o), A = words(a), B = words(b);
    for (let k = 0; k < n; k++) q[k] = A[k] & ~B[k];
    for (let i = tail; i < N; i++) o[i] = a[i] & ~b[i];
    return o;
  };
  const a = spread(open, W, H, seeds, 0), out = not(open, a);
  if (gap) { // 有小縫隙的區域：把線加粗後再流一次，流不到的中心再長回去
    const deep = not(open, dilate(not(M, open), W, H, gap)), b = spread(deep, W, H, seeds, 0), near = dilate(not(deep, b), W, H, gap), far = dilate(b, W, H, gap), q = words(out), P = words(open), E = words(near), F = words(far);
    for (let k = 0; k < n; k++) q[k] |= P[k] & E[k] & ~F[k];
    for (let i = tail; i < N; i++) out[i] |= open[i] & near[i] & ~far[i];
  }
  return out.indexOf(1) < 0 ? null : dilate(out, W, H, grow);
}
function commonest(u, idx) { // 出現最多次的顏色
  const n = new Map();
  let c = 0, best = 0;
  for (const i of idx) { const k = (n.get(u[i]) || 0) + 1; n.set(u[i], k); if (k > best) { best = k; c = u[i]; } }
  return [c & 255, c >>> 8 & 255, c >>> 16 & 255, c >>> 24];
}
const likeAt = (D, c, t) => i => Math.abs(D[i] - c[0]) <= t && Math.abs(D[i + 1] - c[1]) <= t && Math.abs(D[i + 2] - c[2]) <= t && Math.abs(D[i + 3] - c[3]) <= t;

/* 拖曳填色：只填和起點同色的區域，經過線稿不會把線塗掉 */
class FillJob {
  constructor(m) { this.m = m; this.im = { width: m.W, height: m.H, data: m.d }; this.c0 = (Math.floor(m.y) * m.W + Math.floor(m.x)) * 4; this.t = m.O.tol * 2.55; this.done = null; }
  like(i) { const { m: { d }, c0, t } = this; for (let k = 0; k < 4; k++) if (Math.abs(d[i * 4 + k] - d[c0 + k]) > t) return false; return true; }
  open(x, y) { const { W, H } = this.m, done = this.done; for (let b = y - 2; b <= y + 2; b++) for (let a = x - 2; a <= x + 2; a++) if (a >= 0 && b >= 0 && a < W && b < H && (done[b * W + a] || !this.like(b * W + a))) return false; return true; } // 略過線條裡的碎點
  hit(x, y, sel) { // 傳回輪廓；沒有要填的傳回 null
    const { W, H, O } = this.m, done = this.done;
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= W || y >= H || (done && done[y * W + x]) || !this.like(y * W + x) || (done && ((sel && !sel[y * W + x]) || !this.open(x, y)))) return null;
    const m = flood(this.im, x, y, O.tol, O.gap, O.grow, O.cont), f = trace(m, W, H);
    if (done) { for (let i = 0; i < m.length; i++) if (m[i]) done[i] = 1; } else this.done = m.slice();
    this.done[y * W + x] = 1;
    return f.length ? f : null;
  }
}
/* 填色、自動選取、圍起來填色、漏塗補色的計算。d、a、A 是整張的 RGBA */
function areaServer() {
  let F = null, sel = null;
  const parts = new Map(); // 分段送來的圈選範圍
  return m => {
    const { W, H, O } = m, N = W * H;
    if (m.k === 'fill') { F = new FillJob(m); sel = null; const f = F.hit(m.x, m.y); return f ? [f] : []; }
    if (m.k === 'more') { if (m.sel) sel = m.sel; const o = []; for (let i = 0; F && i < m.p.length; i += 2) { const f = F.hit(m.p[i], m.p[i + 1], sel); if (f) o.push(f); } return o; }
    if (m.k === 'end') { F = sel = null; return null; }
    if (m.k === 'part') { // 圈選範圍的一段。不透明度 128 以上
      let M = parts.get(m.id);
      if (!M) { if (parts.size > 3) parts.delete(parts.keys().next().value); parts.set(m.id, M = new Uint8Array(N)); } // 中途取消的不要一直留著
      const { x, y, w, h } = m.r;
      for (let j = 0, i = 3; j < h; j++) for (let p = (y + j) * W + x, e = p + w; p < e; p++, i += 4) M[p] = m.a[i] >>> 7;
      return null;
    }
    if (m.k === 'wand') return trace(flood({ width: W, height: H, data: m.d }, m.x, m.y, O.tol, O.gap, O.grow, O.cont), W, H);
    const wide = (d, r) => { // 只讀了一塊：放回整張的位置
      if (r.w === W && r.h === H) return d;
      const o = new Uint8ClampedArray(N * 4);
      for (let j = 0; j < r.h; j++) o.set(d.subarray(j * r.w * 4, (j + 1) * r.w * 4), ((r.y + j) * W + r.x) * 4);
      return o;
    };
    const D = m.k === 'enc' ? wide(m.d, m.r) : m.d, u = new Uint32Array(D.buffer, D.byteOffset, N), M = parts.get(m.id), open = new Uint8Array(N), like = likeAt(D, commonest(u, m.idx), O.tol * 2.55);
    parts.delete(m.id);
    if (m.k === 'enc') for (let i = Math.max(0, M.indexOf(1)), last = -1, on = false; i < N; i++) { if (M[i]) { if (u[i] !== last) { last = u[i]; on = like(i * 4); } if (on) open[i] = 1; } }
    else { const A = wide(m.A, m.r); for (let i = 0; i < N; i++) if (M[i] && A[i * 4 + 3] < 128 && like(i * 4)) open[i] = 1; }
    const c = closedIn(M, open, W, H, O.gap, O.grow), s = c ? trace(c, W, H) : [];
    return s.length ? [s] : [];
  };
}

/* ---------- 背景執行 ---------- */
/* 收到一則訊息就算一次。post：把結果送回去。Worker 不能用時，主執行緒也用這個函式 */
function fxServer(post) {
  let b = null, got = 0, area = null;
  return function on(m) {
    if (m.t === 'base') { b = { d: new Uint8ClampedArray(m.w * m.h * 4), x: m.x, y: m.y, w: m.w, h: m.h }; got = 0; return; }
    if (m.t === 'rows') { b.d.set(m.d, m.o); got += m.d.length; return; }
    if (m.t === 'give') { const c = { ...b, d: b.d.slice() }; delete c.s; m.to.postMessage({ t: 'take', b: c }, [c.d.buffer]); return; } // 把底圖複製給另一個 Worker
    if (m.t === 'port') { m.port.onmessage = e => { b = e.data.b; m.port.close(); post({ n: m.n, ok: 1 }); }; return; }
    try {
      let q = null;
      if (m.t === 'area') { q = (area = area || areaServer())(m); post({ n: m.n, q }, []); return; }
      if (m.t === 'soft') { fxSoft(m.d, m.w, m.h, m.R); q = { d: m.d }; }
      else if (m.t === 'small') q = fxPreview(b, m.W, m.H, m.k, m.v, m.seed);
      else q = fxFull(b, m.W, m.H, m.k, m.v, m.seed, m.sel);
      post({ n: m.n, q }, q ? [q.d.buffer] : []);
    } catch (e) { post({ n: m.n, err: String(e && e.message || e) }); }
  };
}
if (typeof document === 'undefined' && typeof self !== 'undefined' && typeof importScripts === 'function') {
  const on = fxServer((m, t) => self.postMessage(m, t));
  self.onmessage = e => on(e.data);
  self.postMessage({ ready: 1 });
}
