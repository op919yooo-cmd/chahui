/* 工具、房間流程與輸入 */
'use strict';

/* ---------- 小工具 ---------- */
const $ = s => document.querySelector(s);
function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const k in props || {}) {
    if (k === 'style') Object.assign(e.style, props[k]);
    else if (k === 'svg') e.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + props[k] + '"/></svg>';
    else if (k in e) e[k] = props[k];
    else e.setAttribute(k, props[k]);
  }
  e.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
  return e;
}
const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b & 31]).join('');
const ls = {
  get(k, d) { try { const v = localStorage.getItem('chahui.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('chahui.' + k, JSON.stringify(v)); } catch { /* 無痕模式 */ } }
};
function toast(msg, ms = 3200) { const d = h('div', null, msg); $('#toasts').append(d); setTimeout(() => d.remove(), ms); }
const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
const lum = c => { const [r, g, b] = hex2rgb(c); return r * .3 + g * .59 + b * .11; };

/* ---------- 工具與輔助工具 ---------- */
const br = (n, b, a = 1, st = 15) => ({ n, b, a, st });
const TOOLS = [
  { id: 'zoom', n: '放大鏡', k: 'z', ic: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5 21 21M8 10.5h5M10.5 8v5', subs: [{ n: '放大' }, { n: '縮小' }] },
  { id: 'hand', n: '移動畫布', k: 'h', ic: 'M8 12V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v8c0 4-2.5 6.5-6 6.5S6.5 18 4 13.5c-.6-1.2 1-2.3 2-1.2L8 14.5', subs: [{ n: '手掌' }, { n: '旋轉畫布' }] },
  { id: 'move', n: '圖層移動', k: 'k', ic: 'M12 3v18M3 12h18M12 3 9.5 5.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5', subs: [{ n: '移動圖層' }] },
  { id: 'obj', n: '物件', k: 'o', ic: 'M5 3l12 6.500-5 1.500-1.500 5zM13.500 13.500 20 20M4 20c2-4 4-4 5-2', subs: [{ n: '選取線條' }, { n: '拉動線條', pu: 1 }] },
  { id: 'sel', n: '選取範圍', k: 'm', ic: 'M4 7V4h3M10.5 4h3M17 4h3v3M20 10.5v3M20 17v3h-3M13.5 20h-3M7 20H4v-3M4 13.5v-3', subs: [{ n: '長方形選取' }, { n: '橢圓選取' }, { n: '套索選取' }, { n: '選取筆', pen: 1 }, { n: '消去選取筆', pen: 2 }, { n: '折線選取', pl: 1 }] },
  { id: 'wand', n: '自動選取', k: 'w', ic: 'M4 20 14 10M16.5 3v4M14.5 5h4M19.5 9.5v3M18 11h3M9.5 4v2.5M8.3 5.2h2.5', subs: [{ n: '參照全部圖層', rf: 'all' }, { n: '只參照編輯圖層', rf: 'cur' }, { n: '參照圖層', rf: 'ref' }] },
  { id: 'eye', n: '吸管', k: 'i', ic: 'M4 20l1-4 8-8 3 3-8 8zM12 7l5 5M14.5 6.5l2-2a2 2 0 0 1 3 3l-2 2', subs: [{ n: '取得顯示顏色', rf: 'all' }, { n: '從圖層取得顏色', rf: 'cur' }] },
  { id: 'pen', n: '沾水筆', k: 'p', ic: 'M12 21l-5-9 5-9 5 9zM12 21v-8M12 11.5a1.3 1.3 0 1 0 0 .1', subs: [
    br('G筆', { k: 'pen', sz: 8, ps: 1 }, 1, 25), br('圓筆', { k: 'pen', sz: 4, ps: .75 }, 1, 25), br('美工沾水筆', { sz: 14, ps: .5, hd: 1, sp: .04, ro: .22, an: 40 }, 1, 20),
    br('簽字筆', { k: 'pen', sz: 6, ps: 0 }, 1, 25), br('粗糙沾水筆', { tip: 'chalk', sz: 9, ps: .9, sp: .06, fl: .9, ra: 1 }), br('毛筆', { k: 'pen', sz: 26, ps: 1, ti: 26, to: 60 }, 1, 35)] },
  { id: 'pencil', n: '鉛筆', k: 'n', ic: 'M4 20l1.2-4.5L16 4.7a1.5 1.5 0 0 1 2.2 0l1.1 1.1a1.5 1.5 0 0 1 0 2.2L8.5 18.8zM14 6.7l3.3 3.3', subs: [
    br('寫實鉛筆', { sz: 7, hd: .5, fl: .55, ps: .5, po: .8, tx: 'grain', ta: .9 }, .95), br('設計鉛筆', { tip: 'chalk', sz: 10, fl: .5, ps: .3, po: .8, ra: 1, tx: 'grain', ta: .5 }),
    br('色鉛筆', { sz: 12, hd: .4, fl: .35, sp: .12, ps: .3, po: .7, tx: 'canvas', ta: .8 }), br('蠟筆', { tip: 'chalk', sz: 30, fl: .5, ps: .2, po: .5, ra: 1, tx: 'grain', ta: 1 }), br('粉彩', { sz: 46, hd: .2, fl: .28, ps: .2, po: .6, tx: 'grain', ta: 1 }, .9)] },
  { id: 'brush', n: '毛筆', k: 'b', ic: 'M20 4c-5 2-9 6-10.5 9.5l2 2C15 13.5 18.5 9.5 20 4M9 14c-2.5 0-3.5 1.5-3.5 3.5 0 1-.7 1.7-1.7 2.2 3 1 7-.2 7-3.7', subs: [
    br('不透明水彩', { k: 'mix', sz: 34, hd: .75, fl: .75, sp: .07, ps: .5, po: .4, mx: .5, ln: .4 }), br('濃水彩', { k: 'mix', sz: 40, hd: .45, fl: .4, sp: .07, ps: .4, po: .6, mx: .6, ln: .5 }),
    br('透明水彩', { sz: 46, hd: .3, fl: .32, sp: .07, ps: .45, po: .5, we: .85 }, .55), br('水彩紙紋', { sz: 60, hd: .25, fl: .3, sp: .07, ps: .4, po: .5, we: .7, tx: 'grain', ta: .55 }, .6),
    br('油彩', { k: 'mix', tip: 'bristle', sz: 38, fl: .85, sp: .05, ps: .35, fa: 1, mx: .7, ln: .75 }), br('乾性水墨', { tip: 'bristle', sz: 34, fl: .7, sp: .04, ps: .8, po: .5, fa: 1, tx: 'grain', ta: .5 }), br('平塗筆', { sz: 30, hd: .9, sp: .06, ps: .25 })] },
  { id: 'air', n: '噴槍', k: 'a', ic: 'M9 9h7v11H9zM10.5 9V6h4v3M6 5.5h.1M3.5 4h.1M3.5 7h.1M6 8.5h.1M9 5.5h1.5', subs: [
    br('柔和', { sz: 130, hd: 0, fl: .1, sp: .06, ps: 0, po: .9 }, 1, 0), br('較強', { sz: 90, hd: .35, fl: .3, sp: .06, ps: .2, po: .8 }, 1, 0), br('飛沫', { sz: 110, hd: .9, fl: .8, sp: .12, ps: 0, sc: .5, ct: 8, pz: .04, jt: .7 }, 1, 0), br('網點噴槍', { sz: 160, hd: 0, fl: .06, sp: .05, ps: 0, po: 1, tx: 'tone', ta: 1 }, 1, 0)] },
  { id: 'deco', n: '裝飾', k: 'd', ic: 'M12 4l2.3 5 5.2.5-4 3.6 1.2 5.4L12 15.7l-4.7 2.8L8.5 13l-4-3.5 5.2-.5z', subs: [
    br('櫻花', { tip: 'sakura', sz: 90, sp: .28, ps: .2, sc: .6, pz: .3, jt: .6, ra: 1, cj: .12 }, 1, 0), br('星空', { tip: 'star', sz: 90, sp: .3, ps: .2, sc: .6, pz: .2, jt: .8, ra: 1, cj: .2 }, 1, 0), br('落葉', { tip: 'leaf', sz: 90, sp: .25, ps: .2, sc: .6, pz: .3, jt: .5, ra: 1, cj: .35 }, 1, 0),
    br('愛心', { tip: 'heart', sz: 26, sp: 1.2, ps: .4, jt: .2 }, 1, 0), br('泡泡', { tip: 'bubble', sz: 100, sp: .3, ps: .2, sc: .6, pz: .35, jt: .8 }, 1, 0), br('網點', { sz: 60, sp: .08, ps: .3, tx: 'tone', ta: 1 }), br('虛線', { sz: 8, sp: 2.2, ps: 0 }, 1, 25)] },
  { id: 'erase', n: '橡皮擦', k: 'e', ic: 'M8.5 20 4 15.5a1.5 1.5 0 0 1 0-2L13 4.5a1.5 1.5 0 0 1 2 0L19.500 9a1.5 1.5 0 0 1 0 2L10.5 20zM8.5 9l6.5 6.5M10 20h10', subs: [
    br('較硬', { k: 'pen', sz: 24, ps: .7, er: 1 }), br('較軟', { sz: 60, hd: .1, fl: .35, sp: .07, ps: .3, po: .6, er: 1 }), br('軟橡皮', { sz: 40, hd: .2, fl: .12, sp: .07, ps: .2, po: .8, er: 1, tx: 'grain', ta: .4 }), { ...br('向量', { k: 'pen', sz: 12, ps: 0, er: 1 }), vx: 1 }] },
  { id: 'blend', n: '色彩混合', k: 'j', ic: 'M12 3.5c3.500 4.500 5.500 7.500 5.500 10.500a5.500 5.500 0 0 1-11 0c0-3 2-6 5.500-10.500M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5', subs: [
    br('模糊', { k: 'blur', sz: 60, hd: .2, fl: .6, sp: .12, ps: .3, po: .5 }, 1, 0), br('指尖', { k: 'smudge', sz: 50, hd: .4, fl: .85, sp: .05, ps: .3, po: .3 }, 1, 0), br('質感色彩混合', { k: 'smudge', tip: 'bristle', sz: 56, fl: .9, sp: .05, ps: .3, po: .3 }, 1, 0), br('液化：推擠', { k: 'liq', sz: 160, fl: .8, sp: .05, ps: 0, po: .6 }, 1, 0), br('液化：膨脹', { k: 'liq', lq: 1, sz: 160, fl: .6, sp: .05, ps: 0, po: .6 }, 1, 0), br('液化：收縮', { k: 'liq', lq: 2, sz: 160, fl: .6, sp: .05, ps: 0, po: .6 }, 1, 0)] },
  { id: 'fill', n: '填充', k: 'g', ic: 'M10 4 3.5 10.5a1.5 1.5 0 0 0 0 2l5 5a1.5 1.5 0 0 0 2 0L17 11zM10 4 8 2M4 12h12M20 14c1.300 2 1.700 2.800 1.700 3.700a1.700 1.700 0 0 1-3.400 0c0-.9.4-1.700 1.700-3.700', subs: [{ n: '參照其他圖層', rf: 'all' }, { n: '只參照編輯圖層', rf: 'cur' }, { n: '參照圖層', rf: 'ref' }, { n: '套索塗滿', rf: 'lasso' }, { n: '圍起來填色', rf: 'enc' }, { n: '漏塗補色', rf: 'gap' }] },
  { id: 'grad', n: '漸層', k: 'u', ic: 'M4 5h16v14H4zM8 5v14M11 5v14M13.5 5v14M15.5 5v14M17 5v14M18.5 5v14', subs: [{ n: '描繪色到透明色', tr: 1 }, { n: '描繪色到背景色' }, { n: '圓形・到透明色', rad: 1, tr: 1 }, { n: '圓形・到背景色', rad: 1 }, { n: '漸層組', gs: 1 }, { n: '圓形・漸層組', gs: 1, rad: 1 }] },
  { id: 'fig', n: '圖形', k: 'f', ic: 'M4 4h10v10H4zM15.5 9.5a5.5 5.5 0 1 1-6 6', subs: [{ n: '直線' }, { n: '長方形' }, { n: '橢圓' }, { n: '集中線' }, { n: '流線' }, { n: '漫畫分格' }, { n: '分割分格' }, { n: '對話框' }, { n: '對話框尾巴' }, { n: '折線', pl: 1 }, { n: '連續曲線', pl: 2 }, { n: '多邊形', ng: 1 }] },
  { id: 'text', n: '文字', k: 't', ic: 'M5 7V4.5h14V7M12 4.5v15M9 19.5h6', subs: [{ n: '橫書', ve: 0 }, { n: '直書', ve: 1 }] },
  { id: 'ruler', n: '尺規', k: 'l', ic: 'M3 17 17 3l4 4L7 21zM7 13l2 2M10 10l3 3M13 7l2 2', subs: [{ n: '左右對稱', r: 'sym', c: 1 }, { n: '四向對稱', r: 'sym', c: 2 }, { n: '六瓣對稱', r: 'sym', c: 6 }, { n: '十二瓣曼陀羅', r: 'sym', c: 12 }, { n: '旋轉對稱 8', r: 'rot', c: 8 }, { n: '平行線尺', r: 'par' }, { n: '放射線尺', r: 'van' }, { n: '同心圓尺', r: 'cir' }, { n: '一點透視尺', r: 'per', c: 1 }, { n: '二點透視尺', r: 'per', c: 2 }, { n: '三點透視尺', r: 'per', c: 3 }, { n: '曲線尺規', r: 'crv' }, { n: '尺規筆', r: 'fre' }, { n: '長方形尺規', r: 'box' }, { n: '橢圓尺規', r: 'ell' }] }
];
const TOOL = Object.fromEntries(TOOLS.map(t => [t.id, t]));
const PRESET = JSON.stringify(TOOLS.map(t => t.subs));
/* 自訂筆刷接在內建之後；o 是重設時要回到的內容 */
const cleanSub = q => { const f = x => ({ b: normBrush(x && x.b), a: num(x && x.a, .01, 1, 1), st: num(x && x.st, 0, 100, 15), vp: num(x && x.vp, 0, 100, 0) }); return { n: String(q.n || '自訂筆刷').slice(0, 30), ...f(q), cus: 1, o: f(q.o || q) }; };
const original = (t, i) => { const s = t.subs[i]; return s.cus ? s.o : JSON.parse(PRESET)[TOOLS.indexOf(t)][i]; };
/* 筆刷代碼：CHB1. + base64url（[工具, 名稱, 與預設不同的設定, 不透明度, 手震修正]…） */
const CHB = /CHB1\.([\w-]{8,})/;
function packSubs(list) { // list：[[工具 id, 筆刷]…]
  const r = b => { const o = slimBrush(b); for (const k in o) if (typeof o[k] === 'number') o[k] = +o[k].toFixed(3); return o; };
  const u = new TextEncoder().encode(JSON.stringify(list.map(([id, s]) => [id, s.n, r(s.b), +s.a.toFixed(3), +s.st.toFixed(1), ...(s.vp ? [Math.round(s.vp)] : [])])));
  let t = '';
  for (const c of u) t += String.fromCharCode(c);
  return 'CHB1.' + btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unpackSubs(text) { // 別人給的內容：只取認得的欄位，數值一律限制範圍；看不懂就回傳空的
  text = String(text || '');
  const a = readSubs(text);
  return a.length ? a : readSubs(text.replace(/\s+/g, '')); // 代碼被換行切斷時，接起來再試一次
}
function readSubs(text) {
  const m = CHB.exec(text);
  if (!m || m[1].length > 2e5) return [];
  try {
    const a = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
    return !Array.isArray(a) ? [] : a.slice(0, 400).filter(q => Array.isArray(q) && typeof q[0] === 'string' && TOOLS.some(t => t.id === q[0]) && isBrush(q[0]) && q[2] && typeof q[2] === 'object').map(q => [q[0], cleanSub({ n: q[1], b: q[2], a: q[3], st: q[4], vp: q[5] })]);
  } catch { return []; }
}
const chatCut = s => s.slice(0, s.startsWith('CHB1.') ? 2e4 : 500); // 筆刷代碼可能比較長
const isBrush = id => !!TOOL[id].subs[0].b;

/* ---------- 狀態 ---------- */
const SESS = rid(8);
const MYCOL = ['#f2a65a', '#e87a90', '#8fc1e8', '#a3cf7c', '#c9a0e6', '#f0d264', '#7fd1c0', '#f29ac0'];
const GRADS = [ // 內建漸層組
  ['晴空', [[0, '#2f74c9'], [550, '#8cc4ee'], [1000, '#eef8fd']]], ['夕陽', [[0, '#35285e'], [350, '#a8456b'], [650, '#f08a4b'], [1000, '#ffe08a']]], ['黎明', [[0, '#3d5a98'], [450, '#c79ac0'], [750, '#f9c9a8'], [1000, '#fff3d6']]], ['夜空', [[0, '#05081c'], [600, '#17305f'], [1000, '#4a6ea5']]],
  ['海', [[0, '#bdf0ea'], [400, '#3fb5c4'], [1000, '#0a3d66']]], ['森林', [[0, '#eaf5b5'], [450, '#6fae55'], [1000, '#17402f']]], ['櫻花', [[0, '#fffafc'], [500, '#fbc8d8'], [1000, '#e58aa8']]], ['火焰', [[0, '#fff6b0'], [300, '#ffc233'], [650, '#ee5a1d'], [1000, '#5c0d0d']]],
  ['金色', [[0, '#7a4f12'], [250, '#f2cf63'], [450, '#fff8d2'], [650, '#d9a22e'], [1000, '#6b420d']]], ['銀色', [[0, '#5b636d'], [250, '#dfe5ea'], [450, '#ffffff'], [650, '#a3adb7'], [1000, '#4b535d']]], ['彩虹', [[0, '#e8484a'], [200, '#f59a33'], [400, '#f4de46'], [600, '#4fb55e'], [800, '#3f86d8'], [1000, '#8a55c0']]], ['光芒', [[0, '#ffffffff'], [300, '#fff4c0b0'], [1000, '#ffd97000']]]
];
const S = {
  tool: 'pen', sub: {}, col: ['#1d1d24', '#ffffff'], ci: 0, // ci: 0 主色 1 副色 2 透明
  lay: 'l1', sel: null, undo: [], redo: [], ruler: null, clock: 0, seq: 0,
  v: { x: 0, y: 0, z: 1, r: 0, f: 1 },
  opt: { tile: { z: 50, a: 0, g: 0, h: 0 }, vm: 0, pu: { r: 200, f: 1 }, gr: { c: GRADS[0][1].map(s => s.slice()), a: 1, rv: 0, rp: 0 }, grs: [], grid: { on: 0, sn: 0, s: 100, n: 4 }, tol: 8, gap: 2, grow: 1, cont: true, fm: 0, smode: 0, auto: false, spz: 60, spp: 0, bdw: 6, bdp: 0, lc: '#3d7ff0', ef: [6, '#ffffff'], tn: [8, 45], fz: 48, ff: 'sans', bo: false, gsz: 60, encr: false, vid: { s: 0, p: 0, r: 0 }, ta: 0, lh: 1.3, ol: 0, oc: '#ffffff', curve: 1, fig: { sz: 6, a: 1 }, ln: { n: 90, w: 14, j: 50 }, pn: { b: 6, g: 24 }, bl: { b: 4, s: 0, w: 40, c: 20, t: 0 } },
  me: { n: '', c: '' }, pens: false
};
let doc = null, code = '', room = { n: '', bg: '#ffffff', r: [0, ''] }, metaRev = {}, chat = new Map(), net = null, peers = new Map(), lives = new Map();
let ovDirty = true, navDirty = true, viewW = 1, viewH = 1, opened = 0, T = null;

function loadCfg() {
  const c = ls.get('cfg', null);
  S.me = ls.get('me', S.me);
  if (!S.me.c) S.me.c = MYCOL[Math.floor(Math.random() * MYCOL.length)];
  if (!c) return;
  Object.assign(S.opt, c.opt);
  const U = S.opt.pu || {}; S.opt.pu = { r: num(U.r, 10, 2000, 200), f: U.f ? 1 : 0 };
  const Q = S.opt.gr || {}; S.opt.gr = { c: gradStops(Q.c) || GRADS[0][1].map(s => s.slice()), a: num(Q.a, .01, 1, 1), rv: Q.rv ? 1 : 0, rp: [1, 2].includes(Q.rp) ? Q.rp : 0 }; S.opt.grs = (Array.isArray(S.opt.grs) ? S.opt.grs : []).map(gradStops).filter(Boolean).slice(0, 24);
  const I = S.opt.tile || {}; S.opt.tile = { z: num(I.z, 2, 400, 50), a: num(I.a, -180, 180, 0), g: Math.round(num(I.g, 0, 500, 0)), h: Math.round(num(I.h, 0, 2, 0)) };
  const G = S.opt.grid || {}; S.opt.grid = { on: G.on ? 1 : 0, sn: G.sn ? 1 : 0, s: num(G.s, 4, 2000, 100), n: Math.round(num(G.n, 1, 20, 4)) };
  if (Array.isArray(c.col) && c.col.length === 2 && c.col.every(isColor)) S.col = c.col;
  if (TOOL[c.tool]) S.tool = c.tool;
  for (const t of TOOLS) {
    const cus = c.cus && c.cus[t.id];
    if (isBrush(t.id) && Array.isArray(cus)) t.subs.push(...cus.slice(0, 40).map(cleanSub));
    if (c.sub && t.subs[c.sub[t.id]]) S.sub[t.id] = c.sub[t.id];
    const q = c.br && c.br[t.id];
    if (q && isBrush(t.id)) t.subs.forEach((s, i) => { if (!s.cus && q[i]) { s.b = { ...s.b, ...q[i].b }; s.a = q[i].a; s.st = q[i].st; s.vp = num(q[i].vp, 0, 100, 0); } });
  }
}
const saveCfg = debounce(() => ls.set('cfg', {
  tool: S.tool, sub: S.sub, col: S.col, opt: S.opt,
  br: Object.fromEntries(TOOLS.filter(t => isBrush(t.id)).map(t => [t.id, t.subs.filter(s => !s.cus).map(s => ({ b: s.b, a: s.a, st: s.st, vp: s.vp || 0 }))])),
  cus: Object.fromEntries(TOOLS.filter(t => t.subs.some(s => s.cus)).map(t => [t.id, t.subs.filter(s => s.cus)]))
}), 500);
const cur = () => TOOL[S.tool].subs[S.sub[S.tool] || 0];
const color = () => S.ci === 2 ? '' : S.col[S.ci];
const tick = () => S.clock = Math.max(Date.now(), S.clock + 1);
const seen = t => { if (isFinite(t) && t < Date.now() + 864e5) S.clock = Math.max(S.clock, t); };
const layerOf = id => { const l = doc.layers.get(id); return l && l.m && !l.m.del ? l : null; };

/* ---------- 操作送出、復原 ---------- */
function editPicked(patch) { // 多選時一起改；連續拖曳滑桿合併成一步
  const ms = multi();
  if (!ms.length) { editMeta(S.lay, patch); return; }
  const ids = [S.lay, ...ms].filter(id => patch.b !== 'pass' || layerOf(id).m.fo), key = Object.keys(patch).join() + ':' + ids.join(), st = [], last = S.undo[S.undo.length - 1];
  ids.forEach(id => editMeta(id, patch, st));
  if (last && last.key === key && Date.now() - last.at < 900) { st.forEach((s, i) => { last[i].b = s.b; }); last.at = Date.now(); return; }
  st.key = key; st.at = Date.now();
  pushUndo(st);
}
function pushUndo(steps) { steps.n = stepName(steps); S.undo.push(steps); if (S.undo.length > 300) S.undo.shift(); S.redo = []; syncCmd(); }
/* 步驟記錄：每一步的名稱 */
const OPN = { f: '填色', g: '漸層', clr: '清除', xf: '變形', pf: '自由變形', ms: '網格變形', t: '文字', im: '貼上', mg: '合併圖層', am: '套用蒙版' };
const METAN = { n: '變更名稱', a: '不透明度', b: '合成模式', v: '顯示／隱藏圖層', lk: '鎖定圖層', al: '鎖定透明像素', cl: '剪裁到下方圖層', o: '圖層順序', up: '圖層順序', lc: '圖層顏色', ef: '邊界效果', tn: '網點', aj: '色調補償', rf: '參照圖層' };
function stepName(e) {
  if (e.n) return e.n;
  const ops = e.filter(s => s.op).map(s => doc.known.get(s.op)).filter(Boolean), un = e.some(s => s.un), ms = e.filter(s => s.l), sel = e.find(s => 'sa' in s), t = TOOL[S.tool], k = S.sub[S.tool] || 0, s = t.subs[k];
  const made = ms.find(q => q.a.del && !q.b.del), gone = ms.find(q => !q.a.del && q.b.del), mg = ops.find(o => o.k === 'mg' || o.k === 'am'), o = mg || ops[0];
  if (un) return o && o.k === 't' ? '修改文字' : S.tool === 'obj' ? (o ? '修改線條' : '刪除線條') : s.vx ? '向量橡皮擦' : '修改';
  if (o && !(made && o.l === made.l && made.b.mo)) {
    if (o.k === 'fl') return (FILTERS[o.n] || { n: '濾鏡' }).n;
    if (S.tool === 'fig' && ['b', 'f'].includes(o.k)) return s.n;
    if (o.k === 'b') return o.b.er ? '橡皮擦' : s.b ? s.n : t.n;
    if (o.k === 'f' && o.c === '') return '清除';
    if (o.k === 'xf' && S.tool === 'move') return '移動圖層';
    return OPN[o.k] || '編輯圖層';
  }
  const kind = m => m.mo ? '圖層蒙版' : m.fo ? '資料夾' : m.aj ? '色調補償圖層' : '圖層';
  if (made) return '新增' + kind(made.b);
  if (gone) return '刪除' + kind(gone.a);
  if (ms.length) { const q = ms[0], d = Object.keys({ ...q.a, ...q.b }).find(k => JSON.stringify(q.a[k]) !== JSON.stringify(q.b[k])); return METAN[d] || '圖層設定'; }
  if (sel) return !sel.sb ? '取消選擇' : !sel.sa ? '建立選擇範圍' : '修改選擇範圍';
  return '編輯';
}
function histGo(n) { // 回到（或重做到）第 n 步之後的樣子
  if (act || T || PL || doc.loading) { toast('請先完成目前的操作。'); return; }
  if (obTrial) obDone();
  doc.batch(() => { while (S.undo.length > n) hist(S.undo, S.redo, 1); while (S.undo.length < n && S.redo.length) hist(S.redo, S.undo, 0); });
  obSync();
}
const opId = () => SESS + '.' + (++S.seq);
const editMask = () => { const l = layerOf(S.lay); if (!l || !(S.mk || l.m.aj)) return null; doc.tree(); return l.mask; }; // 正在編輯的蒙版
function mkOp(k, o) {
  const l = layerOf(S.lay), M = editMask(), op = { i: opId(), t: tick(), l: M ? M.id : S.lay, k, ...o };
  if (S.sel) { op.s = S.sel.slice(); if (S.sel.f) op.sf = S.sel.f; }
  if (M) { // 蒙版：畫上顏色＝顯示，橡皮擦或透明色＝隱藏
    const hide = '#000000';
    if (k === 'b') { const w = op.b.k === 'blur' || op.b.k === 'smudge' || op.b.k === 'liq'; if (op.b.er) { op.b = { ...op.b }; delete op.b.er; op.c = hide; } else if (!w) op.c = op.c === '' ? hide : ''; }
    else if (k === 'clr') Object.assign(op, { k: 'f', c: hide, f: [pageRect()] });
    else if (k === 'g') { op.c = ''; delete op.c1; delete op.cs; delete op.rp; }
    else if (k === 'f' || k === 't') op.c = op.c === '' ? hide : '';
    return op;
  }
  if (l && l.m.al && !['xf', 'pf', 'ms', 'fl', 'clr'].includes(k)) op.al = 1;
  return op;
}
function commit(op, steps) {
  doc.insert(op);
  save(() => Store.putOps(code, [op]));
  if (net) net.send({ t: 'o', o: bareOp(op) });
  if (steps) steps.push({ op: op.i }); else pushUndo([{ op: op.i }]);
  changed();
}
function commitCopy(src, id, ops) { // 整個圖層的操作一次寫入；不適用時傳回 false。復原時由呼叫的地方收掉整個圖層，不必一筆筆復原
  if (!doc.cloneInto(src, id, ops)) return false;
  save(() => Store.putOps(code, ops));
  if (net) for (const op of ops) net.send({ t: 'o', o: bareOp(op) });
  changed();
  return true;
}
let storeWarned = false;
function save(f) { f().catch(e => { console.warn(e); if (!storeWarned) { storeWarned = true; toast('本機儲存空間不足或無法寫入，請先匯出作品。', 8000); } }); }
function setU(id, u) {
  const op = doc.known.get(id);
  if (!op) return;
  const v = (op.v || 0) + 1;
  doc.setUndo(id, u, v);
  save(() => Store.putOps(code, [op]));
  if (net) net.send({ t: 'u', i: id, u, v });
}
function putMeta(id, m) {
  const r = [tick(), SESS], c = cleanMeta(m);
  applyMeta(id, c, r);
  save(() => Store.putMeta(code, 'layer/' + id, { m: c, r }));
  if (net) net.send({ t: 'l', id, m: c, r });
}
function applyMeta(id, m, r) {
  const l = doc.layer(id), a = l.m, hit = doc.loading || clipsOn(l);
  l.m = m; metaRev[id] = r; seen(r[0]);
  if (l.pend && !m.del && !doc.loading) doc.build(l);
  const q = hit ? null : metaArea(l, a, m);
  if (!q) doc.touch(); else if (!q.empty) doc.touch(q);
  layersUI(); navDirty = true;
}
/* 上面緊接著剪裁圖層：這個圖層出現或消失時，它們會改成剪裁到別的圖層 */
function clipsOn(l) {
  if (!l.m || l.m.del || l.m.mo) return false;
  doc.tree();
  const o = kidsOf(l.up ? l.up.id : ''), k = o[o.indexOf(l) + 1];
  return !!(k && k.m.cl);
}
/* 圖層設定從 a 改成 m，畫面上哪裡會變。null＝不確定，整張重畫；新增空圖層、改名、鎖定時什麼都不用重畫 */
function metaArea(l, a, m) {
  const off = k => !k || k.del, none = new Rect(), look = k => JSON.stringify({ ...k, n: 0, lk: 0, rf: 0 });
  if (off(a) && off(m)) return none;
  if (!off(a) && !off(m)) {
    if (look(a) === look(m)) return none;
    for (const k of ['o', 'pa', 'cl', 'mo', 'fo']) if ((a[k] || 0) !== (m[k] || 0)) return null; // 順序或所在的資料夾變了
  }
  for (const k of [a, m]) if (k && (k.fo || k.aj || k.ef || k.tn)) return null; // 影響的範圍不只自己的內容
  if (l.pend || l.wait || doc.over || doc.active.size || clipsOn(l)) return null;
  const mo = (m || a).mo, own = mo && layerOf(mo);
  if (own && own.m.fo) return null; // 「通過」的資料夾有沒有蒙版、有沒有剪裁在上面的圖層，合成方式不同
  if (m.cl || (a && a.cl)) for (const k of doc.layers.values()) if (k.m && k.m.fo) return null;
  if (mo) for (const k of doc.layers.values()) if (k !== l && k.m && !k.m.del && k.m.mo === mo) return null; // 同一個圖層有兩張蒙版：用哪一張可能會變
  return l.box;
}
function editMeta(id, patch, steps) {
  const a = doc.layer(id).m, b = { ...a, ...patch }, key = Object.keys(patch).join();
  if (key === 'a') fadeAt = performance.now();
  putMeta(id, b);
  if (steps) { steps.push({ l: id, a, b }); return; }
  const last = S.undo[S.undo.length - 1]; // 連續拖曳滑桿合併成一步
  if (last && last.key === key && last[0].l === id && Date.now() - last.at < 900) { last[0].b = b; last.at = Date.now(); return; }
  const e = [{ l: id, a, b }]; e.key = key; e.at = Date.now();
  pushUndo(e);
}
function hist(from, to, u) {
  if (act) return;
  if (u && areaJob && areaJob.newest()) { areaJob.cancel(); return; } // 最後一步是還在算的填色：取消它
  if (T) { if (!u) return; const s = T.hs && T.hs.pop(); if (s) { Object.assign(T, s); xfBar(); doc.touch(); xfTouch(); } else endTransform(false); return; } // 變形途中：一步一步復原
  if (obTrial) obDone(); // 線條的調整還沒寫入：先寫入，再一起復原
  const e = from.pop();
  if (!e) return;
  doc.batch(() => { for (const s of u ? [...e].reverse() : e) {
    if (s.op) setU(s.op, u);
    else if (s.un) setU(s.un, u ? 0 : 1);
    else if (s.l) putMeta(s.l, u ? s.a : s.b);
    else if ('sa' in s) { S.sel = u ? s.sa : s.sb; ovDirty = true; }
  } });
  obSync();
  to.push(e); syncCmd(); changed();
}
const undo = () => PL ? plBack() : hist(S.undo, S.redo, 1), redo = () => hist(S.redo, S.undo, 0);
const softly = a => { if (a && S.sel && S.sel.f) a.f = S.sel.f; return a; }; // 修改選擇範圍時，維持原本的邊界暈開
function setSel(polys) { const sb = polys && polys.length ? polys : null, sa = S.sel; S.sel = sb; pushUndo([{ sa, sb }]); ovDirty = true; }

const changed = debounce(() => { // 房間清單縮圖
  if (!doc) return;
  if (act && act.ink) { changed(); return; } // 正在畫：收筆後再做，才不會卡在筆劃中間
  const k = 160 / Math.max(doc.w, doc.h), c = mk(Math.max(1, Math.round(doc.w * k)), Math.max(1, Math.round(doc.h * k)));
  c.ctx.imageSmoothingQuality = 'high'; c.ctx.drawImage(doc.comp, 0, 0, c.width, c.height);
  save(() => Store.putRoom({ id: code, n: room.n, t: Date.now(), th: c.toDataURL('image/jpeg', .75) }));
  thumbs();
}, 1200);

/* ---------- 房間 ---------- */
const CODE = /^([a-z0-9]{6,20})-(\d{2,4})x(\d{2,4})$/;
const MAXPX = 12e6; // 一張畫布最多的像素數（A4 350 dpi 約 1185 萬）
const okCode = s => { const m = CODE.exec(s || ''); return !!m && +m[2] >= 64 && +m[3] >= 64 && m[2] * m[3] <= MAXPX; };
const newCode = (w, hh) => `${rid(10)}-${w}x${hh}`;
const link = () => location.origin + location.pathname + '#' + code;

async function openRoom(id, init) {
  if (!okCode(id)) return;
  const my = ++opened;
  clearTimeout(netTimer); netTimer = netTry = 0;
  if (net) { const n = net; net = null; await n.leave(); }
  if (my !== opened) return;
  T = null; act = null; plOff(); $('#tbar').hidden = true;
  code = id;
  ls.set('last', id);
  if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id);
  const [, , w, hh] = CODE.exec(id);
  if (doc) doc.close();
  doc = new Doc(+w, +hh, '#ffffff'); doc.bg2 = true;
  Object.assign(S, { mk: false, ms: null, sel: null, undo: [], redo: [], ruler: loadRuler(id), lay: 'l1' });
  metaRev = { l1: [0, ''] }; chat = new Map(); peers.clear(); lives.clear();
  room = { n: '未命名茶繪', bg: '#ffffff', r: [0, ''] };
  doc.layer('l1').m = cleanMeta({ n: '圖層 1', o: 1 });
  $('#stage').replaceChildren(doc.open());
  Object.assign($('#stage').style, { width: w + 'px', height: hh + 'px' });
  fit();
  loading('讀取畫布…', 0);
  const [ops, meta] = await Promise.all([Store.ops(id), Store.meta(id)]).catch(e => { console.warn(e); return [[], {}]; });
  if (my !== opened) return;
  for (const k in meta) {
    if (k === 'room') room = meta[k];
    else if (k.startsWith('layer/')) { const q = k.slice(6); doc.layer(q).m = cleanMeta(meta[k].m); metaRev[q] = meta[k].r; seen(meta[k].r[0]); }
    else if (k.startsWith('chat/')) chat.set(k.slice(5), meta[k]);
  }
  doc.bg = room.bg;
  if (init) setRoom(init);
  await ingest(ops.map(cleanOp).filter(Boolean));
  if (my !== opened) return;
  loading();
  pickTop(); chatUI(); layersUI(); roomUI(); syncCmd(); facesUI(); changed();
  startNet(my);
}
function pickTop() { if (!layerOf(S.lay)) { const o = doc.order().filter(l => !l.m.fo); S.lay = o.length ? o[o.length - 1].id : 'l1'; } }
async function ingest(ops) {
  const d = doc;
  for (const o of ops) seen(o.t);
  await Promise.all(ops.filter(o => o.k === 'im').map(loadImg));
  if (d !== doc) return;
  if (ops.length > 25) {
    if (act && act.cancel) act.cancel();
    act = null;
    await d.load(ops, (a, b) => { if (d === doc) loading('重播筆劃…', a / b); });
    if (d === doc) loading();
  } else ops.forEach(o => d.insert(o));
  layersUI(); navDirty = true;
}
async function loadImg(op) {
  if (op._im) return;
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(op.d || '');
  if (!m) return;
  try { op._im = await createImageBitmap(new Blob([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], { type: 'image/' + m[1] })); } catch (e) { console.warn('圖片無法讀取', e); }
}
function setRoom(p) {
  room = { ...room, ...p, r: [tick(), SESS] };
  doc.bg = room.bg; doc.touch();
  save(() => Store.putMeta(code, 'room', room));
  if (net) net.send({ t: 'r', m: room });
  roomUI(); changed();
}
const okRev = r => Array.isArray(r) && isFinite(r[0]) && typeof r[1] === 'string';
const newer = (a, b) => !b || a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);
function takeRoom(m) {
  if (!m || !okRev(m.r) || !newer(m.r, room.r)) return;
  room = { n: String(m.n || '').slice(0, 60), bg: isColor(m.bg) ? m.bg : '', r: m.r };
  seen(m.r[0]); doc.bg = room.bg; doc.touch();
  save(() => Store.putMeta(code, 'room', room)); roomUI();
}
function takeLayer(id, m, r) {
  if (!/^[\w-]{1,40}$/.test(id) || !okRev(r) || !newer(r, metaRev[id])) return;
  if (!doc.layers.has(id) && doc.layers.size > 200) return;
  const c = cleanMeta(m);
  applyMeta(id, c, r); pickTop();
  save(() => Store.putMeta(code, 'layer/' + id, { m: c, r }));
}
function takeChat(m, live) {
  if (!m || typeof m.i !== 'string' || m.i.length > 60 || chat.has(m.i) || !isFinite(m.t)) return;
  const q = { i: m.i, t: m.t, n: String(m.n || '訪客').slice(0, 24), c: isColor(m.c) ? m.c : '#cccccc', m: chatCut(String(m.m || '')) };
  chat.set(q.i, q);
  save(() => Store.putMeta(code, 'chat/' + q.i, q));
  if (live) { chatUI(); if ($('#cpan').classList.contains('shut') || !$('#cpan').offsetParent) toast(q.n + '：' + chatText(q.m)); }
}

/* ---------- 連線 ---------- */
let queue = [], busy = false;
let netTry = 0, netTimer = 0;
function retryNet(my) { // 連線模組載入失敗（網路不穩）時自動重試，間隔逐漸拉長到 30 秒
  clearTimeout(netTimer);
  netTimer = setTimeout(() => { netTimer = 0; if (my === opened) startNet(my); }, Math.min(30, 2 ** netTry++ * 2) * 1000);
}
const wakeNet = () => { if (netTimer && doc) { clearTimeout(netTimer); netTimer = 0; startNet(opened); } };
addEventListener('online', wakeNet);
document.addEventListener('visibilitychange', () => { if (document.hidden) return; wakeNet(); if (doc) doc.copy(); }); // 在背景時顯示卡可能回收畫面，回來時重新放上去
function startNet(my) {
  clearTimeout(netTimer); netTimer = 0;
  queue = []; busy = false;
  conn('', '連線中…');
  const n = net = new P2P(code, {
    msg: (d, p) => { if (net === n) onMsg(d, p).catch(e => console.warn(e)); },
    pres: (d, p) => { if (net === n && d) { peers.set(p, { ...peers.get(p), ...cleanPres(d) }); ovDirty = true; facesUI(); } },
    join: p => { if (net !== n) return; peers.set(p, { n: '訪客', c: '#bbbbbb' }); sendPres(p); queue.push(p); pump(n); facesUI(); },
    leave: p => {
      if (net !== n) return;
      const q = peers.get(p);
      if (q && q.hi) sys(q.n + ' 離開了');
      peers.delete(p); queue = queue.filter(x => x !== p);
      for (const [i, l] of lives) if (l.p === p) dropLive(i);
      facesUI(); ovDirty = true;
    },
    sync: have => share(have),
    status: s => {
      if (net !== n) return;
      if (s === 'ready') { conn('ok', '等待朋友加入'); if (netTry) toast('已重新連線。'); netTry = 0; }
      else if (s === 'nat') { conn('bad', '有人連不上'); toast('有一位參加者的網路擋住了點對點連線。請對方換個網路（例如改用 Wi-Fi 或手機熱點）再試。', 9000); }
      facesUI();
    }
  });
  n.start().catch(e => { console.error(e); if (net === n && my === opened) { conn('bad', '離線，重試中'); if (!netTry) toast('目前無法連線，會自動重試。作品仍會存在這台裝置。', 6000); n.leave(); retryNet(my); } });
}
const cleanPres = d => ({ n: String(d.n || '訪客').slice(0, 24), c: isColor(d.c) ? d.c : '#bbbbbb', x: num(d.x, -1e5, 1e5, null), y: num(d.y, -1e5, 1e5, null), l: typeof d.l === 'string' ? d.l : '', k: num(d.k, 0, 1e7, 0), at: Date.now() });
const haveList = () => ({ i: [...doc.known.values()].map(o => o.v ? o.i + ':' + o.v : o.i).join(','), l: metaRev, c: [...chat.keys()], r: room.r });
async function pump(n) { // 一次向一位參加者補齊資料
  if (busy || net !== n) return;
  const p = queue.shift();
  if (!p) return;
  busy = true;
  try {
    const d = await n.ask(p, haveList());
    if (net === n && d) {
      takeRoom(d.room);
      for (const [id, m, r] of d.layers || []) takeLayer(id, m, r);
      for (const m of d.chat || []) takeChat(m);
      chatUI();
      const fresh = [], undone = [];
      for (const o of (d.ops || []).map(cleanOp)) if (o) { if (doc.known.has(o.i)) { doc.setUndo(o.i, o.u, o.v || 0); undone.push(doc.known.get(o.i)); } else fresh.push(o); }
      if (undone.length) save(() => Store.putOps(code, undone));
      if (fresh.length) { await ingest(fresh); if (net === n) { save(() => Store.putOps(code, fresh)); changed(); } }
    }
  } catch (e) {
    console.warn('補齊資料失敗', e);
    setTimeout(() => { if (net === n && peers.has(p)) { queue.push(p); pump(n); } }, 4000);
  }
  if (net !== n) return;
  busy = false;
  pump(n);
}
function share(have) {
  const H = have && typeof have === 'object' ? have : {}, hl = H.l || {}, hc = new Set(Array.isArray(H.c) ? H.c : []);
  const m = new Map(String(H.i || '').split(',').filter(Boolean).map(s => { const [i, v] = s.split(':'); return [i, +v || 0]; }));
  return {
    ops: [...doc.known.values()].filter(o => !m.has(o.i) || (o.v || 0) > m.get(o.i)).map(bareOp),
    layers: Object.keys(metaRev).filter(k => metaRev[k][0] && (!okRev(hl[k]) || newer(metaRev[k], hl[k]))).map(k => [k, doc.layer(k).m, metaRev[k]]),
    chat: [...chat.values()].filter(c => !hc.has(c.i)).slice(-300),
    room: room.r[0] ? room : null
  };
}
async function onMsg(d, p) {
  if (!d || typeof d !== 'object') return;
  if (d.t === 'o') {
    const o = cleanOp(d.o);
    if (!o) return;
    seen(o.t);
    if (o.k === 'im') await loadImg(o);
    keepLive(o);
    if (doc.insert(o)) { save(() => Store.putOps(code, [o])); changed(); }
  } else if (d.t === 'u') {
    doc.setUndo(String(d.i), d.u ? 1 : 0, num(d.v, 0, 1e6, 0));
    const o = doc.known.get(d.i); if (o) save(() => Store.putOps(code, [o]));
    changed();
  } else if (d.t === 's') {
    if (!Array.isArray(d.p) || d.p.length > 24100 || typeof d.i !== 'string') return;
    let l = lives.get(d.i);
    if (!l && d.h) {
      const o = { ...d.h, i: d.i, k: 'b', p: '' }, L = layerOf(o.l);
      delete o._b; delete o._p;
      if (!L || lives.size > 40 || doc.known.has(d.i)) return;
      if (o.s && !okSel(o.s)) delete o.s;
      const s = new Stroke(doc, o, L.cv);
      lives.set(d.i, l = { p, a: { l: o.l, s }, rev: L.rev, pts: [] });
      doc.active.add(l.a);
    }
    if (l && l.p === p) for (let i = 0; i + 2 < d.p.length; i += 3) { const q = [num(d.p[i], -1e6, 1e6, 0), num(d.p[i + 1], -1e6, 1e6, 0), num(d.p[i + 2], 0, 255, 0)]; l.pts.push(...q); l.a.s.add(q[0] / 4, q[1] / 4, q[2] / 255); }
  } else if (d.t === 'x') dropLive(d.i);
  else if (d.t === 'l') takeLayer(String(d.id), d.m, d.r);
  else if (d.t === 'r') takeRoom(d.m);
  else if (d.t === 'c') takeChat(d.m, true);
}
/* 朋友收筆：畫面上那一筆和正式紀錄完全一致時直接沿用，補上最後幾點就好，不必整筆重畫 */
function keepLive(o) {
  const l = lives.get(o.i), s = l && l.a.s, L = l && doc.layers.get(o.l), look = q => JSON.stringify([normBrush(q.b), q.c, q.a, q.s || 0, q.sf || 0, q.al || 0, q.y || 0, q.sd || 0]);
  if (!l) return;
  const p = o.k === 'b' ? opPoints(o) : [], n = l.pts.length;
  if (!n || p.length < n || o.u || o.sh || o.vr || s.b.to || doc.loading || doc.known.has(o.i) || !L || L.pend || L.wait || l.a.l !== o.l || (s.direct && L.rev !== l.rev) || l.pts.some((v, i) => v !== p[i]) || look(o) !== look(s.op)) { dropLive(o.i); return; }
  for (let i = n; i + 2 < p.length; i += 3) s.add(p[i] / 4, p[i + 1] / 4, p[i + 2] / 255);
  s.end();
  lives.delete(o.i); doc.drop(s); doc.active.delete(l.a);
  s.rev = L.rev; o._st = s;
}
function dropLive(i) {
  const l = lives.get(i);
  if (!l) return;
  lives.delete(i); doc.active.delete(l.a); doc.drop(l.a.s);
  if (!l.a.s.all.empty) doc.touch(l.a.s.all);
  l.a.s.free();
}
let presAt = 0, pos = null;
function sendPres(to) {
  if (!net || !doc) return;
  if (!to && performance.now() - presAt < 66) return;
  presAt = performance.now();
  net.pres({ n: S.me.n || '訪客', c: S.me.c, x: pos ? Math.round(pos[0]) : null, y: pos ? Math.round(pos[1]) : null, l: S.lay, k: doc.known.size }, to);
}
setInterval(() => { // 心跳；發現對方紀錄較多時重新補齊
  if (!net || !doc) return;
  presAt = 0; sendPres();
  for (const [p, q] of peers) {
    if (q.k > doc.known.size && !busy && !queue.includes(p)) { q.miss = (q.miss || 0) + 1; if (q.miss > 1) { q.miss = 0; queue.push(p); pump(net); } } else q.miss = 0;
  }
}, 5000);
function conn(cls, t) { const c = $('#conn'); c.className = cls; c.textContent = t; }

/* ---------- 視角 ---------- */
const view = $('#view'), over = $('#over'), ov = over.getContext('2d');
function toScreen(x, y) { const v = S.v, a = (x - v.x) * v.z * v.f, b = (y - v.y) * v.z, c = Math.cos(v.r), s = Math.sin(v.r); return [a * c - b * s + viewW / 2, a * s + b * c + viewH / 2]; }
function toDoc(x, y) { const v = S.v, a = x - viewW / 2, b = y - viewH / 2, c = Math.cos(v.r), s = Math.sin(v.r); return [(a * c + b * s) / v.z * v.f + v.x, (-a * s + b * c) / v.z + v.y]; }
const vmat = () => { const v = S.v, c = Math.cos(v.r), s = Math.sin(v.r); return [c * v.z * v.f, s * v.z * v.f, -s * v.z, c * v.z, ...toScreen(0, 0)]; };
function setView(p) {
  Object.assign(S.v, p);
  const v = S.v;
  v.z = clamp(v.z, .04, 32); v.r = ((v.r + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (doc) { v.x = clamp(v.x, -doc.w * .5, doc.w * 1.5); v.y = clamp(v.y, -doc.h * .5, doc.h * 1.5); }
  $('#stage').style.transform = 'matrix(' + vmat().map(n => n.toFixed(5)).join() + ')';
  $('#stage').classList.toggle('px', v.z > 12); // 超過 1200% 才顯示像素格，其餘平滑放大，線條才不會看起來有鋸齒
  ovDirty = navDirty = true;
  navUI();
}
function zoomAt(k, sx = viewW / 2, sy = viewH / 2) { const [x, y] = toDoc(sx, sy); setView({ z: S.v.z * k }); const [a, b] = toDoc(sx, sy); setView({ x: S.v.x + x - a, y: S.v.y + y - b }); }
const rotAt = d => setView({ r: S.v.r + d });
function fit() { if (doc) setView({ x: doc.w / 2, y: doc.h / 2, r: 0, z: Math.min(viewW / doc.w, viewH / doc.h) * .94 }); }
new ResizeObserver(() => {
  viewAt = null;
  const first = viewW <= 1, r = view.getBoundingClientRect(), d = devicePixelRatio || 1;
  viewW = r.width; viewH = r.height;
  over.width = Math.round(viewW * d); over.height = Math.round(viewH * d);
  if (first) fit(); else setView({});
}).observe(view);

/* ---------- 疊加層：游標、選取範圍、尺規、變形框 ---------- */
let fxMove = null, fxPin = null, hover = null, lasso = null, selInk = null;
const penKey = () => S.tool === 'sel' && cur().pen ? 'spz' : S.tool === 'fill' && cur().rf === 'gap' ? 'gsz' : ''; // 不是筆刷、但有筆尖大小的工具
const tipSize = () => act && act.er ? TOOL.erase.subs[S.sub.erase || 0].b.sz : isBrush(S.tool) ? cur().b.sz : penKey() ? S.opt[penKey()] : 0; // 游標圓圈的大小
function drawGrid(c) { // 太密時先省略細線，再把粗線隔幾條畫一條
  const z = S.v.z, { s, n } = S.opt.grid, W = doc.w, H = doc.h, cs = [[0, 0], [viewW, 0], [0, viewH], [viewW, viewH]].map(p => toDoc(...p));
  const lim = k => [clamp(Math.min(...cs.map(p => p[k])), 0, k ? H : W), clamp(Math.max(...cs.map(p => p[k])), 0, k ? H : W)], [x0, x1] = lim(0), [y0, y1] = lim(1);
  const flat = Math.abs(Math.sin(S.v.r * 2)) < 1e-4, px = p => flat ? [Math.round(p[0]) + .5, Math.round(p[1]) + .5] : p;
  const run = (g, skip, a) => {
    c.beginPath();
    const ln = (p, q) => { c.moveTo(...px(toScreen(...p))); c.lineTo(...px(toScreen(...q))); };
    for (let i = Math.ceil(x0 / g); i * g <= x1; i++) if (!skip || i % skip) ln([i * g, y0], [i * g, y1]);
    for (let i = Math.ceil(y0 / g); i * g <= y1; i++) if (!skip || i % skip) ln([x0, i * g], [x1, i * g]);
    c.lineWidth = 1; c.strokeStyle = 'rgba(70,130,220,' + a + ')'; c.stroke();
  };
  if (n > 1 && s / n * z >= 6) run(s / n, n, .28);
  run(s * Math.max(1, Math.ceil(6 / (s * z))), 0, .6);
}
/* 游標圓圈：只有它在動時，只清除並重畫新舊兩個圓圈的範圍，其他內容不動 */
let curDirty = false, posDirty = false, curBox = null;
const curOnly = () => !!tipSize() && !T && !PL && !VE && !lasso && !selInk && !fxPin && !(OB && S.tool === 'obj') && !gridTool() && !(act && act.pin);
const tipR = () => Math.max(1.5, tipSize() * S.v.z / 2);
function tipBox() { // 圓圈占的範圍；沒有圓圈就是 null
  const t = act && act.pin || hover;
  if (!t || !tipSize() || space) return null;
  const r = tipR() + 3;
  return [t[0] - r, t[1] - r, t[0] + r, t[1] + r];
}
function drawCur(now) {
  const a = curBox, b = tipBox();
  if (!a && !b) return;
  const q = !a ? b : !b ? a : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], k = devicePixelRatio || 1;
  const x = Math.max(0, Math.floor(q[0] * k)), y = Math.max(0, Math.floor(q[1] * k)), w = Math.min(over.width, Math.ceil(q[2] * k)) - x, h = Math.min(over.height, Math.ceil(q[3] * k)) - y;
  if (w <= 0 || h <= 0) { curBox = b; return; }
  ov.save(); ov.setTransform(1, 0, 0, 1, 0, 0); ov.beginPath(); ov.rect(x, y, w, h); ov.clip();
  drawOver(now, [x, y, w, h]);
  ov.restore();
}
function drawOver(now, box) { // box：只重畫這塊（已裁切）
  const c = ov, k = devicePixelRatio || 1, inDoc = () => c.setTransform(...vmat().map(n => n * k)), inView = () => c.setTransform(k, 0, 0, k, 0, 0);
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(...(box || [0, 0, over.width, over.height]));
  curBox = tipBox();
  if (S.opt.grid.on && doc) { inView(); drawGrid(c); }
  if (S.ruler) {
    inView();
    const R = S.ruler, o = toScreen(R.x, R.y), L = 4000, hue = R.off ? '#8f8f98' : '#b07be0';
    c.strokeStyle = hue; c.lineWidth = 1.2; c.beginPath();
    const ray = (a, b) => { const e = [Math.cos(a) * L, Math.sin(a) * L]; c.moveTo(...(b ? toScreen(R.x - e[0], R.y - e[1]) : o)); c.lineTo(...toScreen(R.x + e[0], R.y + e[1])); };
    if (R.t === 'sym') for (let i = 0; i < R.c; i++) ray(Math.PI / 2 + i * Math.PI / R.c, true);
    else if (R.t === 'rot') for (let i = 0; i < R.c; i++) ray(i * Math.PI * 2 / R.c - Math.PI / 2);
    else if (R.t === 'par') ray(R.a, true);
    else if (R.t === 'cir') { const g = Math.max(doc.w, doc.h) / 10; for (let i = 1; i < 12; i++) { c.moveTo(o[0] + g * i * S.v.z, o[1]); c.arc(...o, g * i * S.v.z, 0, 7); } }
    else if (R.t === 'per') drawPersp(c, R);
    else if (R.t === 'crv') { const P = rulerPath(R); if (P) P.p.forEach((p, i) => { const q = toScreen(...p); i ? c.lineTo(...q) : c.moveTo(...q); }); }
    else for (let i = 0; i < 24; i++) ray(i * Math.PI / 12);
    c.stroke(); c.fillStyle = hue;
    for (const p of rulerDots(R)) { const q = toScreen(...p); c.beginPath(); c.arc(...q, S.tool === 'ruler' ? 7 : 4, 0, 7); c.fill(); if (S.tool === 'ruler') { c.strokeStyle = '#fff'; c.stroke(); } }
  }
  const ants = (stroke, off) => { const u = 5 / S.v.z; c.lineWidth = 1.2 / S.v.z; c.strokeStyle = '#fff'; stroke(); c.setLineDash([u, u]); c.lineDashOffset = off; c.strokeStyle = '#111'; stroke(); c.setLineDash([]); };
  if (!box) launchUI();
  if (S.sel) { inDoc(); const p = selPath(S.sel); ants(() => c.stroke(p), -(now / 60 % 10) / S.v.z); }
  if (lasso && lasso.length > 1) { inDoc(); c.beginPath(); lasso.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); ants(() => c.stroke(), 0); }
  if (selInk) { inDoc(); c.globalAlpha = .45; c.drawImage(selInk, 0, 0); c.globalAlpha = 1; }
  inView();
  if (hover && pos && !T && gridTool()) { const q = toScreen(...gridPt(pos)); c.beginPath(); c.rect(q[0] - 3.5, q[1] - 3.5, 7, 7); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); c.strokeStyle = '#3d7ff0'; c.lineWidth = 1.5; c.stroke(); } // 會吸到的格點
  if (PL) plDots(c);
  if (OB && S.tool === 'obj') drawOb(c);
  if (VE) { inDoc(); drawVe(c); inView(); }
  if (fxPin) { const q = toScreen(...fxPin); for (const [s, w] of [['#fff', 4], ['#3d7ff0', 2]]) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.arc(...q, 9, 0, 7); c.moveTo(q[0] - 15, q[1]); c.lineTo(q[0] + 15, q[1]); c.moveTo(q[0], q[1] - 15); c.lineTo(q[0], q[1] + 15); c.stroke(); } }
  if (T && T.box && T.g) drawMesh(c);
  else if (T && T.box) {
    const q = handles();
    c.strokeStyle = '#5b8fe0'; c.lineWidth = 1.5; c.beginPath();
    [0, 2, 4, 6].forEach((i, j) => j ? c.lineTo(...q[i]) : c.moveTo(...q[i])); c.closePath();
    c.moveTo(...q[1]); c.lineTo(...q[8]); c.stroke();
    q.forEach((p, i) => { c.fillStyle = i === 8 ? '#9dbb6a' : '#fff'; c.beginPath(); if (i === 8) c.arc(p[0], p[1], 7, 0, 7); else c.rect(p[0] - 5, p[1] - 5, 10, 10); c.fill(); c.stroke(); });
  }
  const tip = act && act.pin || hover;
  if (tip && tipSize() && !space) {
    const r = tipR();
    c.lineWidth = 1;
    for (const [d, s] of [[0, '#ffffffcc'], [1, '#000000aa']]) { c.beginPath(); c.arc(...tip, r + d, 0, 7); c.strokeStyle = s; c.stroke(); }
  }
  c.font = '600 12px "Noto Sans TC","Microsoft JhengHei UI",sans-serif'; c.textBaseline = 'middle';
  if (act && act.pin) { const t = tipSize() + ' px', w = c.measureText(t).width + 14, x = clamp(tip[0] - w / 2, 4, viewW - w - 4), y = clamp(tip[1] - 11, 4, viewH - 26); c.fillStyle = '#17181ad0'; c.fillRect(x, y, w, 22); c.fillStyle = '#fff'; c.fillText(t, x + 7, y + 11); }
  for (const p of peers.values()) {
    if (p.x === null || p.x === undefined || p.y === null) continue;
    const [x, y] = toScreen(p.x, p.y), w = c.measureText(p.n).width + 10;
    c.fillStyle = p.c; c.strokeStyle = '#17181a'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + 4, y + 14); c.lineTo(x + 8, y + 9); c.lineTo(x + 14, y + 9); c.closePath(); c.fill(); c.stroke();
    c.fillRect(x + 12, y + 13, w, 18); c.fillStyle = lum(p.c) > 110 ? '#17181a' : '#fff'; c.fillText(p.n, x + 17, y + 22.5);
  }
}
let navAt = 0;
function eyeRect() { // 畫面上看得到的範圍（畫布座標）
  const w = view.clientWidth, h = view.clientHeight, p = [[0, 0], [w, 0], [0, h], [w, h]].map(q => toDoc(...q)), X = p.map(q => q[0]), Y = p.map(q => q[1]), x = Math.floor(Math.min(...X)), y = Math.floor(Math.min(...Y));
  return { x, y, w: Math.ceil(Math.max(...X)) - x, h: Math.ceil(Math.max(...Y)) - y };
}
const fxName = () => [...doc.layers.values()].some(l => l.wait && l.wait.op && ['xf', 'pf', 'ms'].includes(l.wait.op.k)) ? '變形' : '濾鏡';
let fxEl = null;
function fxTip() { // 濾鏡在背景計算時的小提示
  const on = doc.busy && [...doc.layers.values()].some(l => l.wait && performance.now() - (l.wait.at || 0) > 150);
  if (!fxEl) { if (!on) return; fxEl = h('div#fxb', { role: 'status' }, '濾鏡處理中…'); view.append(fxEl); }
  if (on) { const s = fxName() + '處理中…'; if (fxEl.textContent !== s) fxEl.textContent = s; }
  if (fxEl.hidden === on) fxEl.hidden = !on;
}
/* 會讀取圖層內容的指令：濾鏡還在算時，等算完再做 */
function afterFx(f) {
  if (!doc || !doc.busy) return f();
  const d = doc;
  toast(fxName() + '處理中，完成後會接著執行。');
  d.idle().then(() => { if (d === doc) f(); });
}
function frame(now) {
  requestAnimationFrame(frame);
  if (!doc) return;
  if (hold && hold.up && !act) holdBack();
  if (PL && PL.dirty) plDraw();
  doc.focus = S.lay;
  if (act && act.rest) act.rest();
  if (doc.lazy.on) doc.eye = eyeRect(); // 量版面有成本，要用到才量
  const held = holding(now), drew = held ? gpu.live() : doc.render(true);
  if (drew) navDirty = true;
  if (gpu && !held && gpu.d === doc) gpu.tick(drew); else if (!held && doc.stale && !doc.veil) { doc.stale = false; doc.copy(); }
  fxTip();
  qbSync();
  if (posDirty && pos) { posDirty = false; $('#status').firstChild.textContent = `X ${Math.round(pos[0])}　Y ${Math.round(pos[1])}`; }
  if (ovDirty || S.sel) { ovDirty = curDirty = false; drawOver(now); } else if (curDirty) { curDirty = false; drawCur(now); }
  if (act && act.ink) navAt = now; // 下筆期間不重畫導航器，收筆後再更新
  else if (navDirty && now - navAt > 160) { navAt = now; navDirty = false; drawNav(); }
}

/* ---------- 指標輸入 ---------- */
let act = null, space = false, gest = null;
const touches = new Map();
/* 畫布在視窗裡的位置。每個事件都重新量會逼瀏覽器重排版面，所以記下來；版面可能改變時才重量 */
let viewAt = null;
const ptr = e => { if (!viewAt) viewAt = view.getBoundingClientRect(); return [e.clientX - viewAt.left, e.clientY - viewAt.top]; };
const viewMoved = () => { viewAt = null; };
for (const k of ['resize', 'scroll', 'orientationchange']) addEventListener(k, viewMoved, { capture: true, passive: true });
if (window.visualViewport) for (const k of ['resize', 'scroll']) visualViewport.addEventListener(k, viewMoved);
view.addEventListener('pointerenter', viewMoved);
const pressure = e => e.pointerType === 'pen' ? Math.pow(clamp(e.pressure, 0, 1), S.opt.curve) : 1;
function can() {
  if (doc.loading) return null;
  const l = layerOf(S.lay);
  if (!l) { toast('請先選擇或新增圖層。'); return null; }
  const M = editMask();
  if (l.m.fo && !M) { toast('資料夾不能直接作畫，請選擇裡面的圖層。'); return null; }
  if (l.m.aj && !M) { toast('色調補償圖層本身不能作畫。先建立圖層蒙版，就能畫出要套用的範圍。'); return null; }
  doc.tree();
  for (let p = l.up; p; p = p.up) if (p.m.lk || p.m.v === 0) { toast('所在的資料夾「' + p.m.n + '」' + (p.m.lk ? '已鎖定。' : '是隱藏的，請先顯示。')); return null; }
  if (l.m.lk) { toast('「' + l.m.n + '」已鎖定。'); return null; }
  if (l.m.v === 0) { toast('「' + l.m.n + '」是隱藏的，請先顯示圖層。'); return null; }
  return M || l;
}
view.addEventListener('pointerdown', e => {
  if (!doc || e.target.closest('#tbar,#load,#slb,#ref,#qbar')) return;
  e.preventDefault(); viewMoved();
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  document.querySelectorAll('.dock.show').forEach(d => d.classList.remove('show'));
  try { view.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
  const p = ptr(e), d = toDoc(...p);
  if (e.pointerType === 'pen') S.pens = true;
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, p);
    if (act && act.pen) return; // 手掌誤觸
    if (touches.size >= 2) { if (act && act.cancel) act.cancel(); act = null; startGest(); return; }
  }
  if (act) return;
  if (e.button === 1 || space) act = e.shiftKey ? spin(p) : pan(p);
  else if (fxMove) { fxMove(d); act = { move: d => { if (fxMove) fxMove(d); } }; } // 濾鏡視窗開著：在畫布上決定中心點
  else if (T && T.box) act = dragTransform(p, e);
  else if (e.pointerType === 'pen' && (e.button === 5 || e.buttons & 32)) { // 筆尾橡皮擦：不切換面板，下筆才不會變慢
    const t = S.tool; S.tool = 'erase';
    try { act = HAND.erase(d, e); } finally { S.tool = t; }
    if (act) act.er = true;
  } else if (e.pointerType === 'touch' && S.pens) act = pan(p); // 用過觸控筆後，手指只負責移動畫布
  else if (e.button === 0 && e.ctrlKey && e.altKey && !e.shiftKey && tipSize()) act = dragSize(p);
  else if (e.button === 2 || (e.altKey && isBrush(S.tool))) act = pick(d);
  else if (e.ctrlKey && e.shiftKey) act = pickLayer(d);
  else if (e.ctrlKey && isBrush(S.tool)) act = moveLayer(d);
  else if (gridTool()) {
    act = HAND[S.tool](gridPt(d), e, p);
    if (act && act.move) { const f = act.move; act.move = (q, v, s) => f(gridPt(q), v, s); }
  } else if (doc.busy && !(isBrush(S.tool) && !cur().vx) && !['hand', 'zoom', 'eye', 'ruler'].includes(S.tool)) { toast(fxName() + '處理中，請稍等一下。筆刷可以先畫。'); return; }
  else act = (HAND[S.tool] || paint)(d, e, p);
  if (PL) PL.dirty = true;
  if (hold) hold.used = true; // 按住快速鍵畫過，放開就換回原本的工具
  if (act) { act.id = e.pointerId; act.pen = e.pointerType === 'pen'; }
});
view.addEventListener('pointermove', e => {
  if (!doc) return;
  const p = ptr(e);
  hover = e.pointerType === 'touch' ? null : p;
  pos = toDoc(...p); sendPres();
  if (curOnly()) curDirty = true; else ovDirty = true;
  if (PL) { PL.dirty = true; PL.sh = e.shiftKey; }
  posDirty = true;
  if (touches.has(e.pointerId)) { touches.set(e.pointerId, p); if (gest) { moveGest(); return; } }
  if (!act || act.id !== e.pointerId || !act.move) return;
  const evs = act.fine && e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  for (const q of evs.length ? evs : [e]) { const s = ptr(q); act.move(toDoc(...s), q, s); }
  if (act && act.ahead) act.ahead(e);
});
function up(e) {
  touches.delete(e.pointerId);
  if (gest) { if (!touches.size) endGest(); return; }
  if (!act || act.id !== e.pointerId) return;
  const a = act; act = null;
  if (e.type === 'pointercancel') { if (a.cancel) a.cancel(); } else if (a.end) a.end(toDoc(...ptr(e)), e);
  ovDirty = true;
}
view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
view.addEventListener('pointerleave', () => { hover = null; if (curOnly()) curDirty = true; else ovDirty = true; });
view.addEventListener('contextmenu', e => e.preventDefault());
view.addEventListener('wheel', e => {
  e.preventDefault();
  if (e.shiftKey) rotAt((e.deltaY || e.deltaX) * .002);
  else if (e.altKey && tipSize()) sizeStep(e.deltaY < 0 ? 1 : -1);
  else zoomAt(Math.exp(-clamp(e.deltaY, -120, 120) * (e.ctrlKey ? .008 : .0018)), ...ptr(e));
}, { passive: false });

function pair() { const [a, b] = [...touches.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }
function startGest() { gest = { n: Math.max(gest ? gest.n : 0, touches.size), t: gest ? gest.t : performance.now(), mv: gest ? gest.mv : 0, ...pair() }; }
function moveGest() {
  if (touches.size < 2) return;
  const q = pair(), w = toDoc(...gest.m);
  gest.mv += Math.abs(q.d - gest.d) + Math.hypot(q.m[0] - gest.m[0], q.m[1] - gest.m[1]);
  if (gest.mv > 12) {
    setView({ z: S.v.z * q.d / Math.max(1, gest.d), r: S.v.r + q.a - gest.a });
    const u = toDoc(...q.m);
    setView({ x: S.v.x + w[0] - u[0], y: S.v.y + w[1] - u[1] });
  }
  Object.assign(gest, q);
}
function endGest() { const g = gest; gest = null; if (g.mv < 12 && performance.now() - g.t < 350) { if (g.n === 2) undo(); else redo(); } }

function dragSize(p) { // Ctrl+Alt+拖曳：往右變大、往左變小，圓圈停在原地方便比對
  const z = tipSize(), set = v => { setSize(v); ovDirty = true; };
  return { pin: p, move: (_, __, s) => set(z + (s[0] - p[0]) * 2 / S.v.z), end: () => { propsUI(); saveCfg(); }, cancel: () => { set(z); propsUI(); } };
}
const pan = p => ({ move: (_, __, s) => { const a = toDoc(...p), b = toDoc(...s); p = s; setView({ x: S.v.x + a[0] - b[0], y: S.v.y + a[1] - b[1] }); } });
const spin = p => { const an = q => Math.atan2(q[1] - viewH / 2, q[0] - viewW / 2); return { move: (_, __, s) => { rotAt(an(s) - an(p)); p = s; } }; };
function pick(d) {
  const f = q => {
    const x = Math.floor(q[0]), y = Math.floor(q[1]), l = layerOf(S.lay);
    if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) return;
    unhold(true); if (doc.lazy.on) doc.render(); // 要讀最新的顏色
    const c = (S.tool === 'eye' && cur().rf === 'cur' && l ? l.cv : doc.comp).ctx.getImageData(x, y, 1, 1).data;
    if (c[3] > 8) setColor(rgb2hex(c[0], c[1], c[2]), true);
  };
  f(d);
  return { move: f, end: () => histColor(color()) };
}

/* 尺規 */
const rulerDots = R => R.t === 'per' ? R.v : R.p || [[R.x, R.y]]; // 可以拖曳的點
/* 曲線與圖形尺規：R.p 是曲線的節點，R.g 是現成的外形，R.cl 表示頭尾相連 */
const rulerPaths = new WeakMap();
function rulerPath(R) { // 展開成密集的點 [x, y] 與累計長度；太短就傳回 null
  const src = R.p || R.g;
  let c = rulerPaths.get(src);
  if (c && c.cl === R.cl) return c.P;
  const q = R.p ? R.p.length > 2 ? curvePts(R.p, !!R.cl) : R.p : R.cl ? closed(R.g) : R.g, p = [], s = [0], e = .5;
  q.forEach((b, i) => {
    if (!i) { p.push([b[0], b[1]]); return; }
    const a = q[i - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < .01) return;
    const put = k => p.push([a[0] + (b[0] - a[0]) * k / L, a[1] + (b[1] - a[1]) * k / L]);
    if (L > 8) { put(e); const n = Math.ceil((L - 2 * e) / 4); for (let j = 1; j < n; j++) put(e + (L - 2 * e) * j / n); put(L - e); } // 轉角前後各留一點，角才不會被磨圓
    p.push([b[0], b[1]]);
  });
  for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const L = s[s.length - 1], P = L > 2 ? { p, s, L, cl: !!R.cl } : null;
  rulerPaths.set(src, c = { cl: R.cl, P });
  return P;
}
function pathNear(P, x, y, lo = -1e9, hi = 1e9) { // 路徑上最近的位置；頭尾相連時，長度可以一直累加
  let d = 1e9, at = 0;
  const k0 = P.cl && lo > -1e9 ? Math.floor(lo / P.L) : 0, k1 = P.cl && hi < 1e9 ? Math.floor(hi / P.L) : 0;
  for (let i = 1; i < P.p.length; i++) {
    const a = P.p[i - 1], b = P.p[i], t = segT(a[0], a[1], b[0], b[1], x, y);
    if (t[1] >= d) continue;
    const s = P.s[i - 1] + (P.s[i] - P.s[i - 1]) * t[0];
    for (let k = k0; k <= k1; k++) if (s + k * P.L >= lo && s + k * P.L <= hi) { d = t[1]; at = s + k * P.L; break; }
  }
  return { d, s: at };
}
function curveGuide(x0, y0) { // 筆沿著曲線走。離尺規太遠就照常自由作畫
  const R = S.ruler, P = R && !R.off && R.t === 'crv' && rulerPath(R);
  if (!P) return null;
  const h = pathNear(P, x0, y0);
  if (h.d * S.v.z > 30) return null;
  let cur = h.s, last = [x0, y0];
  const at = s => { const k = P.cl ? Math.floor(s / P.L) : 0, r = s - k * P.L; let a = 0, b = P.s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (P.s[m] <= r) a = m; else b = m; } const t = clamp((r - P.s[a]) / (P.s[b] - P.s[a] || 1), 0, 1); return [P.p[a][0] + (P.p[b][0] - P.p[a][0]) * t, P.p[a][1] + (P.p[b][1] - P.p[a][1]) * t]; };
  return { cv: 1, q: at(cur), go: (x, y) => {
    const W = Math.hypot(x - last[0], y - last[1]) * 2 + 40 / S.v.z, n = pathNear(P, x, y, cur - W, cur + W), way = []; // 只找目前位置附近，線條交叉或靠近時才不會跳過去
    last = [x, y];
    if (n.d < 1e9 && n.s !== cur) {
      const lo = Math.min(cur, n.s), hi = Math.max(cur, n.s);
      for (let k = P.cl ? Math.floor(lo / P.L) : 0; k <= (P.cl ? Math.floor(hi / P.L) : 0); k++) P.s.forEach((s, i) => { const v = s + k * P.L; if (v > lo && v < hi) way.push(P.p[i]); });
      if (n.s < cur) way.reverse();
      cur = n.s;
    }
    way.push(at(cur));
    return way;
  } };
}
function evenLine(q, n = 4) { // 手畫的線：每 4 像素一點，再稍微撫平
  const P = q.length > 1 && rulerPath({ g: q });
  if (!P) return null;
  const m = Math.max(2, Math.round(P.L / 4)), o = [];
  for (let i = 0, j = 0; i <= m; i++) { const s = P.L * i / m; while (j < P.s.length - 2 && P.s[j + 1] < s) j++; const t = (s - P.s[j]) / (P.s[j + 1] - P.s[j] || 1); o.push([P.p[j][0] + (P.p[j + 1][0] - P.p[j][0]) * t, P.p[j][1] + (P.p[j + 1][1] - P.p[j][1]) * t]); }
  for (let k = 0; k < n; k++) { let a = o[0]; for (let i = 1; i < o.length - 1; i++) { const b = o[i]; o[i] = [(a[0] + 2 * b[0] + o[i + 1][0]) / 4, (a[1] + 2 * b[1] + o[i + 1][1]) / 4]; a = b; } }
  return o;
}
function shapeRuler(q, cl) { // 由外形做成尺規；圓點放在正中央，用來移動
  const f = rdp(q.flat(), .15), g = [], r = v => Math.round(v * 100) / 100;
  for (let i = 0; i + 1 < f.length; i += 2) g.push([r(f[i]), r(f[i + 1])]);
  if (cl && g.length > 2 && Math.hypot(g[0][0] - g[g.length - 1][0], g[0][1] - g[g.length - 1][1]) < 1) g.pop();
  const x = g.map(p => p[0]), y = g.map(p => p[1]), mid = a => (a.reduce((m, v) => Math.min(m, v)) + a.reduce((m, v) => Math.max(m, v))) / 2;
  return { t: 'crv', x: mid(x), y: mid(y), g, ...(cl ? { cl: 1 } : {}) };
}
function shapeTool(d, s, gs, old) { // 曲線尺規、尺規筆、圖形尺規
  let R = S.ruler;
  const cancel = () => { S.ruler = old ? JSON.parse(old) : null; ovDirty = true; syncCmd(); }, end = () => { saveRuler(); syncCmd(); propsUI(); };
  if (s.r === 'crv') { // 每點一下加一個節點
    if (!R || !R.p) R = S.ruler = { t: 'crv', x: 0, y: 0, p: [] };
    if (R.p.length >= 100) { toast('一條曲線尺規最多 100 個節點。'); return null; }
    const b = R.p, set = p => { R.p = [...b, gs(p)]; [R.x, R.y] = R.p[0]; ovDirty = true; };
    set(d);
    return { move: set, end, cancel };
  }
  const q = [d];
  return {
    fine: s.r === 'fre', cancel,
    move: (p, e) => {
      if (s.r === 'fre') { const l = q[q.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) * S.v.z < 1.5) return; q.push(p); S.ruler = { t: 'crv', x: d[0], y: d[1], g: q.slice() }; } else {
        p = e.shiftKey ? square(d, p) : gs(p);
        if (Math.hypot(p[0] - d[0], p[1] - d[1]) < 4) return;
        S.ruler = shapeRuler(boxPoly(d, p, s.r === 'ell'), 1);
      }
      ovDirty = true;
    },
    end: () => {
      if (s.r === 'fre') { const l = evenLine(q); if (!l || l.length < 4) { cancel(); return; } S.ruler = shapeRuler(l); }
      end(); if (!old && S.ruler) toast('尺規已放好，換成筆刷就能使用。');
    }
  };
}
function drawPersp(c, R) {
  const line = (p, q) => { c.moveTo(...toScreen(...p)); c.lineTo(...toScreen(...q)); }, far = 3 * (doc.w + doc.h);
  const y = R.v[0][1], xs = R.v.slice(0, 2).map(p => p[0]).concat(0, doc.w);
  c.save(); c.globalAlpha = .45;
  R.v.forEach(v => {
    const cs = [[0, 0], [doc.w, 0], [doc.w, doc.h], [0, doc.h]], inPage = v[0] >= 0 && v[1] >= 0 && v[0] <= doc.w && v[1] <= doc.h;
    if (inPage) { for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; line(v, [v[0] + Math.cos(a) * far, v[1] + Math.sin(a) * far]); } return; }
    const m = Math.atan2(doc.h / 2 - v[1], doc.w / 2 - v[0]), as = cs.map(p => { const a = Math.atan2(p[1] - v[1], p[0] - v[0]) - m; return Math.atan2(Math.sin(a), Math.cos(a)); }), lo = Math.min(...as), hi = Math.max(...as), r = Math.hypot(doc.w / 2 - v[0], doc.h / 2 - v[1]) + doc.w + doc.h; // 消失點在畫面外：只畫經過頁面的線
    for (let i = 0; i <= 12; i++) { const a = m + lo + (hi - lo) * i / 12; line(v, [v[0] + Math.cos(a) * r, v[1] + Math.sin(a) * r]); }
  });
  c.stroke(); c.restore(); c.beginPath();
  line([Math.min(...xs), y], [Math.max(...xs), y]); // 視平線
}
function makeRuler(s, d) {
  const R = { t: s.r, c: s.c, x: d[0], y: d[1], a: 0 }, w = doc.w * .9;
  if (s.r === 'per') R.v = s.c === 1 ? [[d[0], d[1]]] : [[d[0] - w, d[1]], [d[0] + w, d[1]], ...(s.c === 3 ? [[d[0], d[1] + doc.h * 2]] : [])];
  return R;
}
function saveRuler() { // 每件作品各自記住尺規（只存在自己的裝置）
  const o = ls.get('rulers', {}), k = code;
  delete o[k];
  if (S.ruler) o[k] = S.ruler;
  const ks = Object.keys(o); for (const q of ks.slice(0, Math.max(0, ks.length - 20))) delete o[q];
  ls.set('rulers', o);
}
function loadRuler(id) {
  const R = ls.get('rulers', {})[id], n = v => typeof v === 'number' && isFinite(v);
  if (!R || !['sym', 'rot', 'par', 'van', 'cir', 'per', 'crv'].includes(R.t) || !n(R.x) || !n(R.y)) return null;
  const ok = a => Array.isArray(a) && a.length && a.length <= 5000 && a.every(p => Array.isArray(p) && n(p[0]) && n(p[1]));
  if (R.t === 'crv') return ok(R.p || R.g) ? R : null;
  return R.t === 'per' && !(Array.isArray(R.v) && R.v.length && R.v.every(p => Array.isArray(p) && n(p[0]) && n(p[1]))) ? null : R;
}
/* 格線：只是自己畫面上的輔助線，不寫進作品 */
const gridStep = () => S.opt.grid.s / S.opt.grid.n;
const gridPt = p => { const g = gridStep(); return [Math.round(p[0] / g) * g, Math.round(p[1] / g) * g]; };
const gridTool = () => { // 用「點」決定形狀的工具才吸到格點；直線類有沿線的尺規時以尺規為準
  if (!S.opt.grid.sn || space) return false;
  const s = cur();
  if (S.tool === 'sel') return !!s.pl || (!s.pen && (S.sub.sel || 0) < 2);
  if (S.tool === 'fig') return S.sub.fig !== 8 && !((!S.sub.fig || s.pl === 1) && snapper(0, 0));
  return S.tool === 'grad';
};
function gridPath(x0, y0) { // 筆沿著格線走：明顯離開目前這條線、又靠近交叉的線時，在交叉點轉彎
  const g = gridStep(), near = v => Math.round(v / g) * g, off = v => Math.abs(v - near(v)), P = [x0, y0], node = off(x0) < g * .3 && off(y0) < g * .3;
  let ax = node ? -1 : off(y0) <= off(x0) ? 0 : 1, line = ax < 0 ? 0 : near(P[1 - ax]); // ax：0 橫線、1 直線、-1 還沒決定
  const q = ax < 0 ? [near(x0), near(y0)] : ax ? [line, y0] : [x0, line];
  return { q, go: (x, y) => {
    const p = [x, y], way = [];
    if (ax < 0) {
      const dx = x - x0, dy = y - y0;
      if (Math.hypot(dx, dy) * S.v.z < 7) return [q];
      ax = Math.abs(dx) >= Math.abs(dy) ? 0 : 1; line = q[1 - ax];
    } else {
      const a = Math.abs(p[1 - ax] - line), b = off(p[ax]);
      if (a > g * .5 && b < a * .6) { const c = near(p[ax]), k = [0, 0]; k[ax] = c; k[1 - ax] = line; way.push(k); ax = 1 - ax; line = c; }
    }
    const e = [0, 0]; e[ax] = p[ax]; e[1 - ax] = line;
    way.push(e);
    return way;
  } };
}
function snapper(x0, y0) {
  const R = S.ruler;
  if (!R || R.off || R.t === 'sym' || R.t === 'rot' || R.t === 'crv') return null;
  if (R.t === 'cir') {
    const r = Math.hypot(x0 - R.x, y0 - R.y);
    return (x, y) => { const d = Math.hypot(x - R.x, y - R.y); return d < .01 ? [x0, y0] : [R.x + (x - R.x) * r / d, R.y + (y - R.y) * r / d]; };
  }
  if (R.t === 'per') { // 先看筆往哪裡走，再決定沿著哪個消失點（或水平、垂直）畫
    const as = R.v.filter(v => Math.hypot(v[0] - x0, v[1] - y0) > 1).map(v => Math.atan2(v[1] - y0, v[0] - x0));
    if (R.v.length < 3) as.push(Math.PI / 2);
    if (R.v.length < 2) as.push(0);
    let u = null;
    return (x, y) => {
      const dx = x - x0, dy = y - y0, len = Math.hypot(dx, dy);
      if (!u) {
        if (len * S.v.z < 7) return [x0, y0];
        const a = as.reduce((p, q) => Math.abs(Math.cos(q) * dx + Math.sin(q) * dy) > Math.abs(Math.cos(p) * dx + Math.sin(p) * dy) ? q : p);
        u = [Math.cos(a), Math.sin(a)];
      }
      const k = dx * u[0] + dy * u[1];
      return [x0 + k * u[0], y0 + k * u[1]];
    };
  }
  const a = R.t === 'par' ? R.a : Math.atan2(y0 - R.y, x0 - R.x), c = Math.cos(a), s = Math.sin(a);
  return (x, y) => { const k = (x - x0) * c + (y - y0) * s; return [x0 + k * c, y0 + k * s]; };
}
const sym = () => { const R = S.ruler; return R && !R.off && (R.t === 'sym' || R.t === 'rot') ? { y: { n: R.c, m: R.t === 'sym' ? 1 : 0, x: Math.round(R.x), y: Math.round(R.y) } } : {}; };
const q4 = p => [Math.round(p[0] * 4), Math.round(p[1] * 4), Math.round(p[2] * 255)];
let lastEnd = null;

/* 速度：畫得越快，筆壓越輕。下筆時就算進筆壓，紀錄格式不變 */
const SPEED_MAX = .88;
function speedo(e, amt) { // 傳回函式：吃進每個事件，給出筆壓要乘的倍率
  let [x, y] = ptr(e), t = e.timeStamp, v = 0;
  if (!amt) return () => 1;
  return ev => {
    const [a, b] = ptr(ev), dt = Math.max(0, ev.timeStamp - t), k = Math.exp(-dt / 40);
    v = v * k + Math.hypot(a - x, b - y) * (dt > .01 ? (1 - k) / dt : 1 / 40); // 螢幕上每毫秒移動的像素，與縮放和裝置回報率無關
    x = a; y = b; t = Math.max(t, ev.timeStamp);
    return 1 - amt / 100 * SPEED_MAX * Math.pow(clamp((v - .15) / 2.6, 0, 1), .7);
  };
}
/* 筆刷類工具 */
function paint(d, e) {
  const l = can();
  if (!l) return null;
  const s = cur(), op = mkOp('b', { b: slimBrush(s.b), c: color(), a: s.a, ...sym() });
  if (s.b.k === 'mix' && op.c === '') op.b = slimBrush({ ...s.b, k: 'stamp', er: 1 }); // 透明色 = 擦除
  const gp = curveGuide(...d) || (S.opt.grid.sn && !snapper(...d) ? gridPath(...d) : null); // 有沿線的尺規時以尺規為準
  if (e.shiftKey && lastEnd && lastEnd.l === l.id) { // Shift：從上一點拉直線
    if (gp) d = gp.cv ? gp.q : gridPt(d);
    const q = q4([...d, pressure(e)]);
    op.sh = 1; op.p = enc([...lastEnd.p, ...q], 3); lastEnd.p = q;
    commit(op); if (op.l === S.lay) histColor(op.c);
    return null;
  }
  if (gp) d = gp.q;
  const st = new Stroke(doc, op, l.cv), rev = l.rev, a = { l: l.id, s: st }, pts = [], snap = snapper(...d), arc = snap && S.ruler.t === 'cir', tau = gp ? 0 : 150 * Math.pow(s.st / 100, 1.9); // 手震修正的時間常數（毫秒），與裝置回報率無關
  let c = [d[0], d[1], pressure(e)], raw = c.slice(), s1 = c.slice(), s2 = c.slice(), last = e.timeStamp, sent = 0, at = 0, first = true, done = false, raw0 = raw, hard = raw[2];
  const speed = speedo(e, s.vp);
  doc.active.add(a);
  const add = p => { const q = q4(p), n = pts.length; if (n && q[0] === pts[n - 3] && q[1] === pts[n - 2]) return; pts.push(...q); st.add(q[0] / 4, q[1] / 4, q[2] / 255); };
  const flush = force => {
    if (!net || !peers.size || (!force && performance.now() - at < 45) || pts.length === sent) return;
    at = performance.now();
    const m = { t: 's', i: op.i, p: pts.slice(sent) };
    if (first) { m.h = bareOp(op); first = false; }
    sent = pts.length; net.send(m);
  };
  const smooth = (k, g = .5) => { // 兩段平滑相減補償落後量，曲線才不會往內縮
    for (let i = 0; i < 3; i++) { const q = i < 2 ? k : Math.max(k, .4); s1[i] += (raw[i] - s1[i]) * q; s2[i] += (s1[i] - s2[i]) * q; }
    c = [s1[0] + (s1[0] - s2[0]) * g, s1[1] + (s1[1] - s2[1]) * g, s1[2]];
    if (arc) { const q = snap(c[0], c[1]); c[0] = q[0]; c[1] = q[1]; } // 同心圓：平滑後再貼回圓弧
  };
  add(c); flush(true);
  st.tip = raw; // 尾段直接接到筆尖
  /* 預測：把尾段往前伸最多 10 毫秒，抵銷螢幕更新的延遲。只影響尾段，不進正式筆跡也不傳給別人；猜錯（甩尾）就停用 */
  let guess = null, off = 0, hot = 0, was = [d[0], d[1]], dir = null;
  const miss = (p, t) => { // 真正走到預測的時間點時，比對差多少
    const g = guess;
    if (!g || t < g.t) { if (g) g.a = [...p, t]; return; }
    const k = t > g.a[2] ? (g.t - g.a[2]) / (t - g.a[2]) : 1, x = g.a[0] + (p[0] - g.a[0]) * k, y = g.a[1] + (p[1] - g.a[1]) * k, far = Math.hypot(g.p[0] - g.o[0], g.p[1] - g.o[1]);
    guess = null;
    if (Math.hypot(x - g.p[0], y - g.p[1]) * S.v.z > Math.max(2.5, far * S.v.z * .4)) off = ++hot > 2 ? Infinity : t + 150;
  };
  const ahead = ev => {
    if (done || gp || !ev.getPredictedEvents) return;
    const t = ev.timeStamp, from = raw0.slice(0, 2), v = [from[0] - was[0], from[1] - was[1]], n = Math.hypot(...v);
    miss(from, t);
    if (n * S.v.z < 1) return;
    const u = [v[0] / n, v[1] / n], turn = dir && u[0] * dir[0] + u[1] * dir[1] < .8;
    was = from; dir = u;
    if (turn) { guess = null; off = Math.max(off, t + 40); } // 正在急轉彎：不猜
    if (t < off) return;
    let q = null;
    for (const e of ev.getPredictedEvents()) { q = e; if (e.timeStamp - t >= 10) break; }
    if (!q || q.timeStamp <= t) return;
    const e = toDoc(...ptr(q)), w = snap ? snap(...e) : e, a = w[0] - from[0], b = w[1] - from[1], far = Math.hypot(a, b);
    if (!far || (a * u[0] + b * u[1]) / far < .9) return; // 預測的方向和筆的走向不同
    const k = Math.min(1, 10 / (q.timeStamp - t), 32 / S.v.z / far), p = [from[0] + a * k, from[1] + b * k];
    guess = guess || { t: t + (q.timeStamp - t) * k, p, o: from, a: [...from, t] };
    st.tip = [...p, raw0[2]]; st.lead = performance.now();
  };
  const rest = () => { if (st.lead && performance.now() - st.lead > 30) { st.lead = 0; guess = null; st.tip = raw0; } }; // 筆停住了：尾段收回真正的位置
  const close = keep => { done = true; ovDirty = true; doc.drop(st); doc.active.delete(a); if (!keep) { if (!st.all.empty) doc.touch(st.all); st.free(); } };
  const finish = () => {
    if (done) return;
    if (s.st && pts.length > 3) { for (let i = 0; i < 6; i++) { smooth(.4, .4 - i * .08); add(c); } add(raw); } // 手震修正的尾端補上
    const live = !s.b.to && (l.rev === rev || !st.direct); // 直接沿用畫好的結果。會讀取底下顏色的筆刷，圖層被別人改過就要重畫
    if (live) { st.end(); st.rev = l.rev; op._st = st; }
    close(live);
    op.p = enc(pts, 3); op._p = pts; op.t = tick(); delete op._b;
    lastEnd = { l: l.id, p: pts.slice(-3) };
    commit(op); if (op.l === S.lay) histColor(op.c);
  };
  return {
    fine: true, ink: true, ahead, rest,
    move: (p, ev) => {
      if (done) return;
      const pr = pressure(ev); // 有些裝置離開前會回報 0，沿用前一點
      if (pr) hard = pr;
      const w = hard * speed(ev);
      if (snap) p = snap(...p);
      if (gp) {
        const way = gp.go(...p);
        p = way.pop();
        if (gp.cv) way.forEach((k, i) => { const a = [...k, c[2] + (w - c[2]) * (i + 1) / (way.length + 1)]; add(a); raw = raw0 = a; s1 = a.slice(); s2 = a.slice(); });
        else for (const k of way) { // 轉角前後各補一點，角才不會被磨圓
          const u = (a, n) => { const m = Math.hypot(a[0] - k[0], a[1] - k[1]), t = m ? Math.min(n, m) / m : 0; return [k[0] + (a[0] - k[0]) * t, k[1] + (a[1] - k[1]) * t, w]; };
          for (const a of [u(raw, .5), [...k, w], u(p, .5)]) { add(a); raw = raw0 = a; s1 = a.slice(); s2 = a.slice(); }
        }
      }
      raw = [p[0], p[1], w];
      const dt = clamp(ev.timeStamp - last, 1, 40), m = tau ? Math.min(8, Math.ceil(dt / 4)) : 1, from = raw0;
      last = ev.timeStamp;
      const to = raw;
      for (let i = 1; i <= m; i++) { raw = to.map((v, j) => from[j] + (v - from[j]) * i / m); smooth(tau ? 1 - Math.exp(-dt / m / tau) : 1); } // 回報率低時補中間點
      st.tip = raw = raw0 = to;
      const n = pts.length;
      if (Math.hypot(c[0] - pts[n - 3] / 4, c[1] - pts[n - 2] / 4) > Math.max(.5, .8 / S.v.z)) add(c);
      flush();
      if (pts.length > 24000) finish();
    },
    end: finish,
    cancel: () => { if (done) return; close(); if (net) net.send({ t: 'x', i: op.i }); }
  };
}

/* 預覽用：在暫存層套用操作後疊在圖層上 */
let pvc = null;
/* 自由變形、網格變形的預覽：用 WebGL 在顯示卡上算。取樣方式和 warpTo、meshTo 相同，只用在拖曳中；成品仍由 CPU 算，每台裝置才會相同 */
class GlWarp {
  constructor(w, H) {
    const c = this.cv = document.createElement('canvas'); c.width = w; c.height = H;
    const g = this.g = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
    this.of = null;
    if (!g || g.drawingBufferWidth !== w || g.drawingBufferHeight !== H || g.getParameter(g.MAX_TEXTURE_SIZE) < Math.max(w, H)) { GlWarp.off = true; return; }
    const sh = (k, s) => { const q = g.createShader(k); g.shaderSource(q, '#version 300 es\nprecision highp float;\n' + s); g.compileShader(q); return q; }, p = this.p = g.createProgram();
    g.attachShader(p, sh(g.VERTEX_SHADER, 'in vec3 p; in vec2 a; uniform vec2 z; out vec2 v; void main() { v = a; gl_Position = vec4(2. * p.x / z.x - p.z, p.z - 2. * p.y / z.y, 0., p.z); }'));
    g.attachShader(p, sh(g.FRAGMENT_SHADER, `in vec2 v; uniform sampler2D s; uniform vec2 z; out vec4 o;
vec4 at(vec2 u) { vec2 k = clamp(u + .5, 0., 1.) * clamp(z - u + .5, 0., 1.); return textureLod(s, clamp(u, vec2(.5), z - .5) / z, 0.) * k.x * k.y; } // 畫布外是透明的
void main() {
  vec2 dx = dFdx(v), dy = dFdy(v), e2 = abs(dx) + abs(dy); float e = max(e2.x, e2.y);
  int n = e <= 1.5 ? 1 : e < 5. ? int(ceil(e)) : 5; // 縮小的地方多取幾點
  if (n == 1) { o = at(v); return; }
  vec4 c = vec4(0.);
  for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) c += at(v + dx * ((float(i) + .5) / float(n) - .5) + dy * ((float(j) + .5) / float(n) - .5));
  o = c / float(n * n);
}`));
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) { GlWarp.off = true; return; }
    g.useProgram(p); g.viewport(0, 0, w, H); g.uniform2f(g.getUniformLocation(p, 'z'), w, H);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    for (const [n, k, o] of [['p', 3, 0], ['a', 2, 12]]) { const l = g.getAttribLocation(p, n); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, k, g.FLOAT, false, 20, o); }
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); // 網格摺疊的地方，後面的格子疊在上面（和 meshTo 相同）
    c.addEventListener('webglcontextlost', () => { if (this.g) GlWarp.off = true; }); // 顯示卡出問題：改回由 CPU 畫
  }
  load(cv, rev) { if (this.of === cv && this.rev === rev) return false; const g = this.g; g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, cv); this.of = cv; this.rev = rev; return true; }
  draw(r, q, gn, p) {
    const { g } = this, V = [], [x, y, w, H] = r, e = 1.5, tri = (...k) => { for (const v of k) V.push(...v); }; // 外側多留一點，邊緣才會平滑
    if (p) {
      const [nx, ny] = gn, len = (a, b) => Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1]);
      let ex = 0, ey = 0;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = (j * (nx + 1) + i) * 2; if (i < nx) ex = Math.max(ex, len(k, k + 2)); if (j < ny) ey = Math.max(ey, len(k, k + (nx + 1) * 2)); }
      const axis = (n, E, o, l) => { const K = clamp(Math.ceil(E / 10), 4, 24), a = [[o - e, meshW(-e * n / l, n)]]; for (let i = 0; i <= n * K; i++) a.push([o + i / K / n * l, meshW(i / K, n)]); a.push([o + l + e, meshW(n + e * n / l, n)]); return a; }, A = axis(nx, ex, x, w), B = axis(ny, ey, y, H); // 細分和 meshTo 相同
      const P = B.map(b => A.map(a => { const k = meshAt(p, nx, ny, a[1], b[1]); return [k[0], k[1], 1, a[0], b[0]]; }));
      for (let j = 0; j + 1 < P.length; j++) for (let i = 0; i + 1 < A.length; i++) tri(P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j][i], P[j + 1][i + 1], P[j + 1][i]);
    } else {
      const m = quadMat(r, q), pt = (a, b) => [m[0] * a + m[1] * b + m[2], m[3] * a + m[4] * b + m[5], m[6] * a + m[7] * b + m[8], a, b], C = [pt(x - e, y - e), pt(x + w + e, y - e), pt(x + w + e, y + H + e), pt(x - e, y + H + e)];
      tri(C[0], C[1], C[2], C[0], C[2], C[3]);
    }
    g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array(V), g.STREAM_DRAW); g.drawArrays(g.TRIANGLES, 0, V.length / 5);
    return this.cv;
  }
  free() { const g = this.g; this.g = this.of = null; if (g) { const x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } this.cv.width = this.cv.height = 1; }
}
GlWarp.off = false;
const bent = () => !!T && !!(T.q || T.g); // 正在自由變形或網格變形
/* 漸層、集中線這類會蓋滿整張的預覽：把圖層複製到顯示卡上，每次移動都在那裡合成原尺寸，直接貼到畫面。
   只用在拖曳中。comp 和圖層都不會動到，放手後照常由 CPU 畫 */
class Gpu {
  constructor(d, hold = '', id) { this.d = d; this.dirty = true; this.hold = hold; this.parts = new Map(); this.id = id; this.lean = Gpu.size(d, hold === 'xf') > Gpu.max; }
  on(f) { onGpu = true; try { return f(); } finally { onGpu = false; } } // f 裡新建的畫布放在顯示卡上
  static size(d, over) { // 每個圖層各放一份要用多少像素
    let n = 4;
    for (const l of d.layers.values()) if (l.m && !l.m.del && !l.box.empty) n++;
    if (over) for (const o of [d.over, ...d.over.also]) n += (o.base ? 1 : 0) + (o.cut ? 1 : 0);
    return n * d.w * d.h;
  }
  static can(d, over, id, ops) { // 要讀回像素的圖層（網點、色調補償、邊界效果）不適合；圖層太多時太占記憶體
    if (!d.show || d.loading || d.busy || d.active.size || (d.over && !over)) return false;
    for (const l of d.layers.values()) if (l.m && !l.m.del && (l.pend || l.m.tn || l.m.aj || l.m.ef)) return false;
    return Gpu.size(d, over) <= Gpu.max || !!Gpu.plan(d, over, id, ops);
  }
  /* 大畫布放不下每個圖層：正在改的圖層以下先合成一張，以上一般合成的也併成一張，只留這幾張在顯示卡上。排不進上限就傳回 null，由 CPU 畫 */
  static plan(d, over, id, ops) {
    const ss = d.steps(d.tree(), ''), i = ss.findIndex(s => s.l.id === id), t = i >= 0 && ss[i], l = t && t.l;
    if (!t || t.clips.length || l.m.fo || l.mask || (over && d.over.also.length)) return null;
    const up = [];
    for (const s of ss.slice(i + 1)) {
      if (!s.l.m.fo && s.l.box.empty && !s.clips.length) continue;
      const g = up[up.length - 1];
      if (gco(s.l.m.b) === 'source-over') { if (g && !g.l) g.steps.push(s); else up.push({ steps: [s] }); }
      else if (s.clips.length || s.l.m.fo || s.l.mask) return null;
      else up.push({ l: s.l });
    }
    const flat = l.m.a === 1 && gco(l.m.b) === 'source-over' && !(ops && ops.some(o => o.c === '')), mix = (ops || over) && !flat; // mix：要先和圖層原本的內容疊好，再套用圖層的合成方式
    const n = 1 + up.length + (mix ? 1 : 0) + (over ? (d.over.base && mix ? 1 : 0) + 1 : !l.box.empty || (ops && ops.some(o => o.k === 'f' || o.s)) ? 1 : 0);
    // 自由變形、網格變形多一張輸出，不算進去：CPU 的做法要另外佔三張（來源、暫存、輸出），用顯示卡就不必
    return n * d.w * d.h <= Gpu.max ? { l, up, mix, low: ss.slice(0, i), base: over && !mix ? d.over.base : null } : null; // base：選取範圍以外、不動的部分。一般合成時直接併進底下那張
  }
  syncLean(P) { // 每幀做一步。全部好了才傳回 true
    const { d } = this, T = d.tree(), R = { x: 0, y: 0, w: d.w, h: d.h }, sig = [d.bg, P.up.length, P.base], src = new Map();
    for (const l of d.layers.values()) if (l !== P.l) sig.push(l.id, l.rev, l.m, l.cv);
    if (!this.sig || sig.length !== this.sig.length || sig.some((v, i) => v !== this.sig[i])) { this.sig = sig; this.ready = false; this.jobs = null; }
    if (!this.jobs) {
      const fresh = k => { const c = this.parts.get(k); if (c) { c.ctx.globalAlpha = 1; c.ctx.globalCompositeOperation = 'source-over'; c.ctx.clearRect(0, 0, d.w, d.h); return c; } const n = mk(d.w, d.h); this.parts.set(k, n); return n; };
      this.jobs = [() => { const c = fresh('low').ctx; if (d.bg) { c.fillStyle = d.bg; c.fillRect(0, 0, d.w, d.h); } }, ...P.low.map(s => () => d.paintStep(this.parts.get('low').ctx, R, null, T, s, 0)), ...(P.base ? [() => this.parts.get('low').ctx.drawImage(P.base, 0, 0)] : [])];
      P.up.forEach((g, i) => { if (g.l) this.jobs.push(() => fresh('up' + i).ctx.drawImage(g.l.cv, 0, 0)); else g.steps.forEach((s, j) => this.jobs.push(() => d.paintStep((j ? this.parts.get('up' + i) : fresh('up' + i)).ctx, R, null, T, s, 0))); });
    }
    const o = this.hold === 'xf' ? d.over : null;
    if (o) { if (o.base && !P.base) src.set('base', o.base); if (!bent()) src.set('cut', o.cut || P.l.cv); } else if (!P.l.box.empty && !this.cpu) src.set('cut', P.l.cv);
    if (this.cpu && this.inkRev !== P.l.rev) this.set(this.ops); // 朋友畫在同一個圖層
    for (const [k, cv] of src) {
      let c = this.parts.get(k);
      if (c && c.of === cv && (cv !== P.l.cv || c.ofRev === P.l.rev)) continue;
      if (c) c.ctx.clearRect(0, 0, d.w, d.h); else this.parts.set(k, c = mk(d.w, d.h));
      c.ctx.drawImage(cv, 0, 0); c.of = cv; c.ofRev = P.l.rev;
      if (!this.ready) return false;
    }
    for (const k of ['base', 'cut']) if (!src.has(k)) this.parts.delete(k);
    if (this.jobs.length) { this.jobs.shift()(); return false; }
    return !o || this.bend(o);
  }
  bend(o) { // 自由變形、網格變形要用的內容放到顯示卡上。好了才傳回 true
    if (!bent()) return true;
    if (!this.gl) { this.gl = new GlWarp(this.d.w, this.d.h); return false; }
    return GlWarp.off || !this.gl.load(o.cut || this.d.layers.get(o.l).cv, this.d.layers.get(o.l).rev);
  }
  bentCv() { return this.gl.draw(rectOf(T.b), T.q, T.gn, T.g); }
  showLean(P) { // 直接畫在畫面上，不必另外留一張合成結果
    const { d } = this, x = d.show.ctx, G = k => this.parts.get(k), put = (c, a = 1, b = 'source-over') => { x.globalAlpha = a; x.globalCompositeOperation = b; x.drawImage(c, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; };
    if (P.mix && !G('mix')) this.parts.set('mix', mk(d.w, d.h));
    put(G('low'), 1, 'copy');
    const { a } = P.l.m, b = gco(P.l.m.b), c = P.mix ? G('mix').ctx : x;
    if (P.mix) c.clearRect(0, 0, d.w, d.h);
    if (this.hold === 'a') { if (G('cut')) put(G('cut'), a, b); }
    else if (this.hold === 'xf') { if (G('base')) c.drawImage(G('base'), 0, 0); if (bent()) c.drawImage(this.bentCv(), 0, 0); else { c.setTransform(...tmat()); c.drawImage(G('cut'), 0, 0); c.setTransform(1, 0, 0, 1, 0, 0); } }
    else { if (G('cut')) c.drawImage(G('cut'), 0, 0); if (this.cpu) c.drawImage(this.ink, 0, 0); else for (const op of this.ops) d.apply({ cv: { ctx: c } }, op); }
    if (P.mix) put(G('mix'), a, b);
    P.up.forEach((g, i) => g.l ? put(G('up' + i), g.l.m.a, gco(g.l.m.b)) : put(G('up' + i)));
  }
  drawLean() {
    const P = Gpu.plan(this.d, this.hold === 'xf', this.id, this.hold ? null : this.ops);
    if (!P || !this.syncLean(P)) return false;
    this.ready = this.shown = true; this.showLean(P);
    return true;
  }
  sync() { // 有變的圖層才重新複製，每幀一個：真正的上傳排在後面才做，量不到時間。全部好了才傳回 true
    const { d } = this;
    if (!this.m) { this.m = new Doc(d.w, d.h, d.bg); return false; }
    const m = this.m;
    for (const id of m.layers.keys()) if (!d.layers.has(id)) m.layers.delete(id);
    for (const l of d.layers.values()) {
      if (!l.m) continue;
      const had = m.layers.has(l.id), k = m.layer(l.id);
      k.m = l.m;
      if (k.of === l.cv && k.ofRev === l.rev) continue;
      if (had) k.cv.ctx.clearRect(0, 0, m.w, m.h);
      if (!l.box.empty) k.cv.ctx.drawImage(l.cv, 0, 0);
      k.of = l.cv; k.ofRev = l.rev; k.rev++; k.box = l.box;
      if (!l.box.empty && !this.ready) return false;
    }
    if (this.hold === 'xf') for (const o of [d.over, ...d.over.also]) for (const c of [o.base, o.cut]) if (c && !this.parts.has(c)) { const k = mk(d.w, d.h); k.ctx.drawImage(c, 0, 0); this.parts.set(c, k); return false; }
    return this.hold !== 'xf' || this.bend(d.over);
  }
  set(ops) {
    this.ops = ops = ops.map(o => { o = { ...o }; delete o.al; return o; }); this.dirty = true; // 和原本的預覽一樣不看透明度鎖定
    this.cpu = ops.some(o => o.k === 'f' || o.s);
    if (!this.cpu) return;
    const { d } = this, k = this.ink || (this.ink = mk(d.w, d.h)); // 線條和選取範圍由 CPU 畫，邊緣才和放手後一樣平滑
    k.ctx.clearRect(0, 0, d.w, d.h);
    if (this.lean) { const l = d.layers.get(this.id); this.inkRev = l.rev; if (!l.box.empty) k.ctx.drawImage(l.cv, 0, 0); } // 省一張：先和圖層原本的內容疊好
    for (const op of ops) d.apply({ cv: k }, op);
  }
  paint() {
    const { ops } = this, id = ops[0].l;
    this.on(() => {
      if (this.lean) { this.dirty = !this.drawLean(); return; } // 沒做完：下一幀接著做
      if (!this.sync()) return;
      const m = this.m;
      this.dirty = false; this.ready = true; m.focus = id;
      m.over = { l: id, draw: (c, r) => { blit(c, m.layers.get(id).cv, r); if (this.cpu) { blit(c, this.ink, r); return; } c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip(); for (const op of ops) m.apply({ cv: { ctx: c } }, op); c.restore(); } };
      this.put();
    });
  }
  put() { const x = this.d.show.ctx, m = this.m; m.touch(); m.draw(); x.globalCompositeOperation = 'copy'; x.drawImage(m.comp, 0, 0); x.globalCompositeOperation = 'source-over'; }
  live() { // 移動圖層、調不透明度的途中：doc 先不合成，由這裡顯示最新的樣子。傳回這一幀有沒有更新畫面
    const { d } = this;
    if (this.ready && this.at === d.vers) return false;
    return this.on(() => {
      if (this.lean) { if (!this.drawLean()) return false; this.at = d.vers; return true; }
      if (!this.sync()) return false;
      const m = this.m, at = T && tmat(), B = bent() && this.bentCv();
      const move = o => ({ l: o.l, draw: (c, r) => { if (o.base) blit(c, this.parts.get(o.base), r); c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip(); if (B) { c.drawImage(B, 0, 0); c.restore(); return; } c.transform(...at); c.drawImage(o.cut ? this.parts.get(o.cut) : m.layers.get(o.l).cv, 0, 0); c.restore(); } });
      this.ready = true; this.at = d.vers; m.focus = S.lay;
      m.over = this.hold === 'xf' ? { ...move(d.over), also: d.over.also.map(move) } : null;
      this.put();
      return true;
    });
  }
  tick(drew) { // 每幀一次。drew：這一幀 doc 更新過畫面（例如朋友畫了一筆）
    if (!this.d.layers.has(this.ops[0].l)) { noPreview(); return; }
    if (!Gpu.can(this.d, false, this.ops[0].l, this.ops) || this.lean !== Gpu.size(this.d) > Gpu.max) { const o = this.ops; noPreview(); preview(o); return; } // 朋友開始畫、圖層改了設定：換回原本的做法
    if (drew || this.dirty) this.paint();
  }
  close() { this.d.stale = true; } // 用 comp 蓋回去就好
}
Gpu.max = 4.8e7; // 顯示卡上最多放這麼多像素
let gpu = null, fadeAt = -1e9; // fadeAt：上次調不透明度的時間
function holding(now) { // 這一幀要不要由顯示卡顯示
  if (gpu && gpu.d !== doc) { if (gpu.gl) gpu.gl.free(); gpu = null; }
  if (gpu && !gpu.hold) return false;
  if (gpu && gpu.last && !T && doc.busy && !doc.active.size && gpu.ready && gpu.at === doc.vers) return true; // 按了確定、還在算：什麼都沒變就留著這張，不必先由 CPU 重畫一次預覽
  const big = (w, H, k = .3) => w * H >= doc.w * doc.h * k, l = layerOf(S.lay); // 範圍小的，原本的做法就夠快
  const kind = T ? doc.over && doc.over.also && (bent() ? !GlWarp.off && !doc.over.also.length && doc.layer(doc.over.l).m && !doc.layer(doc.over.l).m.mo && big(T.b.w, T.b.h, .08) : big(T.b.w, T.b.h)) ? 'xf' : '' // 自由變形和網格變形：一次一個圖層、不是蒙版，才用顯示卡
    : now - fadeAt < 250 && l && (l.m.fo || (!l.box.empty && big(l.box.c - l.box.a, l.box.d - l.box.b))) ? 'a' : '';
  const id = kind === 'xf' ? doc.over.l : S.lay;
  if (!kind || (gpu && (gpu.hold !== kind || (gpu.lean && gpu.id !== id) || gpu.lean !== Gpu.size(doc, kind === 'xf') > Gpu.max)) || !Gpu.can(doc, kind === 'xf', id)) { unhold(); return false; }
  if (!gpu) gpu = new Gpu(doc, kind, id);
  return true;
}
function unhold(now) { // 換回原本的做法。now：馬上要讀 comp
  const q = gpu;
  if (!q || !q.hold) return;
  gpu = null;
  if (q.gl) q.gl.free();
  if (q.d !== doc || !(q.ready || q.shown)) return; // 還沒顯示過：要更新的地方都還記著，照常合成
  if (q.hold === 'a' && !now) doc.putOff(); else { doc.touch(); doc.stale = true; }
  if (now) doc.render();
}
function gpuFor(ops) { // 適合在顯示卡上預覽就傳回它
  unhold();
  if (gpu && gpu.d !== doc) { if (gpu.gl) gpu.gl.free(); gpu = null; }
  const ok = !ops.every(plainFill) && ops.every(o => o.k === ops[0].k && (o.k === 'g' || o.k === 'f') && (o.c !== '' || (o.k === 'g' && !o.s)) && !o.sf && !o.tn) && Gpu.can(doc, false, ops[0].l, ops);
  if (gpu) { if (ok) return gpu; noPreview(); return null; }
  if (!ok) return null;
  let n = 0;
  for (const o of ops) { const r = doc.area(o); if (!r.empty) { const q = r.int(doc.w, doc.h); n += q.w * q.h; } }
  return n < doc.w * doc.h * .3 ? null : gpu = new Gpu(doc, '', ops[0].l);
}
/* 圖形、漸層、對話框等拖曳時的預覽。只清除上一次畫到的地方、只更新有變的格子 */
/* 填滿的圖形拖曳時，中間和外面都沒有變。記下邊緣經過的細格，和其餘每格在裡面還是外面，前後比對就知道哪些要更新 */
const plainFill = o => o.k === 'f' && !o.sf && okSel(o.f) && o.f.length <= 4;
function fillMap(op) {
  const C = new Cells(doc.w, doc.h, FZ), { n, m } = C, Z = 1 << FZ, inn = new Uint8Array(n * m), X = Array.from({ length: m }, () => []), { f, i, t, _p, ...k } = op;
  for (const s of f) {
    const a = dec(s, 2);
    for (let j = 0; j + 1 < a.length; j += 2) { // 填色時每個輪廓都會自動接回起點
      const q = j + 3 < a.length ? j + 2 : 0, x0 = a[j] / 2, y0 = a[j + 1] / 2, x1 = a[q] / 2, y1 = a[q + 1] / 2, c = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / Z));
      for (let u = 0; u < c; u++) { const ax = x0 + (x1 - x0) * u / c, ay = y0 + (y1 - y0) * u / c, bx = x0 + (x1 - x0) * (u + 1) / c, by = y0 + (y1 - y0) * (u + 1) / c; C.box(Math.min(ax, bx) - 1, Math.min(ay, by) - 1, Math.max(ax, bx) + 1, Math.max(ay, by) + 1); }
      for (let r = Math.max(0, Math.floor(Math.min(y0, y1) / Z)); r < m && r * Z < Math.max(y0, y1); r++) { const y = r * Z + Z / 2; if (y0 <= y !== y1 <= y) X[r].push(x0 + (x1 - x0) * (y - y0) / (y1 - y0)); }
    }
  }
  X.forEach((v, r) => { v.sort((a, b) => a - b); for (let c = 0, j = 0; c < n; c++) { while (j < v.length && v[j] <= c * Z + Z / 2) j++; inn[r * n + c] = j & 1; } });
  return { C, inn, key: JSON.stringify(k) };
}
function fillDiff(a, b) { // 兩次之間有變的細格；其他設定不同時傳回 null
  if (!a || !b || a.key !== b.key) return null;
  const D = new Cells(doc.w, doc.h, FZ);
  for (let i = 0; i < D.f.length; i++) if (a.C.f[i] || b.C.f[i] || a.inn[i] !== b.inn[i]) D.f[i] = 1;
  D.on = true;
  return D;
}
const touchAt = a => a.fine ? doc.touchFine(a.fine, a) : doc.touch(a);
function preview(ops) {
  const g = gpuFor(ops);
  if (g) { g.set(ops); return; }
  const l = layerOf(ops[0].l), whole = ops.some(o => o.c === ''), all = { x: 0, y: 0, w: doc.w, h: doc.h }; // whole：擦除類要連同原內容一起預覽
  if (!pvc || pvc.width !== doc.w || pvc.height !== doc.h) pvc = mk(doc.w, doc.h);
  const was = pvc.st, c = pvc.ctx, same = was && was.whole === whole && (!whole || (was.doc === doc && was.l === l && was.cv === l.cv && was.rev === l.rev)), old = doc.over, on = old && was && old === was.over;
  pvc.st = null; // 中途出錯的話，下一次整張重來
  for (const r of same ? was.rs : [all]) { c.clearRect(r.x, r.y, r.w, r.h); if (whole) blit(c, l.cv, r); }
  const st = { doc, l, whole, cv: l.cv, rev: l.rev, rs: [], at: [] };
  for (const op of ops) {
    const o = { ...op, ...(op.k === 'b' ? { _fine: 1 } : {}) }; delete o.al;
    const a = doc.apply({ cv: pvc }, o) || Rect.full(doc.w, doc.h);
    if (a.empty) continue;
    if (plainFill(op)) a.map = fillMap(op);
    st.at.push(a); st.rs.push(...(a.cells ? a.cells.runs(a.int(doc.w, doc.h)) : [a.int(doc.w, doc.h)]));
  }
  pvc.st = st;
  doc.over = st.over = { l: l.id, draw: (c, r) => { if (!whole) blit(c, l.cv, r); blit(c, pvc, r); } };
  if (on && same && was.l === l) {
    const ds = was.at.length === st.at.length ? st.at.map((a, i) => fillDiff(was.at[i].map, a.map)) : [];
    was.at.forEach((a, i) => { if (!ds[i]) touchAt(a); });
    st.at.forEach((a, i) => { if (ds[i]) doc.touchFine(ds[i], new Rect().join(a).join(was.at[i])); else touchAt(a); });
  } else { if (old) doc.touch(); st.at.forEach(touchAt); }
}
const noPreview = () => {
  unhold();
  if (gpu) { const q = gpu; gpu = null; if (q.d === doc) q.close(); return; }
  const s = pvc && pvc.st, on = s && s.over && doc.over === s.over;
  doc.over = null;
  if (on) s.at.forEach(a => doc.touch(a)); else doc.touch();
  if (s) pvc.st = s.whole ? null : { whole: false, rs: s.rs }; // 不要一直抓著圖層和畫布
};

const ellipse = (x, y, a, b) => { const n = clamp(Math.round((a + b) / 2), 24, 160); return Array.from({ length: n + 1 }, (_, i) => { const t = i / n * Math.PI * 2; return [x + Math.cos(t) * a, y + Math.sin(t) * b]; }); };
const ortho = (a, b) => { const r = Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) / (Math.PI / 12)) * Math.PI / 12, L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + Math.cos(r) * L, a[1] + Math.sin(r) * L]; };
const square = (a, b) => { const w = b[0] - a[0], v = b[1] - a[1], m = Math.max(Math.abs(w), Math.abs(v)); return [a[0] + (w < 0 ? -m : m), a[1] + (v < 0 ? -m : m)]; };
const roundBox = (a, b, k) => { // 圓角長方形，k：0～1，1 是最圓
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), r = Math.min(x1 - x0, y1 - y0) / 2 * k, n = clamp(Math.ceil(r * .4), 3, 40), o = [];
  [[x1 - r, y0 + r, -1], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 1], [x0 + r, y0 + r, 2]].forEach(([x, y, s]) => { for (let i = 0; i <= n; i++) { const t = (s + i / n) * Math.PI / 2; o.push([x + Math.cos(t) * r, y + Math.sin(t) * r]); } });
  return closed(o);
};
const nPoly = (a, b, n) => closed(Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2 - Math.PI / 2; return [(a[0] + b[0]) / 2 + Math.cos(t) * Math.abs(b[0] - a[0]) / 2, (a[1] + b[1]) / 2 + Math.sin(t) * Math.abs(b[1] - a[1]) / 2]; }));
const boxPoly = (a, b, round) => round ? ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2) : [a, [b[0], a[1]], b, [a[0], b[1]], a];
const encPoly = p => enc(p.flatMap(q => [Math.round(q[0] * 2), Math.round(q[1] * 2)]), 2);
const pageRect = () => encPoly([[0, 0], [doc.w, 0], [doc.w, doc.h], [0, doc.h], [0, 0]]);
const other = () => S.col[S.ci === 1 ? 0 : 1];

/* 漫畫效果線：尖細的多邊形，角度（或間隔）分格取亂數，彼此不會重疊 */
function focusLines(c, q, seed) { // 集中線：c 為中心，拖曳距離決定中間留白的大小
  const O = S.opt.ln, n = Math.round(O.n), J = O.j / 100, rnd = rng(seed), rx = Math.max(4, Math.abs(q[0] - c[0])), ry = Math.max(4, Math.abs(q[1] - c[1])), out = [], st = Math.PI * 2 / n;
  const R = Math.max(...[[0, 0], [doc.w, 0], [0, doc.h], [doc.w, doc.h]].map(p => Math.hypot(p[0] - c[0], p[1] - c[1]))) * 1.03 + 20;
  for (let i = 0; i < n; i++) {
    const s = (rnd() - .5) * .7 * J, a = (i + .5 + s) * st, h = Math.min((.48 - Math.abs(s)) * st, O.w / 2 / R * (1 - J * .75 * rnd())), k = 1 + J * .7 * rnd(), ca = Math.cos(a), sa = Math.sin(a);
    const r = k * rx * ry / Math.hypot(ry * ca, rx * sa);
    if (r < R - 8) out.push(encPoly([[c[0] + ca * r, c[1] + sa * r], ...[-h, h].map(v => [c[0] + Math.cos(a + v) * R, c[1] + Math.sin(a + v) * R]), [c[0] + ca * r, c[1] + sa * r]]));
  }
  return out;
}
function flowLines(p, q, seed) { // 流線：拖曳的方向與長度就是線的方向與長度，垂直方向鋪滿整頁
  const O = S.opt.ln, n = Math.round(O.n), J = O.j / 100, rnd = rng(seed), L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L, out = [];
  const vs = [[0, 0], [doc.w, 0], [0, doc.h], [doc.w, doc.h]].map(k => (k[1] - p[1]) * ux - (k[0] - p[0]) * uy), lo = Math.min(...vs), st = (Math.max(...vs) - lo) / n, at = (t, v) => [p[0] + ux * t - uy * v, p[1] + uy * t + ux * v];
  for (let i = 0; i < n; i++) {
    const s = (rnd() - .5) * .7 * J, v = lo + (i + .5 + s) * st, h = Math.min((.48 - Math.abs(s)) * st, O.w / 2 * (1 - J * .75 * rnd())), a = L * J * .3 * rnd(), b = L * (1 - J * .6 * rnd()), m = a + (b - a) * .12;
    out.push(encPoly([at(a, v), at(m, v - h), at(b, v), at(m, v + h), at(a, v)]));
  }
  return out;
}

/* 漫畫分格：每格是一個有蒙版的資料夾，裡面有白底、圖層和框線 */
const polyOf = s => { const a = dec(s, 2), o = []; for (let i = 0; i + 1 < a.length; i += 2) o.push([a[i] / 2, a[i + 1] / 2]); if (o.length > 3 && o[0][0] === o[o.length - 1][0] && o[0][1] === o[o.length - 1][1]) o.pop(); return o; };
const closed = p => [...p, p[0]];
const polyArea = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const inPoly = (p, x, y) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
function cutPoly(p, d, n, off) { // 留下 (點 - d)·n >= off 的部分
  const f = q => (q[0] - d[0]) * n[0] + (q[1] - d[1]) * n[1] - off, o = [];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], u = f(a), v = f(b); if (u >= 0) o.push(a); if ((u >= 0) !== (v >= 0)) { const t = u / (u - v); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } });
  return o;
}
const putOp = (l, k, o, st) => commit({ i: opId(), t: tick(), l, k, ...o }, st);
const hideOut = (id, p, st) => putOp(id, 'f', { c: '#000000', f: [pageRect(), encPoly(closed(p))] }, st);
const drawFrame = (id, p, st) => putOp(id, 'b', { b: slimBrush({ k: 'pen', sz: S.opt.pn.b * 2, ps: 0 }), c: '#000000', a: 1, sh: 1, p: enc(closed(p).flatMap(q => q4([q[0], q[1], 1])), 3) }, st); // 外側一半被蒙版遮住
const panels = () => doc.order().filter(l => l.m.fo && l.m.fr);
function makePanel(p, st) {
  let c = layerOf(S.lay);
  doc.tree();
  for (let q = c; q; q = q.up) if (q.m.fr) c = q; // 放在目前這格的外面，不會變成格中格
  const o = kidsOf(c.up ? c.up.id : '');
  let i = o.indexOf(c);
  while (o[i + 1] && o[i + 1].m.cl) i++;
  S.lay = o[i].id;
  const F = makeLayer({ n: '第 ' + (panels().length + 1) + ' 格', fo: 1, b: 'source-over', cl: 0, fr: encPoly(closed(p)) }, st), M = 'M' + rid(9), m = cleanMeta({ n: '蒙版', mo: F });
  putMeta(M, m); st.push({ l: M, a: { ...m, del: 1 }, b: m });
  hideOut(M, p, st);
  putOp(makeLayer({ n: '白底' }, st), 'f', { c: '#ffffff', f: [encPoly(closed(p))] }, st);
  const draw = makeLayer({ n: '圖層' }, st);
  if (S.opt.pn.b > 0) drawFrame(makeLayer({ n: '框線', fb: 1 }, st), p, st);
  S.mk = false; S.ms = null; S.lay = draw; layersUI();
  return F;
}
function splitPanel(d, q) {
  const L = Math.hypot(q[0] - d[0], q[1] - d[1]);
  if (L < 5) return;
  const mid = [(d[0] + q[0]) / 2, (d[1] + q[1]) / 2], n = [-(q[1] - d[1]) / L, (q[0] - d[0]) / L], F = panels().reverse().find(l => l.m.v && inPoly(polyOf(l.m.fr), ...mid));
  if (!F) { toast(panels().length ? '請讓線的中間經過要分割的格子。' : '還沒有分格，請先用「漫畫分格」拖曳出一格。'); return; }
  if (lockedIn([F, ...inside(F.id)])) return;
  const p = polyOf(F.m.fr), g = S.opt.pn.g / 2, parts = [cutPoly(p, d, n, g), cutPoly(p, d, n.map(v => -v), g)].sort((a, b) => polyArea(b) - polyArea(a)), keep = S.lay, st = [];
  if (parts[1].length < 3 || polyArea(parts[1]) < 400) { toast('分割後的格子太小了。'); return; }
  S.lay = F.id; makePanel(parts[1], st);
  if (F.mask) hideOut(F.mask.id, parts[0], st); // 原本的內容留在較大的那一格
  editMeta(F.id, { fr: encPoly(closed(parts[0])) }, st);
  const b = kidsOf(F.id).find(l => l.m.fb);
  if (b) { putOp(b.id, 'clr', {}, st); if (S.opt.pn.b > 0) drawFrame(b.id, parts[0], st); }
  if (layerOf(keep)) S.lay = keep;
  pushUndo(st); layersUI();
}
function movePanels(ids, map, st) { // 整格一起變形時，記住的外框也跟著變
  if (S.sel) return;
  for (const id of ids) { const l = layerOf(id); if (l && l.m.bl) editMeta(id, { bl: l.m.bl.map(s => encPoly(closed(polyOf(s).map(map)))) }, st); }
  for (const l of panels()) if (l.mask && ids.includes(l.mask.id)) editMeta(l.id, { fr: encPoly(closed(polyOf(l.m.fr).map(map))) }, st);
}
/* 對話框：獨立圖層，記住本體與尾巴的外形；加尾巴時把每塊重新填白，接縫的線就會消失 */
function balloonPoly(d, q, seed) {
  const s = S.opt.bl.s, x = (d[0] + q[0]) / 2, y = (d[1] + q[1]) / 2, a = Math.abs(q[0] - d[0]) / 2, b = Math.abs(q[1] - d[1]) / 2, rnd = rng(seed), o = [];
  const at = (t, k) => o.push([x + Math.cos(t) * a * k, y + Math.sin(t) * b * k]);
  if (s === 1) { const r = Math.min(a, b) * .5; [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([u, v], i) => { for (let j = 0; j <= 10; j++) { const t = (i + j / 10) * Math.PI / 2; o.push([x + u * (a - r) + Math.cos(t) * r, y + v * (b - r) + Math.sin(t) * r]); } }); return o; }
  if (s === 2) { const n = clamp(Math.round((a + b) / 18), 12, 36); for (let i = 0; i < n * 2; i++) at((i + (rnd() - .5) * .5) / n * Math.PI, i % 2 ? .7 + rnd() * .08 : 1 - rnd() * .12); return o; }
  if (s === 3) { const n = clamp(Math.round((a + b) / 30), 8, 16); for (let i = 0; i < n * 10; i++) at(i / n / 10 * Math.PI * 2, .84 + .16 * Math.sqrt(Math.sin(i % 10 / 10 * Math.PI))); return o; }
  return ellipse(x, y, a, b).slice(0, -1);
}
function balloonTail(body, d, q) {
  const O = S.opt.bl, L = Math.hypot(q[0] - d[0], q[1] - d[1]) || 1, nx = -(q[1] - d[1]) / L, ny = (q[0] - d[0]) / L;
  if (O.t) { // 泡泡：從本體邊緣排到游標
    let e = 0;
    for (let i = 0; i <= 200; i++) if (inPoly(body, d[0] + (q[0] - d[0]) * i / 200, d[1] + (q[1] - d[1]) * i / 200)) e = i / 200;
    const r = [.5, .34, .2].map(k => O.w * k), g = r[0] + O.b * 2 + 3, ux = (q[0] - d[0]) / L, uy = (q[1] - d[1]) / L;
    let s = e * L + r[0];
    for (let i = 0; i < 80 && ellipse(d[0] + ux * s, d[1] + uy * s, g * 1.15, g).some(p => inPoly(body, ...p)); i++) s += 4; // 第一顆不能碰到本體
    return r.map((k, i) => { const t = (s + Math.max(0, L - s) * i / 2) / L; return ellipse(d[0] + (q[0] - d[0]) * t, d[1] + (q[1] - d[1]) * t, k * 1.15, k).slice(0, -1); });
  }
  const c = [0, 1].map(i => body.reduce((s, p) => s + p[i], 0) / body.length), h = O.w / 2;
  let b = d;
  for (let i = 0; i <= 20; i++) { b = [d[0] + (c[0] - d[0]) * i / 20, d[1] + (c[1] - d[1]) * i / 20]; if (inPoly(body, b[0] + nx * h, b[1] + ny * h) && inPoly(body, b[0] - nx * h, b[1] - ny * h)) break; } // 尾巴根部要藏在本體裡
  const m = [(b[0] + q[0]) / 2 + nx * L * O.c / 200, (b[1] + q[1]) / 2 + ny * L * O.c / 200], l = [], r = [];
  for (let i = 0; i < 16; i++) { const t = i / 16, u = 1 - t, x = u * u * b[0] + 2 * u * t * m[0] + t * t * q[0], y = u * u * b[1] + 2 * u * t * m[1] + t * t * q[1]; l.push([x + nx * h * u, y + ny * h * u]); r.unshift([x - nx * h * u, y - ny * h * u]); }
  return [[...l, q, ...r]];
}
const balloonOps = (l, old, add) => [
  ...(S.opt.bl.b > 0 ? add.map(p => ({ k: 'b', b: slimBrush({ k: 'pen', sz: S.opt.bl.b * 2, ps: 0 }), c: '#000000', a: 1, sh: 1, p: enc(closed(p).flatMap(q => q4([q[0], q[1], 1])), 3) })) : []),
  ...[...old, ...add.map(p => encPoly(closed(p)))].map(f => ({ k: 'f', c: '#ffffff', f: [f] }))
].map(o => ({ i: opId(), t: tick(), l, ...o }));
function balloonAt(d) {
  const x = clamp(Math.floor(d[0]), 0, doc.w - 1), y = clamp(Math.floor(d[1]), 0, doc.h - 1), seen = l => { for (; l; l = l.up) if (!l.m.v) return false; return true; };
  const hit = l => l.m.bl && seen(l) && l.m.bl.some(s => inPoly(polyOf(s), ...d)) && l.cv.ctx.getImageData(x, y, 1, 1).data[3] > 0, c = layerOf(S.lay);
  return c && hit(c) ? c : doc.order().reverse().find(hit);
}
function balloonTool(d) {
  const seed = Math.floor(Math.random() * 1e9);
  let q = d;
  return {
    move: (p, e) => { q = e.shiftKey ? square(d, p) : p; lasso = closed(balloonPoly(d, q, seed)); ovDirty = true; },
    end: () => {
      lasso = null; ovDirty = true;
      if (Math.abs(q[0] - d[0]) < 20 || Math.abs(q[1] - d[1]) < 20) { toast('拖曳出對話框的大小。'); return; }
      const st = [], p = balloonPoly(d, q, seed), id = makeLayer({ n: '對話框', bl: [encPoly(closed(p))] }, st);
      balloonOps(id, [], [p]).forEach(o => commit(o, st));
      pushUndo(st);
    },
    cancel: () => { lasso = null; ovDirty = true; }
  };
}
function tailTool(d) {
  const l = balloonAt(d);
  if (!l) { toast('請從對話框裡面往外拖曳。'); return null; }
  if (lockedIn([l])) return null;
  const body = polyOf(l.m.bl[0]), far = q => Math.hypot(q[0] - d[0], q[1] - d[1]) > 8;
  let q = d;
  return {
    move: (p, e) => { q = e.shiftKey ? ortho(d, p) : p; if (far(q)) preview(balloonOps(l.id, l.m.bl, balloonTail(body, d, q))); },
    end: () => {
      noPreview();
      if (!far(q)) return;
      const add = balloonTail(body, d, q), st = [];
      if (l.m.bl.length + add.length > 24) { toast('這個對話框的尾巴太多了。'); return; }
      balloonOps(l.id, l.m.bl, add).forEach(o => commit(o, st));
      editMeta(l.id, { bl: [...l.m.bl, ...add.map(p => encPoly(closed(p)))] }, st);
      pushUndo(st); layersUI();
    },
    cancel: noPreview
  };
}
function panelTool(d, split) {
  let q = d;
  return {
    move: (p, e) => { q = e.shiftKey ? (split ? ortho : square)(d, p) : p; lasso = split ? [d, q] : boxPoly(d, q); ovDirty = true; },
    end: () => {
      lasso = null; ovDirty = true;
      if (split) { splitPanel(d, q); return; }
      if (Math.abs(q[0] - d[0]) < 20 || Math.abs(q[1] - d[1]) < 20) { toast('拖曳出一格的範圍。'); return; }
      const st = [], x = [d[0], q[0]].sort((a, b) => a - b), y = [d[1], q[1]].sort((a, b) => a - b);
      makePanel([[x[0], y[0]], [x[1], y[0]], [x[1], y[1]], [x[0], y[1]]].map(k => k.map(Math.round)), st);
      pushUndo(st);
    },
    cancel: () => { lasso = null; ovDirty = true; }
  };
}

/* 折線、連續曲線、折線選取：一點一點放節點。點第一點閉合，再點一次最後一點完成，拖曳節點可以調整 */
let PL = null;
function lineOp(poly, shut) { // 圖形線條：有起筆、收筆時，兩端依距離變細
  const f = S.opt.fig, n = shut ? [0, 0] : [f.ti || 0, f.to || 0];
  let q = poly.map(p => [p[0], p[1], 1]);
  if (n[0] || n[1]) {
    const at = [0];
    for (let i = 1; i < poly.length; i++) at.push(at[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
    const L = at[at.length - 1], k = Math.min(1, L / (n[0] + n[1] || 1)), a = n[0] * k, b = n[1] * k, w = d => Math.max(.02, Math.min(a ? d / a : 1, b ? (L - d) / b : 1, 1));
    q = [[...poly[0], w(0)]];
    for (let i = 1; i < poly.length; i++) { const d = at[i] - at[i - 1], m = Math.max(1, Math.ceil(d / 4)); for (let j = 1; j <= m; j++) q.push([poly[i - 1][0] + (poly[i][0] - poly[i - 1][0]) * j / m, poly[i - 1][1] + (poly[i][1] - poly[i - 1][1]) * j / m, w(at[i - 1] + d * j / m)]); }
  }
  return mkOp('b', { b: slimBrush({ k: 'pen', sz: f.sz, ps: n[0] || n[1] ? 1 : 0 }), c: color(), a: f.a, sh: 1, p: enc(q.flatMap(q4), 3), ...sym() });
}
function curvePts(P, shut) { // 通過每個節點的平滑曲線（向心 Catmull-Rom）；c 為轉角，曲線在那裡折斷
  const n = P.length, out = [[P[0][0], P[0][1]]], at = i => shut ? P[(i + n) % n] : P[i];
  if (n < 3) return P.map(p => [p[0], p[1]]);
  for (let i = 0; i < (shut ? n : n - 1); i++) {
    const b = at(i), c = at(i + 1), a = (!b.c && at(i - 1)) || [b[0] * 2 - c[0], b[1] * 2 - c[1]], d = (!c.c && at(i + 2)) || [c[0] * 2 - b[0], c[1] * 2 - b[1]];
    const g = (p, q) => Math.max(1e-3, Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1]))), t1 = g(a, b), t2 = t1 + g(b, c), t3 = t2 + g(c, d), m = clamp(Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 4), 2, 200);
    for (let j = 1; j <= m; j++) {
      const t = t1 + (t2 - t1) * j / m, mix = (p, q, s, e) => [(p[0] * (e - t) + q[0] * (t - s)) / (e - s), (p[1] * (e - t) + q[1] * (t - s)) / (e - s)];
      const A = mix(a, b, 0, t1), B = mix(b, c, t1, t2), C = mix(c, d, t2, t3);
      out.push(mix(mix(A, B, 0, t2), mix(B, C, t1, t3), t1, t2));
    }
  }
  return out;
}
const plPath = (P, shut) => PL.k === 2 ? curvePts(P, shut) : shut ? closed(P) : P;
function plOps(P, shut) {
  const g = plPath(P, shut), fm = S.opt.fm, o = [];
  if (fm && P.length > 2) o.push(mkOp('f', { c: fm === 2 ? other() : color(), a: S.opt.fig.a, f: [encPoly(closed(g))] }));
  if (fm !== 1 || !o.length) o.push(lineOp(g, shut));
  return o;
}
function plAt(s, r) { // 螢幕上碰到的節點，後面的優先；第一點和最後一點比中間的優先
  let hit = -1, best = r;
  PL.p.forEach((p, i) => { const q = toScreen(...p), d = Math.hypot(q[0] - s[0], q[1] - s[1]) - (i === 0 || i === PL.p.length - 1 ? 2 : 0); if (d <= best) { best = d; hit = i; } });
  return hit;
}
const plFix = (p, prev, sh) => { if (!prev) return p; if (sh) return ortho(prev, p); const s = !PL.sel && PL.k === 1 && snapper(...prev); return s ? s(...p) : p; };
function plDraw() {
  const P = PL.p.slice();
  PL.dirty = false; ovDirty = true;
  if (!act && hover && pos && !space && (S.tool === 'sel' || S.tool === 'fig') && P.length) { const i = plAt(hover, 9); if (i < 0) P.push(plFix(gridTool() ? gridPt(pos) : pos, P[P.length - 1], PL.sh)); PL.near = i; } else PL.near = -1;
  const shut = PL.near === 0 && P.length > 2;
  if (PL.sel) { lasso = shut || P.length < 2 ? closed(P) : P; return; }
  if (P.length < 2) { if (PL.box) { noPreview(); PL.box = null; } return; }
  plLay(() => { preview(plOps(P, shut)); PL.box = true; }); // box：有預覽要收
}
function plLay(f) { const l = S.lay, m = S.mk; S.lay = PL.lay; S.mk = PL.mk; try { return f(); } finally { S.lay = l; S.mk = m; } }
function plDots(c) {
  PL.p.forEach((p, i) => { const q = toScreen(...p), on = i === PL.near; c.beginPath(); if (PL.k === 2 && !p.c) c.arc(q[0], q[1], on ? 7 : 4.5, 0, 7); else { const r = on ? 6.500 : 4; c.rect(q[0] - r, q[1] - r, r * 2, r * 2); } c.fillStyle = i === 0 && PL.p.length > 2 ? '#9dbb6a' : on ? '#cfe0ff' : '#fff'; c.fill(); c.strokeStyle = '#5b8fe0'; c.lineWidth = 1.5; c.stroke(); });
}
function plOff() { if (!PL) return; const had = PL.box; PL = null; lasso = null; $('#tbar').hidden = true; if (had) noPreview(); ovDirty = true; }
function plBack() { if (!PL || act) return; PL.p.pop(); if (!PL.p.length) plOff(); else PL.dirty = true; }
function plEnd(shut) {
  if (!PL) return;
  const Q = PL, P = PL.p, ok = P.length > (PL.sel ? 2 : 1);
  act = null;
  if (!ok) { plOff(); return; }
  if (Q.sel) { plOff(); combine([encPoly(closed(P))], Q.mode); return; }
  plLay(() => { const l = can(); if (!l) { plOff(); return; } const o = plOps(P, shut && P.length > 2), st = []; plOff(); o.forEach(q => commit(q, st)); pushUndo(st); histColor(color()); });
}
function plTool(d, e, mode) {
  const sel = S.tool === 'sel', s = ptr(e), r = e.pointerType === 'touch' ? 18 : 9;
  if (!PL) {
    if (!sel && !can()) return null;
    PL = { k: cur().pl, t: S.tool, sub: S.sub[S.tool] || 0, sel, mode, p: [], lay: S.lay, mk: S.mk, near: -1, box: null };
    $('#tbar').hidden = false;
    $('#tbar').replaceChildren(h('button.pri', { onclick: () => plEnd(false) }, '完成'), sel ? '' : h('button', { onclick: () => plEnd(true) }, '閉合'), h('button', { onclick: plBack }, '刪除上一點'), h('button', { onclick: plOff }, '取消'));
  }
  const P = PL.p, i = P.length ? plAt(s, r) : -1, n = P.length, me = PL;
  if (i >= 0) { // 碰到已有的節點：拖曳＝移動；點一下＝閉合、完成或切換轉角
    const old = P[i], off = [old[0] - d[0], old[1] - d[1]];
    let mv = false;
    return {
      move: (p, _, q) => { if (!mv && Math.hypot(q[0] - s[0], q[1] - s[1]) < 5) return; mv = true; const v = [p[0] + off[0], p[1] + off[1]]; if (old.c) v.c = 1; P[i] = v; me.dirty = true; },
      end: () => { me.dirty = true; if (mv || PL !== me) return; if (!i && n > 2) plEnd(true); else if (i === n - 1) { if (n > (sel ? 2 : 1)) plEnd(false); } else if (me.k === 2) { const v = [old[0], old[1]]; if (!old.c) v.c = 1; P[i] = v; } },
      cancel: () => { if (PL === me) { P[i] = old; me.dirty = true; } }
    };
  }
  P.push(plFix(d, P[n - 1], n && e.shiftKey));
  return { move: (p, v) => { P[n] = plFix(p, P[n - 1], n && v.shiftKey); me.dirty = true; }, end: () => { me.dirty = true; }, cancel: () => { if (PL !== me) return; P.length = n; if (n) me.dirty = true; else plOff(); } };
}
function gradOp() { // 漸層組：第一色、最後一色另外存一份，舊版的朋友至少看得到兩色漸層
  const G = S.opt.gr, st = G.rv ? G.c.map(s => [1000 - s[0], s[1]]).reverse() : G.c.map(s => s.slice());
  return { c: st[0][1].slice(0, 7), c1: st[st.length - 1][1].slice(0, 7), cs: st, ...(G.a < 1 ? { a: G.a } : {}), ...(G.rp ? { rp: G.rp } : {}) };
}
const HAND = {
  zoom: (d, e, p) => { const inv = !!S.sub.zoom !== e.altKey; let q = p, mv = 0; return { move: (_, __, s) => { mv += Math.abs(s[0] - q[0]); zoomAt(Math.exp((s[0] - q[0]) * .008), ...p); q = s; }, end: () => { if (mv < 4) zoomAt(inv ? 1 / 1.4 : 1.4, ...p); } }; },
  hand: (d, e, p) => S.sub.hand ? spin(p) : pan(p),
  eye: d => pick(d),
  obj: (d, e, p) => objTool(d, p),
  erase: (d, e) => cur().vx && !editMask() ? vecErase(d) : paint(d, e),
  move: (d, e, p) => S.opt.auto ? grabLayer(d, p) : moveLayer(d),
  sel: (d, e) => {
    const i = S.sub.sel || 0, mode = e.shiftKey ? 1 : e.altKey ? 2 : S.opt.smode;
    if (cur().pl) return plTool(d, e, mode);
    if (cur().pen) return selPen(d, e, (cur().pen === 2) !== e.altKey);
    if (i === 2) return lassoTool(d, p => combine([encPoly(p)], mode));
    let q = d;
    return {
      move: (p, v) => { q = v.shiftKey && mode !== 1 ? square(d, p) : p; lasso = boxPoly(d, q, i); ovDirty = true; },
      end: () => { lasso = null; if (Math.abs(q[0] - d[0]) < 2 && Math.abs(q[1] - d[1]) < 2) { if (S.sel && !mode) setSel(null); } else combine([encPoly(boxPoly(d, q, i))], mode); },
      cancel: () => { lasso = null; }
    };
  },
  wand: (d, e) => {
    const im = refImage(d, cur().rf), my = opened, s0 = S.sel, mode = e.shiftKey ? 1 : e.altKey ? 2 : S.opt.smode;
    if (im) askArea({ k: 'wand', x: Math.floor(d[0]), y: Math.floor(d[1]), d: im.data }, [im.data.buffer]).then(f => { if (my === opened && S.sel === s0 && f.length) combine(f, mode); }).catch(areaFail);
    return null;
  },
  fill: d => {
    if (!can()) return null;
    const put = f => { commit(mkOp('f', { c: color(), f })); histColor(color()); };
    if (cur().rf === 'lasso') return lassoTool(d, p => put([encPoly(p)]));
    if (cur().rf === 'enc') return lassoTool(d, encFill);
    if (cur().rf === 'gap') return gapPen(d);
    const im = refImage(d, cur().rf);
    if (!im) return null;
    // 按住拖曳可以連續填滿：只填和起點同色的區域，經過線稿不會把線塗掉
    const job = areaStep(), my = opened, s0 = S.sel;
    let p = d, sent = !s0;
    job.ask({ k: 'fill', x: d[0], y: d[1], d: im.data }, [im.data.buffer]);
    return {
      fine: true,
      move: q => {
        if (my !== opened || S.sel !== s0) return;
        const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2)), o = [];
        for (let i = 1; i <= n; i++) o.push(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n);
        p = q;
        job.ask({ k: 'more', p: o, ...(sent ? {} : { sel: selMask(s0, doc.w, doc.h) }) }); sent = true;
      },
      end: () => { job.ask({ k: 'end' }); job.end(); },
      cancel: () => { job.ask({ k: 'end' }); job.cancel(); } // 兩指手勢或取消時不留下填色
    };
  },
  grad: d => {
    if (!can()) return null;
    const s = cur(), make = q => mkOp('g', { c: color() || S.col[0], g: [...d, ...q].map(v => Math.round(v * 10) / 10), ...(s.rad ? { rad: 1 } : {}), ...(s.tr ? {} : { c1: other() }), ...(s.gs ? gradOp() : {}) });
    let q = d;
    const off = () => { lasso = null; noPreview(); };
    return { move: (p, e) => { q = e.shiftKey ? ortho(d, p) : p; lasso = [d, q]; preview([make(q)]); }, end: () => { off(); if (Math.hypot(q[0] - d[0], q[1] - d[1]) > 1) commit(make(q)); }, cancel: off };
  },
  fig: (d, ev) => {
    if (cur().pl) return plTool(d, ev);
    const ng = cur().ng;
    if (!ng && S.sub.fig > 6) return (S.sub.fig === 7 ? balloonTool : tailTool)(d);
    if (!ng && S.sub.fig > 4) return panelTool(d, S.sub.fig === 6);
    if (!can()) return null;
    const i = ng ? 1 : S.sub.fig || 0, pen = S.opt.fig, seed = Math.floor(Math.random() * 1e9), make = q => {
      if (i > 2) return [mkOp('f', { c: color(), a: pen.a, f: (i === 3 ? focusLines : flowLines)(d, q, seed) })];
      const poly = ng ? nPoly(d, q, clamp(Math.round(pen.ng || 6), 3, 20)) : i === 1 && pen.rd && Math.abs(q[0] - d[0]) > 1 && Math.abs(q[1] - d[1]) > 1 ? roundBox(d, q, clamp(pen.rd / 100, 0, 1)) : i ? boxPoly(d, q, i === 2) : [d, q], o = [];
      if (i && S.opt.fm) o.push(mkOp('f', { c: S.opt.fm === 2 ? other() : color(), a: pen.a, f: [encPoly(poly)] }));
      if (!i || S.opt.fm !== 1) o.push(mkOp('b', { b: slimBrush({ k: 'pen', sz: pen.sz, ps: 0 }), c: color(), a: pen.a, sh: 1, p: enc(poly.flatMap(p => q4([p[0], p[1], 1])), 3), ...sym() }));
      if (!i && (pen.ti || pen.to)) return [lineOp(poly, false)];
      return o;
    };
    let q = d;
    return { move: (p, e) => { const sn = !i && snapper(...d); q = e.shiftKey ? (i && i < 4 ? square : ortho)(d, p) : sn ? sn(...p) : p; preview(make(q)); }, end: () => { noPreview(); if (Math.hypot(q[0] - d[0], q[1] - d[1]) < 1) return; const st = []; make(q).forEach(o => commit(o, st)); pushUndo(st); histColor(color()); }, cancel: noPreview };
  },
  text: (d, e, p) => {
    if (textMove) { textMove(d); return null; } // 輸入中：點畫布換位置
    const h = textAt(d);
    if (!h) { if (S.mk && editMask() ? can() : !lockedIn([layerOf(S.lay)].filter(Boolean))) setTimeout(() => textDlg(d)); return null; }
    if (lockedIn([h.l])) return null;
    if (S.lay !== h.l.id) selectLayer(h.l);
    let tr = null, op = null;
    const off = () => { if (tr) tr.off(); };
    return {
      move: (q, _, s) => { if (!tr && Math.hypot(s[0] - p[0], s[1] - p[1]) < 5) return; tr = tr || textTrial(h.l, h.op); op = { ...h.op, ...textTo(h, [q[0] - d[0], q[1] - d[1]]) }; tr.show(op); },
      end: () => { off(); if (op) textSwap(h, op); else setTimeout(() => textDlg(null, h)); },
      cancel: off
    };
  },
  ruler: d => {
    const s = cur(), gs = p => S.opt.grid.sn ? gridPt(p) : p;
    let R = S.ruler;
    const i = R ? rulerDots(R).findIndex(p => Math.hypot(p[0] - d[0], p[1] - d[1]) * S.v.z < 22) : -1, same = R && R.t === 'per' && s.r === 'per' && s.c === R.v.length, old = R && JSON.stringify(R);
    const end = () => { saveRuler(); propsUI(); }, cancel = () => { S.ruler = old ? JSON.parse(old) : null; ovDirty = true; syncCmd(); };
    if (i >= 0 || same) { // 調整放好的尺規：拖曳圓點，或拖曳空白處移動整組透視
      const b = JSON.parse(old);
      return { end, cancel, move: p => {
        const x = p[0] - d[0], y = p[1] - d[1];
        if (R.p) { R.p = b.p.map((v, k) => k === i ? gs([v[0] + x, v[1] + y]) : v); [R.x, R.y] = R.p[0]; }
        else if (R.g) { const m = gs([b.x + x, b.y + y]); R.g = b.g.map(v => [v[0] + m[0] - b.x, v[1] + m[1] - b.y]); [R.x, R.y] = m; }
        else if (R.t !== 'per') { [R.x, R.y] = gs([b.x + x, b.y + y]); }
        else { R.v = b.v.map((v, k) => i < 0 || k === i ? gs([v[0] + x, v[1] + y]) : k < 2 && i < 2 ? [v[0], v[1] + y] : v); R.x = b.x; R.y = R.v[0][1]; } // 左右消失點都在視平線上
        ovDirty = true;
      } };
    }
    if (R && R.t === 'crv') { // 按住線條本身拖曳：移動整條
      const P = rulerPath(R), b = JSON.parse(old);
      if (P && pathNear(P, ...d).d * S.v.z < 9) return { end, cancel, move: p => { const x = p[0] - d[0], y = p[1] - d[1], f = a => a.map(v => [v[0] + x, v[1] + y]); if (b.p) R.p = f(b.p); else R.g = f(b.g); R.x = b.x + x; R.y = b.y + y; ovDirty = true; } };
    }
    if (['crv', 'fre', 'box', 'ell'].includes(s.r)) return shapeTool(gs(d), s, gs, old);
    d = gs(d); R = S.ruler = makeRuler(s, d);
    syncCmd();
    return { cancel, move: p => { p = gs(p); if (s.r === 'par') R.a = Math.atan2(p[1] - d[1], p[0] - d[0]); else Object.assign(R, makeRuler(s, p)); ovDirty = true; }, end: () => { end(); if (!old) toast('尺規已放好，換成筆刷就能使用。'); } };
  }
};
/* ---------- 重新編輯文字：新的文字放在原本那筆紀錄的位置，之後做過的移動與變形照樣套用 ---------- */
let textMove = null;
const m3 = (a, b) => [0, 3, 6].flatMap(r => [0, 1, 2].map(k => a[r] * b[k] + a[r + 1] * b[k + 3] + a[r + 2] * b[k + 6]));
function textAt(d) {
  const x = mk(1, 1).ctx, show = l => { for (; l; l = l.up) if (!l.m.v) return false; return true; }, ls = doc.order().reverse().filter(l => !l.m.fo && show(l)), c = layerOf(S.lay);
  if (ls.includes(c)) ls.unshift(c);
  for (const l of ls) for (let i = l.ops.length - 1; i >= 0; i--) {
    const op = l.ops[i];
    if (op.k !== 't' || op.u) continue;
    const [bx, by, w, h] = textLay(x, op).box, mid = [bx + w / 2, by + h / 2];
    let M = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    for (const o of l.ops.slice(i + 1)) {
      if (o.u || !['xf', 'pf', 'ms', 'clr'].includes(o.k) || (o.s && !x.isPointInPath(selPath(o.s), ...matPt(M, ...mid).slice(0, 2), 'evenodd'))) continue;
      if (o.k === 'clr' || o.k === 'ms') { M = null; break; } // 網格變形過的文字已經彎曲，不能再編輯
      const m = o.k === 'pf' ? quadMat(o.r, o.q) : [o.m[0], o.m[2], o.m[4], o.m[1], o.m[3], o.m[5], 0, 0, 1];
      if (m) M = m3(m, M);
    }
    if (!M) continue;
    const q = [[bx, by], [bx + w, by], [bx + w, by + h], [bx, by + h]].map(p => matPt(M, ...p).slice(0, 2));
    if (!inPoly(q, ...d)) continue;
    const a = [0, 1].map(k => clamp(Math.floor(Math.min(...q.map(p => p[k]))), 0, [doc.w, doc.h][k] - 1)), b = [0, 1].map(k => clamp(Math.ceil(Math.max(...q.map(p => p[k]))), a[k] + 1, [doc.w, doc.h][k]));
    if (l.cv.ctx.getImageData(...a, b[0] - a[0], b[1] - a[1]).data.some((v, k) => k % 4 === 3 && v)) return { l, op, M }; // 已經擦光的不算
  }
  return null;
}
function textTo(h, v) { // 畫面上移動 v 之後的定位點
  const p = matPt(h.M, h.op.px, h.op.py), q = matPt(matInv(h.M), p[0] + v[0], p[1] + v[1]);
  return { px: Math.round(q[0] * 10) / 10, py: Math.round(q[1] * 10) / 10 };
}
function textTrial(l, old) { // 即時預覽：把圖層重播到文字之前，換上新的文字，再接著重播後面的紀錄
  const i = l.ops.indexOf(old), k = l.keys.filter(k => k.n <= i).pop(), A = mk(doc.w, doc.h), B = mk(doc.w, doc.h), run = (cv, ops) => { for (const o of ops) if (!o.u) doc.apply({ cv }, o); }, rest = l.ops.slice(i + 1).filter(o => !o.u), d = doc;
  if (k) drawKey(A.ctx, k);
  run(A, l.ops.slice(k ? k.n : 0, i));
  let C = null, op = null, stale = false; // 後面若只是一般筆畫，先畫成一張疊上去就好
  if (rest.every(o => !o.al && o.c !== '' && (o.k === 'f' || o.k === 't' || (o.k === 'b' && !o.b.er && (o.b.k === 'pen' || o.b.k === 'stamp'))))) { C = mk(doc.w, doc.h); run(C, rest); }
  const make = () => { stale = false; B.ctx.clearRect(0, 0, d.w, d.h); B.ctx.drawImage(A, 0, 0); if (String(op.x).trim()) d.apply({ cv: B }, op); if (C) B.ctx.drawImage(C, 0, 0); else if (rest.length <= 40) run(B, rest); };
  return {
    show: o => { op = o; stale = true; doc.over = { l: l.id, draw: (c, r) => { if (stale) make(); blit(c, B, r); } }; doc.touch(); },
    off: () => { if (doc === d) noPreview(); }
  };
}
/* ---------- 物件工具：畫完的線條可以單獨選取，再移動、拉彎、改粗細與顏色 ---------- */
let OB = null; // { l: 圖層, op, M: 之後做過的變形, m: 點到的是對稱的哪一份, ids: 改過的每個版本 }
const okLine = o => o.k === 'b' && !o.u && o.c !== '' && !(o.b && (o.b.er || ['blur', 'smudge', 'liq'].includes(o.b.k)));
function lineMat(l, i, mid) { // 第 i 筆之後的移動與變形合起來的矩陣；被清掉或彎曲過就傳回 null
  let M = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  for (let j = i + 1; j < l.ops.length; j++) {
    const o = l.ops[j];
    if (o.u || !['xf', 'pf', 'ms', 'clr'].includes(o.k) || (o.s && !lineMat.x.isPointInPath(selPath(o.s), ...matPt(M, ...mid).slice(0, 2), 'evenodd'))) continue;
    if (o.k === 'clr' || o.k === 'ms') return null;
    const m = o.k === 'pf' ? quadMat(o.r, o.q) : [o.m[0], o.m[2], o.m[4], o.m[1], o.m[3], o.m[5], 0, 0, 1];
    if (m) M = m3(m, M);
  }
  return M;
}
const affine = m => [m[0], m[2], m[4], m[1], m[3], m[5], 0, 0, 1];
function lineAt(l, d) { // 這個位置的線條，由最可能的排到最不可能的
  const R = Math.max(1, 6 / S.v.z), x = Math.floor(d[0] - R), y = Math.floor(d[1] - R), n = Math.ceil(R * 2) + 1, out = [];
  lineMat.x = lineMat.x || mk(1, 1).ctx;
  if (l.pend) doc.build(l);
  if (!l.cv.ctx.getImageData(x, y, n, n).data.some((v, k) => k % 4 === 3 && v > 8)) return out; // 已經擦掉的地方
  for (let i = l.ops.length - 1; i >= 0; i--) {
    const op = l.ops[i];
    if (!okLine(op)) continue;
    const p = opPoints(op), mid = Math.floor(p.length / 6) * 3, b = normBrush(op.b), rad = b.sz * (b.k === 'pen' ? .5 : .5 + b.sc);
    const M = lineMat(l, i, [p[mid] / 4, p[mid + 1] / 4]);
    if (!M) continue;
    if (!op._bb) { const q = new Rect(); for (let k = 0; k + 2 < p.length; k += 3) q.add(p[k] / 4, p[k + 1] / 4, 0); op._bb = q; }
    const seen = op.vr ? obSeen(op).flatMap(q => [q[0] * 4, q[1] * 4, 0]) : p;
    for (const m of symMats(op.y) || [[1, 0, 0, 1, 0, 0]]) {
      const A = m3(M, affine(m)), q = matPt(matInv(A), ...d), e = matPt(A, q[0] + 1, q[1]), z = Math.max(.05, Math.hypot(e[0] - d[0], e[1] - d[1])), r = R / z, g = Math.max(r, rad), B = op._bb;
      if (!(q[0] > B.a - g && q[0] < B.c + g && q[1] > B.b - g && q[1] < B.d + g)) continue;
      let best = 1e9;
      for (let k = 0; k + 2 < seen.length; k += 3) { const a = k ? k - 3 : 0, t = segT(seen[a] / 4, seen[a + 1] / 4, seen[k] / 4, seen[k + 1] / 4, q[0], q[1]); best = Math.min(best, t[1]); }
      if (best <= g) { out.push({ l, op, M, m: A, f: best <= r ? 0 : 1 }); break; }
    }
  }
  return out.sort((a, b) => a.f - b.f);
}
function segT(ax, ay, bx, by, x, y) { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? clamp(((x - ax) * dx + (y - ay) * dy) / L, 0, 1) : 0; return [t, Math.hypot(ax + dx * t - x, ay + dy * t - y)]; }
function obSet(o) { const same = OB && o && OB.op === o.op; OB = o; ovDirty = true; if (!same && S.tool === 'obj') propsUI(); }
function obSync() { // 復原、重做或圖層有變動後，改指向目前有效的版本
  if (!OB) return;
  const l = doc.layers.get(OB.l.id), on = l && l === OB.l && !l.m.del && S.lay === l.id && OB.ids.map(i => doc.known.get(i)).reverse().find(o => o && !o.u && l.ops.includes(o));
  if (!on) { obSet(null); return; }
  const p = opPoints(on), mid = Math.floor(p.length / 6) * 3, M = lineMat(l, l.ops.indexOf(on), [p[mid] / 4, p[mid + 1] / 4]);
  if (!M) { obSet(null); return; }
  const moved = on !== OB.op;
  OB.op = on; OB.rev = l.rev; OB.m = m3(m3(M, matInv(OB.M)), OB.m); OB.M = M; ovDirty = true;
  if (moved && S.tool === 'obj') propsUI();
}
function obPick(h) { if (S.lay !== h.l.id) selectLayer(h.l); obSet({ ...h, ids: [h.op.i], rev: h.l.rev }); }
function obCurve(op) { // 筆劃實際走過的曲線，點距不超過 3 像素。傳回 [x, y, 筆壓]…
  const p = opPoints(op), q = [];
  for (let i = 0; i + 2 < p.length; i += 3) q.push([p[i] / 4, p[i + 1] / 4, p[i + 2] / 255]);
  if (q.length < 2) return q;
  const o = [q[0]], put = (a, c, b) => { const n = Math.max(1, Math.ceil((Math.hypot(a[0] - c[0], a[1] - c[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) / 3)); for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; o.push([0, 1, 2].map(k => u * u * a[k] + 2 * u * t * c[k] + t * t * b[k])); } }, half = (a, b) => a.map((v, k) => (v + b[k]) / 2);
  if (op.sh) { for (let i = 1; i < q.length; i++) put(q[i - 1], half(q[i - 1], q[i]), q[i]); return o; }
  let m = q[0];
  for (let i = 1; i < q.length; i++) { const n = half(q[i - 1], q[i]); put(m, q[i - 1], n); m = n; }
  put(m, half(m, q[q.length - 1]), q[q.length - 1]);
  return o;
}
function obTry(l, old) { // 拖曳中的預覽。筆劃很多的圖層：先畫在最上面，放開後才排回原本的順序
  const i = l.ops.indexOf(old), d = doc;
  if (l.ops.length > 40) {
    const A = mk(d.w, d.h), B = mk(d.w, d.h), R = d.reach(old);
    A.ctx.drawImage(l.cv, 0, 0);
    if (R && d.region(l, A.ctx, R, i, old)) {
      let op = null, stale = false;
      return {
        show: o => { op = o; stale = true; d.over = { l: l.id, draw: (c, r) => { if (stale) { stale = false; B.ctx.clearRect(0, 0, d.w, d.h); B.ctx.drawImage(A, 0, 0); d.apply({ cv: B }, op); } blit(c, B, r); } }; d.touch(); },
        off: () => { if (doc === d) noPreview(); }
      };
    }
  }
  return textTrial(l, old);
}
function obSeen(op) { // 看得到的那一段
  if (!op.vr) return obCurve(op);
  const t = strokeTrace(op), o = [];
  for (let i = 0; i < t.length; i += 4) if (t[i + 3] >= op.vr[0] / 4 && t[i + 3] <= op.vr[1] / 4) o.push([t[i], t[i + 1], t[i + 2]]);
  return o.length ? o : [[t[0], t[1], t[2]]];
}
function obSwap(op) { // 換成修改後的線條，留在原本的順序
  const old = OB.op, n = bareOp(op), st = [];
  if (JSON.stringify(n) === JSON.stringify(bareOp(old))) return;
  delete n.v; delete n.u;
  Object.assign(n, { i: opId(), t: old.t, sd: old.sd || old.i });
  doc.batch(() => { setU(old.i, 1); st.push({ un: old.i }); commit(n, st); });
  pushUndo(st); OB.ids.push(n.i); obSync();
}
function obDel() { if (!OB || lockedIn([OB.l])) return; const i = OB.op.i; setU(i, 1); pushUndo([{ un: i }]); changed(); obSet(null); }
function obDup() {
  if (!OB || lockedIn([OB.l])) return;
  const o = OB.op, h = OB, n = bareOp(obMove(o, [16, 16]));
  delete n.v; delete n.u;
  Object.assign(n, { i: opId(), t: o.t, sd: o.sd || o.i });
  commit(n); obSet({ ...h, op: doc.known.get(n.i), ids: [n.i] }); obSync();
}
const obShift = (p, v) => p.map((q, k) => k % 3 === 2 ? q : q + Math.round(v[k % 3] * 4));
function obMove(op, v) { // v：以線條自己的座標計算的位移；選擇範圍裁切的形狀跟著走
  const o = { ...op, p: enc(obShift(opPoints(op), v), 3) };
  for (const k in o) if (k[0] === '_') delete o[k];
  if (o.s) o.s = o.s.map(s => encPoly(polyOf(s).map(p => [p[0] + v[0], p[1] + v[1]])));
  return o;
}
function obPull(op, a) { // 拉動線條：抓住的地方跟著走，離得越遠影響越小
  const c = obCurve(op), O = S.opt.pu;
  let g = 0, best = 1e9;
  const s = [0];
  for (let i = 1; i < c.length; i++) s.push(s[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]));
  const L = s[s.length - 1], va = op.vr ? op.vr[0] / 4 : 0, vb = op.vr ? Math.min(L, op.vr[1] / 4) : L;
  c.forEach((p, i) => { if (s[i] < va - 3 || s[i] > vb + 3) return; const e = Math.hypot(p[0] - a[0], p[1] - a[1]); if (e < best) { best = e; g = i; } });
  const z = c[c.length - 1], ring = !op.vr && c.length > 3 && Math.hypot(c[0][0] - z[0], c[0][1] - z[1]) < .5, near = Math.max(4, 12 / S.v.z), R = Math.max(near, O.r), ends = O.f && !ring;
  const w = s.map((v, i) => {
    let e = Math.abs(v - s[g]);
    if (ring) e = Math.min(e, L - e);
    if (e >= R) return 0;
    let k = (1 - (e / R) ** 2) ** 2;
    if (ends) for (const [from, me] of [[s[g] - va, v - va], [vb - s[g], vb - v]]) if (from > near && from < R) { const t = clamp(me / from, 0, 1); k = Math.min(k, t * t * (3 - 2 * t)); } // 抓的不是端點，端點就不動
    return k;
  });
  return v => { const o = { ...op, p: enc(c.flatMap((p, i) => q4([p[0] + v[0] * w[i], p[1] + v[1] * w[i], p[2]])), 3) }; for (const k in o) if (k[0] === '_') delete o[k]; if (o.vr) o.vr = obRange(c, s, o, w, v); return o; };
}
function obRange(c, s, o, w, v) { // 線被拉長或縮短後，換算成新的起訖長度
  const n = [0], q = c.map((p, i) => [p[0] + v[0] * w[i], p[1] + v[1] * w[i]]);
  for (let i = 1; i < q.length; i++) n.push(n[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
  const L = s[s.length - 1], t = strokeTrace(o), k = t[t.length - 1] / (n[n.length - 1] || 1);
  const at = x => { if (x <= 0 || x >= L) return x; let i = 1; while (s[i] < x) i++; return (n[i - 1] + (n[i] - n[i - 1]) * (x - s[i - 1]) / (s[i] - s[i - 1] || 1)) * k; };
  const r = [Math.round(at(o.vr[0] / 4) * 4), o.vr[1] / 4 >= L ? VEND : Math.round(at(o.vr[1] / 4) * 4)];
  return r[0] < r[1] ? r : o.vr;
}
/* ---------- 向量橡皮擦：把一筆一筆的線，擦到與其他線的交點 ---------- */
let VE = null;
const VEND = 4e6; // 「到結尾」
function veLines(l) { // 圖層上看得見的每一條線（對稱的每一份各算一條）
  const out = [], ops = l.ops;
  let last = -1;
  ops.forEach((o, i) => { if (!o.u && ['xf', 'pf', 'ms', 'clr'].includes(o.k)) last = i; });
  lineMat.x = lineMat.x || mk(1, 1).ctx;
  ops.forEach((op, i) => {
    if (!okLine(op)) return;
    const p = opPoints(op), mid = Math.floor(p.length / 6) * 3, M = i > last ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : lineMat(l, i, [p[mid] / 4, p[mid + 1] / 4]);
    if (!M) return;
    if (!op._bb) { const q = new Rect(); for (let k = 0; k + 2 < p.length; k += 3) q.add(p[k] / 4, p[k + 1] / 4, 0); op._bb = q; }
    const B = op._bb, b = normBrush(op.b), ms = symMats(op.y), idx = ms && Array.isArray(op.y.q) ? [...op.y.q].sort((a, b) => a - b) : null;
    (ms || [[1, 0, 0, 1, 0, 0]]).forEach((m, j) => {
      const A = m3(M, affine(m)), bb = new Rect(), z = Math.sqrt(Math.abs(A[0] * A[4] - A[1] * A[3])) || 1, w = b.sz * z * (b.k === 'pen' ? 1 : 1 + b.sc * 2);
      for (const q of [[B.a, B.b], [B.c, B.b], [B.a, B.d], [B.c, B.d]]) bb.add(...matPt(A, ...q).slice(0, 2), w / 2);
      out.push({ op, j: idx ? idx[j] : j, sym: !!ms, A, bb, w, b, vr: op.vr ? [op.vr[0] / 4, op.vr[1] / 4] : [0, VEND / 4], cuts: [] });
    });
  });
  return out;
}
function vePath(L) { // 換算到畫面上位置的路徑 [x, y, 線寬, 長度]…，只含看得到的部分
  if (L.t) return L.t;
  const t = strokeTrace(L.op), o = [], b = L.b;
  for (let i = 0; i < t.length; i += 4) {
    if (t[i + 3] < L.vr[0] - .01 || t[i + 3] > L.vr[1] + .01) continue;
    const q = matPt(L.A, t[i], t[i + 1]);
    o.push(q[0], q[1], L.w * (1 - b.ps + b.ps * t[i + 2]), t[i + 3]);
  }
  L.end = t[t.length - 1];
  L.ring = L.vr[0] <= 0 && L.vr[1] >= L.end && L.end > 12 && Math.hypot(t[0] - t[t.length - 4], t[1] - t[t.length - 3]) < 1;
  return L.t = Float32Array.from(o);
}
const overlap = (p, q) => p.a <= q.c && q.a <= p.c && p.b <= q.d && q.b <= p.d;
function veCross(L, V) { // 這條線與其他線（以及自己）相交處的長度
  if (L.xs) return L.xs;
  const t = vePath(L), n = t.length / 4, C = 16, grid = new Map(), xs = [], ink = (x, y) => veInk(V, x, y);
  const cells = (ax, ay, bx, by, f) => { for (let x = Math.floor(Math.min(ax, bx) / C); x <= Math.floor(Math.max(ax, bx) / C); x++) for (let y = Math.floor(Math.min(ay, by) / C); y <= Math.floor(Math.max(ay, by) / C); y++) f(x * 65536 + y); };
  for (let i = 1; i < n; i++) { const a = i * 4 - 4, b = i * 4; cells(t[a], t[a + 1], t[b], t[b + 1], k => { const g = grid.get(k); if (g) g.push(i); else grid.set(k, [i]); }); }
  const a0 = t[3], a1 = t[t.length - 1];
  for (const o of V.lines) {
    if (!overlap(L.bb, o.bb)) continue;
    const q = vePath(o), m = q.length / 4, self = o === L;
    for (let j = 1; j < m; j++) {
      const c = j * 4 - 4, e = j * 4;
      cells(q[c], q[c + 1], q[e], q[e + 1], k => {
        const g = grid.get(k);
        if (g) for (const i of g) {
          const a = i * 4 - 4, b = i * 4;
          if (self) { const gap = Math.abs(t[b + 3] - q[e + 3]); if (gap < Math.max(10, L.w * 1.5) || (L.ring && gap > L.end - 10)) continue; }
          const rx = t[b] - t[a], ry = t[b + 1] - t[a + 1], sx = q[e] - q[c], sy = q[e + 1] - q[c + 1], D = rx * sy - ry * sx;
          if (!D) continue;
          const dx = q[c] - t[a], dy = q[c + 1] - t[a + 1], u = (dx * sy - dy * sx) / D, v = (dx * ry - dy * rx) / D;
          if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && ink(t[a] + rx * u, t[a + 1] + ry * u)) xs.push(t[a + 3] + (t[b + 3] - t[a + 3]) * u);
        }
      });
    }
    if (!self && m) for (const e of [0, (m - 1) * 4]) { // 另一條線剛好停在這條線上，也算交點
      const h = veNear(t, q[e], q[e + 1]);
      if (h.d <= (h.w + q[e + 2]) / 2 && h.s - a0 > h.w && a1 - h.s > h.w && ink(h.x, h.y)) xs.push(h.s);
    }
  }
  return L.xs = xs.sort((a, b) => a - b);
}
function veNear(t, x, y) { // 路徑上離這一點最近的地方
  let d = 1e9, s = 0, w = 0, X = 0, Y = 0;
  if (t.length === 4) return { d: Math.hypot(t[0] - x, t[1] - y), s: t[3], w: t[2], x: t[0], y: t[1] };
  for (let i = 4; i < t.length; i += 4) {
    const dx = t[i] - t[i - 4], dy = t[i + 1] - t[i - 3], L = dx * dx + dy * dy, k = L ? clamp(((x - t[i - 4]) * dx + (y - t[i - 3]) * dy) / L, 0, 1) : 0, px = t[i - 4] + dx * k, py = t[i - 3] + dy * k, e = Math.hypot(px - x, py - y);
    if (e < d) { d = e; s = t[i - 1] + (t[i + 3] - t[i - 1]) * k; w = t[i + 2]; X = px; Y = py; }
  }
  return { d, s, w, x: X, y: Y };
}
function veInk(V, x, y, r = 1) { // 那裡還看得到墨水嗎（可能已經被一般橡皮擦擦掉）
  if (!V.px) V.px = V.l.cv.ctx.getImageData(0, 0, doc.w, doc.h).data;
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) return true;
  for (let j = Math.max(0, y - r); j <= Math.min(doc.h - 1, y + r); j++) for (let i = Math.max(0, x - r); i <= Math.min(doc.w - 1, x + r); i++) if (V.px[(j * doc.w + i) * 4 + 3] > 8) return true;
  return false;
}
const veGone = (L, s) => L.cuts.some(c => s >= c[0] && s <= c[1]);
function veTouch(V, x, y) { // 橡皮擦中心經過的一點
  if (S.sel && !lineMat.x.isPointInPath(selPath(S.sel), x, y, 'evenodd')) return;
  const r = V.r, mode = S.opt.vm, hit = [], box = new Rect(); box.add(x, y, r);
  V.any = V.any || veInk(V, x, y);
  for (const L of V.lines) {
    if (!overlap(L.bb, box)) continue;
    const t = vePath(L);
    if (!t.length) continue;
    if (mode === 1) { // 只擦碰到的部分
      if (t.length === 4) { if (Math.hypot(t[0] - x, t[1] - y) <= r + t[2] / 2) L.cuts = [L.vr]; continue; }
      let a = -1, b = -1;
      const put = () => { if (a < 0) return; const c = [a <= t[3] + .6 ? L.vr[0] : a, b >= t[t.length - 1] - .6 ? L.vr[1] : b]; L.cuts = L.cuts.filter(k => { if (k[0] > c[1] || k[1] < c[0]) return true; c[0] = Math.min(c[0], k[0]); c[1] = Math.max(c[1], k[1]); return false; }); L.cuts.push(c); a = -1; };
      for (let i = 0; i < t.length; i += 4) if (Math.hypot(t[i] - x, t[i + 1] - y) <= r + t[i + 2] / 2) { if (a < 0) a = t[i + 3]; b = t[i + 3]; } else put();
      put();
      continue;
    }
    const h = veNear(t, x, y);
    if (h.d <= r + h.w / 2 && !veGone(L, h.s) && veInk(V, h.x, h.y, L.b.k === 'pen' ? 1 : Math.ceil(h.w / 2))) hit.push({ L, h });
  }
  hit.sort((a, b) => (a.h.d - a.h.w / 2) - (b.h.d - b.h.w / 2));
  hit.forEach(({ L, h }, i) => {
    if (i && h.d > h.w / 2 + 1) return; // 中心壓到的線都算；只是靠近的話，挑最近的一條
    if (mode === 2) { L.cuts = [L.vr]; return; }
    const xs = veCross(L, V);
    let a = L.vr[0], b = L.vr[1];
    for (const s of xs) if (s <= h.s) a = s; else { b = s; break; }
    if (L.ring && xs.length && (a === L.vr[0] || b === L.vr[1])) { L.cuts.push([xs[xs.length - 1], L.vr[1]], [L.vr[0], xs[0]]); return; } // 封閉的線：跨過起點繼續算
    L.cuts.push([a, b]);
  });
}
function vecErase(d) {
  const l = can();
  if (!l || lockedIn([l])) return null;
  if (l.pend) doc.build(l);
  const V = VE = { l, lines: veLines(l), r: cur().b.sz / 2 }, rev = l.rev;
  let p = d;
  veTouch(V, ...d); ovDirty = true;
  return {
    fine: true,
    move: q => {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(L / Math.max(2, V.r / 3));
      for (let i = 1; i <= n; i++) veTouch(V, p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n);
      p = q; ovDirty = true;
    },
    end: () => { VE = null; ovDirty = true; if (V.lines.some(L => L.cuts.length)) veDone(V); else if (V.any) toast('這裡沒有可以單獨擦除的線（填色、匯入或合併過的內容），請改用一般的橡皮擦。'); },
    cancel: () => { VE = null; ovDirty = true; }
  };
}
function veDone(V) { // 每條擦過的線，換成剩下的幾段
  const by = new Map(), st = [];
  for (const L of V.lines) if (L.cuts.length && !L.op.u) by.set(L.op, [...(by.get(L.op) || []), L]);
  if (!by.size) return;
  doc.batch(() => {
    for (const [old, hit] of by) {
      const put = x => { const n = { ...bareOp(old), ...x, i: opId(), t: old.t, sd: old.sd || old.i }; delete n.v; delete n.u; if (!n.vr) delete n.vr; commit(n, st); };
      setU(old.i, 1); st.push({ un: old.i });
      if (hit[0].sym) { // 對稱的線：沒碰到的那幾份原樣留下
        const all = Array.isArray(old.y.q) ? old.y.q : symMats(old.y).map((_, i) => i), rest = all.filter(j => !hit.some(L => L.j === j));
        if (rest.length) put({ y: { ...old.y, q: rest } });
      }
      for (const L of hit) {
        const y = L.sym ? { y: { ...old.y, q: [L.j] } } : {};
        let a = L.vr[0];
        vePath(L);
        for (const c of [...L.cuts.sort((p, q) => p[0] - q[0]), [L.vr[1], L.vr[1]]]) {
          if (Math.min(c[0], L.end) - a > .75) put({ ...y, vr: [Math.round(a * 4), c[0] >= L.end ? VEND : Math.round(c[0] * 4)] });
          a = Math.max(a, c[1]);
        }
      }
    }
  });
  pushUndo(st);
}
function drawVe(c) { // 放開後會消失的部分
  c.lineCap = c.lineJoin = 'round'; c.strokeStyle = 'rgba(255,70,90,.85)';
  for (const L of VE.lines) if (L.cuts.length) {
    const t = vePath(L);
    for (const k of L.cuts) {
      let on = false, w = 0, m = 0;
      c.beginPath();
      for (let i = 0; i < t.length; i += 4) { if (t[i + 3] < k[0] || t[i + 3] > k[1]) { on = false; continue; } if (on) c.lineTo(t[i], t[i + 1]); else { c.moveTo(t[i], t[i + 1]); c.lineTo(t[i] + .01, t[i + 1]); } on = true; w += t[i + 2]; m++; }
      c.lineWidth = Math.max(2 / S.v.z, m ? w / m : 1) + 1 / S.v.z; c.stroke();
    }
  }
}
function objTool(d, p) {
  obSync();
  const list = doc.order().reverse().filter(l => { if (l.m.fo || l.m.aj) return false; for (let q = l; q; q = q.up) if (!q.m.v) return false; return true; }), c = list.find(l => l.id === S.lay);
  let hits = c ? lineAt(c, d) : [];
  const was = OB && hits.findIndex(h => h.op === OB.op);
  if (!hits.length) for (const l of list) if (l !== c && (hits = lineAt(l, d)).length) break;
  if (!hits.length) { obSet(null); return null; }
  const again = OB && was >= 0;
  if (!again) obPick(hits[0]); else OB.m = hits[was].m;
  if (lockedIn([OB.l])) return null;
  const inv = matInv(OB.m), a = matPt(inv, ...d), old = OB.op, pull = cur().pu;
  let tr = null, op = null, f = null;
  return {
    move: (q, _, s) => {
      if (!OB || (!tr && Math.hypot(s[0] - p[0], s[1] - p[1]) < 4)) return;
      if (!tr) { tr = obTry(OB.l, old); f = pull ? obPull(old, a) : v => obMove(old, v); }
      const b = matPt(inv, ...q);
      op = f([b[0] - a[0], b[1] - a[1]]); OB.now = op; tr.show(op); ovDirty = true;
    },
    end: () => { if (tr) tr.off(); if (OB) OB.now = null; ovDirty = true; if (op && OB) obSwap(op); else if (again && hits.length > 1) obPick(hits[(was + 1) % hits.length]); }, // 在同一個地方再點一次：換下面那條線
    cancel: () => { if (tr) tr.off(); if (OB) OB.now = null; ovDirty = true; }
  };
}
let obTrial = null;
const obLater = debounce(() => obDone(), 450);
function obEdit(f) { // 調整滑桿：先預覽，停下來才寫入
  if (!OB || lockedIn([OB.l])) return;
  if (!obTrial || obTrial.old !== OB.op) { obTrial = { old: OB.op, doc, op: { ...OB.op, b: { ...OB.op.b } }, tr: obTry(OB.l, OB.op) }; delete obTrial.op._b; delete obTrial.op._ar; }
  f(obTrial.op); delete obTrial.op._b; obTrial.op.b = slimBrush(obTrial.op.b); obTrial.tr.show(obTrial.op); obLater();
}
function obDone() { const t = obTrial; obTrial = null; if (!t || t.doc !== doc) return; t.tr.off(); if (OB && OB.op === t.old) obSwap(t.op); }
function drawOb(c) {
  if (OB.rev !== OB.l.rev || S.lay !== OB.l.id || OB.op.u) { obSync(); if (!OB) return; }
  const q = obSeen(OB.now || OB.op), n = Math.max(1, Math.floor(q.length / 900)), at = p => toScreen(...matPt(OB.m, p[0], p[1]).slice(0, 2));
  c.beginPath(); q.forEach((p, i) => { if (i % n && i < q.length - 1) return; const s = at(p); i ? c.lineTo(...s) : c.moveTo(...s); });
  c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.lineWidth = 3.5; c.stroke(); c.strokeStyle = '#3d7ff0'; c.lineWidth = 1.5; c.stroke();
  for (const p of [q[0], q[q.length - 1]]) { const s = at(p); c.beginPath(); c.arc(s[0], s[1], 4.5, 0, 7); c.fillStyle = '#fff'; c.fill(); c.stroke(); }
}
const textName = x => String(x).trim().split('\n')[0].slice(0, 12) || '文字';
function textSwap({ l, op: old }, op) {
  const n = bareOp(op), st = [], key = o => JSON.stringify(Object.entries(bareOp(o)).sort((a, b) => a[0] < b[0] ? -1 : 1));
  if (key(n) === key(old)) return;
  delete n.v; delete n.u;
  doc.batch(() => { setU(old.i, 1); st.push({ un: old.i }); if (String(op.x).trim()) commit(Object.assign(n, { i: opId(), t: old.t }), st); });
  if (l.m.n === textName(old.x) && textName(op.x) !== l.m.n) editMeta(l.id, { n: textName(op.x) }, st);
  pushUndo(st); changed();
}
function lassoTool(d, done) {
  lasso = [d];
  return { fine: true, move: p => { const l = lasso[lasso.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 1.5 / S.v.z) lasso.push(p); ovDirty = true; }, end: () => { const l = lasso; lasso = null; if (l.length > 4) done(l); else if (S.tool === 'sel' && S.sel) setSel(null); }, cancel: () => { lasso = null; } };
}
function selPen(d, e, del) { // 選取筆：畫過的地方加入（或移出）選擇範圍；綠色＝加入，紅色＝移出
  const k = mk(doc.w, doc.h), x = k.ctx, w = e => Math.max(1, S.opt.spz * (S.opt.spp ? .15 + .85 * pressure(e) : 1));
  let p = d, lw = w(e);
  const ink = new Rect();
  ink.add(d[0], d[1], lw / 2 + 1);
  x.fillStyle = x.strokeStyle = del ? '#e0483e' : '#2fae5b'; x.lineCap = 'round';
  x.beginPath(); x.arc(d[0], d[1], lw / 2, 0, 7); x.fill();
  selInk = k; ovDirty = true;
  return {
    fine: true,
    move: (q, e) => { if (Math.hypot(q[0] - p[0], q[1] - p[1]) < .5) return; lw += (w(e) - lw) * .5; x.lineWidth = lw; x.beginPath(); x.moveTo(...p); x.lineTo(...q); x.stroke(); ink.add(p[0], p[1], lw / 2 + 1); ink.add(q[0], q[1], lw / 2 + 1); p = q; ovDirty = true; },
    end: () => {
      selInk = null; ovDirty = true;
      if (del && !S.sel) return;
      const g = ink.int(doc.w, doc.h), r = (del ? selEdge(S.sel) : S.sel ? selEdge(S.sel).join(ink) : ink).int(doc.w, doc.h);
      if (g.w <= 0 || g.h <= 0 || r.w <= 0 || r.h <= 0) return;
      const m = S.sel ? selPatch(S.sel, r, doc.w, doc.h) : new Uint8Array(r.w * r.h), a = x.getImageData(g.x, g.y, g.w, g.h).data;
      let ch = false;
      for (let b = Math.max(g.y, r.y), e = Math.min(g.y + g.h, r.y + r.h); b < e; b++) for (let c = Math.max(g.x, r.x), z = Math.min(g.x + g.w, r.x + r.w); c < z; c++) {
        const i = (b - r.y) * r.w + c - r.x;
        if (a[((b - g.y) * g.w + c - g.x) * 4 + 3] > 127 && m[i] === (del ? 1 : 0)) { m[i] = del ? 0 : 1; ch = true; }
      }
      if (ch) setSel(trace(m, r.w, r.h, r.x, r.y));
    },
    cancel: () => { selInk = null; ovDirty = true; }
  };
}
/* 選擇範圍加框：pos 0 外側 1 置中 2 內側 */
function borderOp(w, pos) {
  const W = doc.w, H = doc.h, k = mk(W, H), x = k.ctx, o = new Uint8Array(W * H), m = pos === 1 ? null : selMask(S.sel, W, H);
  x.lineWidth = pos === 1 ? w : w * 2; x.lineJoin = 'miter'; x.miterLimit = 3; x.stroke(selPath(S.sel));
  const a = x.getImageData(0, 0, W, H).data;
  for (let i = 0; i < o.length; i++) if (a[i * 4 + 3] > 127 && (!m || m[i] === (pos ? 1 : 0))) o[i] = 1;
  const f = trace(o, W, H);
  if (!f.length) return null;
  const op = mkOp('f', { c: color(), f });
  delete op.s; // 框線可以在選擇範圍之外
  return op;
}
function combine(f, mode) { // 0 新選擇 1 追加 2 刪除 3 交集
  if (!mode || (!S.sel && mode === 1)) { setSel(f); return; }
  if (!S.sel) return;
  const q = selEdge(S.sel), r = (mode === 1 ? selEdge(f, q) : q).int(doc.w, doc.h); // 結果不會超出這塊
  if (r.w <= 0 || r.h <= 0) { setSel(null); return; }
  const a = selPatch(S.sel, r, doc.w, doc.h), b = selPatch(f, r, doc.w, doc.h);
  for (let i = 0; i < a.length; i++) a[i] = mode === 1 ? a[i] | b[i] : mode === 2 ? a[i] & (b[i] ^ 1) : a[i] & b[i];
  setSel(softly(trace(a, r.w, r.h, r.x, r.y)));
}
/* 填色範圍在背景計算，畫面不會停住 */
let areaFx = null, areaJob = null; // areaJob：還沒算完的填色
function areaLine() { if (!areaFx || areaFx.dead) areaFx = new FxLine(); return areaFx; }
const areaFail = e => { console.warn(e); toast('填色範圍計算失敗，請再試一次。'); };
function askArea(m, tr) { const { tol, gap, grow, cont } = S.opt; return areaLine().ask({ t: 'area', W: doc.w, H: doc.h, O: { tol, gap, grow, cont }, ...m }, tr); }
/* 一次填色（可能填好幾塊）。圖層、顏色、選取範圍和先後順序都以按下時為準：還在算時接著畫的線，不會被蓋住，復原的順序也不會亂 */
function areaStep(none) {
  const c = color(), base = mkOp('f', { c, f: [] }), at = S.undo.length, last = S.undo[at - 1], my = opened, st = [];
  let left = 0, ended = false, off = false, big = false;
  const fin = () => {
    if (!ended || left) return;
    if (areaJob === job) areaJob = null;
    if (off || my !== opened) return;
    if (!st.length) { if (none && !big) toast(none, 2200); return; }
    st.n = base.c === '' ? '清除' : '填色';
    const i = S.undo.indexOf(last); // 接在按下時的最後一步後面
    if (i === S.undo.length - 1 || (at && i < 0)) pushUndo(st); else { S.undo.splice(i + 1, 0, st); if (S.undo.length > 300) S.undo.shift(); S.redo = []; syncCmd(); }
    histColor(c);
  };
  const job = {
    ask(m, tr) {
      left++;
      askArea(m, tr).then(r => {
        if (off || my !== opened || !r) return;
        for (const f of r) {
          if (f.reduce((n, s) => n + s.length, 0) > 1.5e6) { if (!big) toast('這個區域太複雜，請提高容許誤差後再試。'); big = true; continue; }
          commit({ ...base, i: opId(), f }, st);
        }
      }).catch(areaFail).then(() => { left--; fin(); });
    },
    get off() { return off || my !== opened; },
    newest: () => S.undo[S.undo.length - 1] === last, // 按下之後沒有再做別的
    end() { ended = true; fin(); },
    cancel() { off = ended = true; if (areaJob === job) areaJob = null; if (my === opened) for (const s of [...st].reverse()) setU(s.op, 1); }
  };
  return areaJob = job;
}
/* 把圈選範圍 r 這塊分段交給背景，段落之間讓畫面和筆先走。read(一段矩形)：傳回那一段的像素 */
let partId = 0;
async function sendMask(job, r, read, m, tr) {
  const id = ++partId;
  try {
    let t0 = performance.now();
    for (let y = r.y; y < r.y + r.h; y += 128) {
      const q = { x: r.x, y, w: r.w, h: Math.min(128, r.y + r.h - y) }, a = read(q);
      job.ask({ k: 'part', id, r: q, a }, [a.buffer]);
      if (performance.now() - t0 > 6) { await breathe(); if (job.off) return; t0 = performance.now(); }
    }
    job.ask({ ...m, id, r }, tr);
  } finally { job.end(); }
}
const pointBox = (p, n) => { const q = new Rect(); for (const v of p) q.add(v[0], v[1], n); return q.int(doc.w, doc.h); };
function encFill(p) {
  const O = S.opt, W = doc.w, H = doc.h, ref = O.encr;
  if (ref && !doc.order().some(k => k.m.rf)) { toast('還沒有參照圖層。請在圖層面板按「參照」按鈕設定線稿圖層。'); return; }
  const r = pointBox(p, 2);
  if (!r.w || !r.h) Object.assign(r, { x: 0, y: 0, w: W, h: H });
  const D = pageImage(ref ? '' : doc.bg, k => ref && !k.m.fo && !inRef(k), !ref, r).data, idx = [], set = { tol: O.tol, gap: O.gap, grow: O.grow }, job = areaStep('圈起來的範圍裡沒有封閉的區域。線條如果有缺口，可以提高「縫隙閉合」。');
  closed(p).forEach((q, i, a) => { if (!i) return; const r = a[i - 1], n = Math.max(1, Math.ceil(Math.hypot(q[0] - r[0], q[1] - r[1]))); for (let j = 0; j < n; j++) { const x = Math.floor(r[0] + (q[0] - r[0]) * j / n), y = Math.floor(r[1] + (q[1] - r[1]) * j / n); if (x >= 0 && y >= 0 && x < W && y < H) idx.push(y * W + x); } });
  if (!idx.length) for (let x = 0; x < W; x++) idx.push(x);
  const x = mk(r.w, 128).ctx, s = selPath([encPoly(p)]);
  sendMask(job, r, q => { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, q.w, 128); x.setTransform(1, 0, 0, 1, -q.x, -q.y); x.fill(s, 'evenodd'); return x.getImageData(0, 0, q.w, q.h).data; },
    { k: 'enc', d: D, idx, O: set }, [D.buffer]).catch(areaFail); // idx：圈線經過最多的顏色就是還沒塗的底色
}
function gapPen(d) { // 塗過的地方裡，把完全包在裡面的漏塗處補滿
  const k = mk(doc.w, doc.h), x = k.ctx, z = S.opt.gsz, l = can();
  const way = [d];
  let p = d;
  x.fillStyle = x.strokeStyle = isColor(color()) ? color() : '#2fae5b'; x.lineCap = 'round'; x.lineWidth = z;
  x.beginPath(); x.arc(d[0], d[1], z / 2, 0, 7); x.fill();
  selInk = k; ovDirty = true;
  const off = () => { selInk = null; ovDirty = true; };
  return {
    fine: true, cancel: off,
    move: q => { if (Math.hypot(q[0] - p[0], q[1] - p[1]) < .5) return; x.beginPath(); x.moveTo(...p); x.lineTo(...q); x.stroke(); p = q; way.push(q); ovDirty = true; },
    end: () => {
      off();
      const W = doc.w, H = doc.h, r = pointBox(way, z / 2 + 2);
      if (!r.w || !r.h) return;
      const D = pageImage(doc.bg, q => q === l).data, A = l.cv.ctx.getImageData(r.x, r.y, r.w, r.h).data, idx = [], job = areaStep('塗過的地方沒有漏塗處。漏塗處要整塊都塗到才會補上。');
      for (let i = 0; i < W * H; i += 37) idx.push(i);
      sendMask(job, r, q => x.getImageData(q.x, q.y, q.w, q.h).data, { k: 'gap', d: D, A, idx, O: { tol: S.opt.tol, gap: 0, grow: S.opt.grow } }, [D.buffer, A.buffer]).catch(areaFail); // idx：其他圖層最常見的顏色＝紙張或底色，線稿不算漏塗
    }
  };
}
const inRef = k => { for (; k; k = k.up) if (k.m.rf) return true; return false; };
function refImage(d, rf) { // 填充與自動選取要參照的畫面
  const x = Math.floor(d[0]), y = Math.floor(d[1]), l = layerOf(S.lay);
  if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) return null;
  if (rf === 'ref' && !doc.order().some(k => k.m.rf)) { toast('還沒有參照圖層。請在圖層面板按「參照」按鈕設定線稿圖層。'); return null; }
  if (rf === 'cur') return l ? l.cv.ctx.getImageData(0, 0, doc.w, doc.h) : null;
  return pageImage(rf === 'ref' ? '' : doc.bg, k => rf === 'ref' && !k.m.fo && !inRef(k), rf === 'all');
}
function pageImage(bg, skip, all, r = { x: 0, y: 0, w: doc.w, h: doc.h }) { // 合成好的整張畫面。沿用暫存畫布，不必每次配置一整張。all：要的就是畫面上的樣子；r：只要這一塊
  if (all && doc.show && !doc.lazy.on && doc.dirty.empty && !doc.over && !doc.active.size && !(gpu && gpu.hold)) return doc.comp.ctx.getImageData(r.x, r.y, r.w, r.h);
  const c = doc.tmp();
  if (bg) { c.ctx.fillStyle = bg; c.ctx.fillRect(0, 0, doc.w, doc.h); }
  doc.paintStack(c.ctx, { x: 0, y: 0, w: doc.w, h: doc.h }, skip);
  const im = c.ctx.getImageData(r.x, r.y, r.w, r.h);
  doc.release(c);
  return im;
}

/* ---------- 變形 ---------- */
function contentRect(c, r) { // r 這塊裡有內容的範圍。從四邊往內讀，碰到內容就停，不必讀整張
  const S = 64, hit = (x, y, w, h, scan) => scan(new Uint32Array(c.ctx.getImageData(x, y, w, h).data.buffer), w);
  const top = (d, w) => { for (let i = 0; i < d.length; i++) if (d[i] >>> 24) return Math.floor(i / w); return -1; }, low = (d, w) => { for (let i = d.length - 1; i >= 0; i--) if (d[i] >>> 24) return Math.floor(i / w); return -1; };
  const left = (d, w) => { let m = w; for (let o = 0; o < d.length && m; o += w) for (let x = 0; x < m; x++) if (d[o + x] >>> 24) m = x; return m < w ? m : -1; }, right = (d, w) => { let m = -1; for (let o = 0; o < d.length && m < w - 1; o += w) for (let x = w - 1; x > m; x--) if (d[o + x] >>> 24) m = x; return m; };
  let x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h, k = -1;
  if (r.w <= 0 || r.h <= 0) return null;
  while (y0 < y1) { const n = Math.min(S, y1 - y0); k = hit(x0, y0, r.w, n, top); if (k >= 0) { y0 += k; break; } y0 += n; }
  if (k < 0) return null;
  for (;;) { const n = Math.min(S, y1 - y0); k = hit(x0, y1 - n, r.w, n, low); if (k >= 0) { y1 += k + 1 - n; break; } y1 -= n; }
  for (;;) { const n = Math.min(S, x1 - x0); k = hit(x0, y0, n, y1 - y0, left); if (k >= 0) { x0 += k; break; } x0 += n; }
  for (;;) { const n = Math.min(S, x1 - x0); k = hit(x1 - n, y0, n, y1 - y0, right); if (k >= 0) { x1 += k + 1 - n; break; } x1 -= n; }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function bounds(c, sel, box) { // 圖層（選取範圍內）有內容的範圍，cut 是那些內容。box：圖層記著的外框
  const w = doc.w, H = doc.h, full = { x: 0, y: 0, w, h: H };
  let r = box ? box.empty ? null : box.int(w, H) : full, cut = c;
  if (r && sel) {
    const m = sel.f ? softMask(sel, sel.f, w, H) : null, q = m ? meet(full, { x: m.x, y: m.y, w: m.cv.width, h: m.cv.height }) : selEdge(sel).int(w, H);
    r = q && meet(r, q);
    if (!r || r.w <= 0 || r.h <= 0) return null;
    cut = mk(w, H);
    if (!m) cut.ctx.clip(selPath(sel), 'evenodd');
    blit(cut.ctx, c, r);
    if (m) softKeep(cut.ctx, m, r);
  }
  const b = r && contentRect(cut, r);
  return b && { ...b, cut };
}
/* 圖層多選：目前圖層以外另外勾選的圖層。只在目前圖層沒換掉時有效 */
const multi = () => S.ms && S.msOf === S.lay ? [...S.ms].filter(id => id !== S.lay && layerOf(id)) : [];
function setMulti(ids) { S.ms = new Set(ids); S.msOf = S.lay; layersUI(); }
function pickMulti(id, range) { // range：畫面上由上而下的圖層，Shift 點選時選取整段
  const ms = multi();
  S.mk = false;
  if (range) { const i = range.indexOf(S.lay), j = range.indexOf(id); setMulti(i < 0 || j < 0 ? [id] : range.slice(Math.min(i, j), Math.max(i, j) + 1)); }
  else if (id !== S.lay) setMulti(ms.includes(id) ? ms.filter(k => k !== id) : [...ms, id]);
  else if (ms.length) { S.lay = ms[0]; setMulti(ms.slice(1)); }
}
function picked() { // 選到的圖層，由下到上；上層資料夾也被選到的就不重複列出
  const ids = new Set([S.lay, ...multi()]);
  doc.tree();
  return doc.order().filter(l => { if (!ids.has(l.id)) return false; for (let p = l.up; p; p = p.up) if (ids.has(p.id)) return false; return true; });
}
function lockedIn(ls) {
  for (const l of ls) for (let p = l; p; p = p.up) if (p.m.lk) { toast('「' + p.m.n + '」已鎖定。'); return true; }
  return false;
}
function xfTargets() { // 要一起變形的圖層與蒙版
  if (editMask() || (!multi().length && !layerOf(S.lay).m.fo)) { const l = can(); return l && (l.mask && !l.m.mo ? [l, l.mask] : [l]); }
  const ls = picked().flatMap(l => l.m.fo ? [l, ...inside(l.id)] : [l]);
  return doc.loading || lockedIn(ls) ? null : ls.flatMap(l => [l.m.fo ? null : l, l.mask]).filter(Boolean);
}
function startTransform(box) {
  if (doc.busy) return afterFx(() => startTransform(box));
  if (PL) plEnd(false);
  if (T) return false;
  const ls = xfTargets();
  if (!ls) return false;
  const ps = ls.map(l => ({ l, b: bounds(l.cv, S.sel, l.box) })).filter(p => p.b), main = ps.filter(p => !p.l.m.mo || ls.length === 1);
  if (!main.length) { toast(ls.length > 2 ? '選到的圖層沒有內容。' : '這個圖層（或選取範圍）沒有內容。'); return false; }
  const parts = ps.map(({ l, b }) => { // 不動的部分 + 變形中的部分
    let base = null;
    if (S.sel) { base = mk(doc.w, doc.h); const x = base.ctx; x.drawImage(l.cv, 0, 0); if (S.sel.f) softKeep(x, softMask(S.sel, S.sel.f, doc.w, doc.h), { x: 0, y: 0, w: doc.w, h: doc.h }, true); else { x.globalCompositeOperation = 'destination-out'; x.fill(selPath(S.sel), 'evenodd'); } }
    const cut = S.sel ? b.cut : l.cv; // 沒有選取範圍就直接用原圖層，圖層多時才不會佔用大量記憶體
    b.cut = null;
    let src = null, wc = null, wv = -1, up = null; // 自由變形的預覽：形狀改變時才重算
    return { l: l.id, base, cut: cut === l.cv ? null : cut, still: cv => { up = cv; wv = T.ver; }, draw: (c, r, X = T) => { // X：按確定後還沒算完時，用當時的形狀；still：用顯示卡算好的，真的要重畫時才搬回來
      if (base) blit(c, base, r);
      if (X.q || X.g) {
        if (wv !== X.ver) { src = src || warpSrc(cut); if (wc) wc.ctx.clearRect(0, 0, doc.w, doc.h); else wc = mk(doc.w, doc.h); if (X.g) meshTo(wc, src, rectOf(X.b), X.gn, X.g, X.fast, l.m.mo && !base); else warpTo(wc, src, rectOf(X.b), X.q, X.fast); wv = X.ver; }
        if (up) { wc = mk(doc.w, doc.h); wc.ctx.putImageData(up.ctx.getImageData(0, 0, doc.w, doc.h), 0, 0); up = null; } // 要用讀像素的方式搬。用 drawImage 的話，畫到的畫布（連同合成畫面）會從此改由顯示卡運算，進位就和別處不同
        blit(c, wc, r); return;
      }
      c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip(); c.transform(...tmat()); c.drawImage(cut, 0, 0); c.restore(); } };
  });
  const around = ps => { const x = Math.min(...ps.map(p => p.b.x)), y = Math.min(...ps.map(p => p.b.y)); return { x, y, w: Math.max(...ps.map(p => p.b.x + p.b.w)) - x, h: Math.max(...ps.map(p => p.b.y + p.b.h)) - y }; }, b = around(main);
  T = { ids: ps.map(p => p.l.id), b, all: around(ps), box, tx: 0, ty: 0, sx: 1, sy: 1, r: 0, q: null, g: null, gn: null, hs: [], ver: 0, fast: false };
  doc.over = { ...parts[0], also: parts.slice(1) };
  const upd = p => { Object.assign(T, p); xfTouch(); }, step = f => () => { T.hs.push(xfSnap()); f(); xfBar(); };
  doc.touch(); xfTouch();
  if (box) {
    $('#tbar').hidden = false;
    $('#tbar').replaceChildren(h('button.pri', { onclick: () => endTransform(true) }, '確定'), h('button', { onclick: () => endTransform(false) }, '取消'), h('button', { onclick: step(() => T.g ? meshMap((x, y, cx) => [cx * 2 - x, y]) : T.q ? quadSet([2, 3, 0, 1, 6, 7, 4, 5].map(i => T.q[i])) : upd({ sx: -T.sx })) }, '左右反轉'), h('button', { onclick: step(() => T.g ? meshMap((x, y, cx, cy) => [x, cy * 2 - y]) : T.q ? quadSet([6, 7, 4, 5, 2, 3, 0, 1].map(i => T.q[i])) : upd({ sy: -T.sy })) }, '上下反轉'), h('button', { onclick: step(() => T.g ? meshMap((x, y, cx, cy) => [cx - y + cy, cy + x - cx]) : T.q ? quadSet(quadTurn(T.q, Math.PI / 2)) : upd({ r: T.r + Math.PI / 2 })) }, '旋轉 90°'),
      h('button.fq', { title: '個別拖曳四個角，做出透視效果', onclick: step(() => { T.g = null; freeQuad(!T.q); }) }, '自由變形'),
      h('button.ms', { title: '拖曳網格上的點，做出彎曲的形狀', onclick: step(() => meshOn(!T.g)) }, '網格變形'),
      h('select.mn', { 'aria-label': '網格的格數', title: '網格的格數', onchange: e => { T.hs.push(xfSnap()); meshDiv(+e.target.value); e.target.blur(); } }, [2, 3, 4, 5, 6, 8].map(n => h('option', { value: n }, n + ' × ' + n))));
    if (box === 'free') freeQuad(true); else if (box === 'mesh') meshOn(true);
    xfBar();
  }
  return true;
}
const xfSnap = () => { const { tx, ty, sx, sy, r, q, g, gn } = T; return { tx, ty, sx, sy, r, q, g, gn }; };
function xfBar() {
  const b = $('#tbar');
  if (!T || !T.box || !b.querySelector('.ms')) return;
  b.querySelector('.fq').classList.toggle('on', !!T.q); b.querySelector('.ms').classList.toggle('on', !!T.g);
  const s = b.querySelector('.mn'); s.hidden = !T.g; if (T.g) s.value = T.gn[0];
}
/* 網格變形：T.g 為格點座標（由左上逐列排列），T.gn 為 [橫格數, 直格數] */
function meshSet(g) { T.g = g.map(v => Math.round(clamp(v, -9e4, 9e4) * 100) / 100); xfTouch(); }
function meshGrid(n, f) { const { x, y, w, h: H } = T.b, o = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) o.push(...f(x + w * i / n, y + H * j / n)); return o; }
function meshOn(on) { // 從目前的變形結果接著拉網格
  if (on) {
    const m = tmat(), k = T.q && quadMat(rectOf(T.b), T.q), g = meshGrid(3, (a, b) => k ? matPt(k, a, b).slice(0, 2) : [m[0] * a + m[2] * b + m[4], m[1] * a + m[3] * b + m[5]]);
    T.q = null; T.gn = [3, 3]; meshSet(g);
  } else { T.g = null; doc.touch(); xfTouch(); }
}
function meshDiv(n) { const g = T.g, gn = T.gn, r = rectOf(T.b), o = meshGrid(n, (x, y) => meshPt(r, gn, g, x, y)); T.gn = [n, n]; meshSet(o); }
function meshBox(g) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < g.length; i += 2) { a = Math.min(a, g[i]); c = Math.max(c, g[i]); b = Math.min(b, g[i + 1]); d = Math.max(d, g[i + 1]); } return [a, b, c, d]; }
function meshMap(f) { const [a, b, c, d] = meshBox(T.g), o = []; for (let i = 0; i < T.g.length; i += 2) o.push(...f(T.g[i], T.g[i + 1], (a + c) / 2, (b + d) / 2)); meshSet(o); }
function meshDots() { const o = []; for (let i = 0; i < T.g.length; i += 2) o.push(toScreen(T.g[i], T.g[i + 1])); return o; }
function drawMesh(c) {
  const [nx, ny] = T.gn, k = 8, line = (n, f) => { for (let i = 0; i <= n * k; i++) { const p = toScreen(...f(i / k)); i ? c.lineTo(...p) : c.moveTo(...p); } };
  c.beginPath();
  for (let j = 0; j <= ny; j++) { const b = meshW(j, ny); line(nx, s => meshAt(T.g, nx, ny, meshW(s, nx), b)); }
  for (let i = 0; i <= nx; i++) { const a = meshW(i, nx); line(ny, s => meshAt(T.g, nx, ny, a, meshW(s, ny))); }
  c.strokeStyle = '#ffffffb0'; c.lineWidth = 3; c.stroke(); c.strokeStyle = '#5b8fe0'; c.lineWidth = 1.25; c.stroke();
  for (const p of meshDots()) { c.beginPath(); c.arc(p[0], p[1], 5, 0, 7); c.fillStyle = '#fff'; c.fill(); c.stroke(); }
}
function dragMesh(p, d0) {
  let i = -1, best = 18;
  meshDots().forEach((q, k) => { const e = Math.hypot(q[0] - p[0], q[1] - p[1]); if (e < best) { best = e; i = k; } });
  const g0 = T.g, fin = () => { if (T) { T.fast = false; xfTouch(); } };
  T.fast = T.b.w * T.b.h * T.ids.length > 2e5;
  return { end: fin, cancel: fin, move: (d, e) => { // 拖曳格點改變形狀，拖曳其他地方移動整體
    if (!T) return;
    let x = d[0] - d0[0], y = d[1] - d0[1];
    if (e && e.shiftKey) { if (Math.abs(x) > Math.abs(y)) y = 0; else x = 0; }
    meshSet(g0.map((v, k) => i < 0 || k >> 1 === i ? v + (k & 1 ? y : x) : v));
  } };
}
/* 自由變形、網格變形結束：傳回每個圖層算好之前先留著的預覽。取消就傳回 null */
function leaveBent(ok) {
  const X = T, old = doc.over, sure = ok && old && X.ver;
  if (sure && gpu && gpu.hold === 'xf' && gpu.ready && gpu.gl && gpu.at === doc.vers && !old.also.length) { const k = gpu.on(() => mk(doc.w, doc.h)); k.ctx.drawImage(gpu.bentCv(), 0, 0); old.still(k); }
  T = null; doc.over = null; $('#tbar').hidden = true; ovDirty = true;
  if (!sure) { doc.touch(); return null; }
  return [old, ...old.also].map(o => ({ l: o.l, draw: (c, r) => o.draw(c, r, X) }));
}
function keepBent(ids) { // 全部圖層都留著預覽：畫面沒有變，不必重畫
  if (!ids.every(l => { const w = layerOf(l).wait; return w && w.show; })) doc.touch();
  else if (gpu && gpu.hold === 'xf') gpu.last = true;
}
function endMesh(ok) {
  const { ids, g, gn } = T, r = rectOf(T.b), same = meshGrid(gn[0], (x, y) => [x, y]).every((v, i) => Math.abs(v - g[i]) < .02), at = (x, y) => meshPt(r, gn, g, x, y), hold = leaveBent(ok && !same);
  if (!hold) return;
  const op = mkOp('ms', { r, mn: gn, mp: g }), st = [];
  ids.forEach((l, i) => commit({ ...op, ...(i ? { i: opId(), t: tick() } : {}), l, ...(layerOf(l).m.mo && !S.sel ? { kp: 1 } : {}), _show: hold.find(h => h.l === l) }, st));
  keepBent(ids);
  movePanels(ids, p => at(...p), st);
  if (S.sel) { // 選取範圍的邊也跟著彎
    const sb = S.sel.map(s => { const a = polyOf(s), o = []; a.forEach((p, i) => { const q = a[(i + 1) % a.length], n = clamp(Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 8), 1, 200); for (let k = 0; k < n; k++) { const v = at(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n); o.push([clamp(v[0], -2e4, 2e4), clamp(v[1], -2e4, 2e4)]); } }); return encPoly(o); });
    softly(sb); st.push({ sa: S.sel, sb }); S.sel = sb; syncCmd();
  }
  pushUndo(st);
}
/* 自由變形：T.q 為四個角（左上、右上、右下、左下）的座標 */
const rectOf = b => [b.x, b.y, b.w, b.h];
const quadMid = q => [(q[0] + q[2] + q[4] + q[6]) / 4, (q[1] + q[3] + q[5] + q[7]) / 4];
function quadTurn(q, a) { const [x, y] = quadMid(q), c = Math.cos(a), s = Math.sin(a), o = []; for (let i = 0; i < 8; i += 2) o.push(x + (q[i] - x) * c - (q[i + 1] - y) * s, y + (q[i] - x) * s + (q[i + 1] - y) * c); return o; }
function quadSet(q) { // 凹陷或交叉的形狀無法變形，維持前一個形狀
  q = q.map(v => Math.round(clamp(v, -9e4, 9e4) * 100) / 100);
  if (!quadMat(rectOf(T.b), q)) return;
  T.q = q; xfTouch();
}
function freeQuad(on) {
  if (on) { const { x, y, w, h: H } = T.b, m = tmat(); quadSet([[x, y], [x + w, y], [x + w, y + H], [x, y + H]].flatMap(([a, b]) => [m[0] * a + m[2] * b + m[4], m[1] * a + m[3] * b + m[5]])); }
  else { T.q = null; doc.touch(); xfTouch(); }
  xfBar();
}
function xfTouch() { // 變形預覽：只重畫內容原本與現在所在的範圍
  const { x, y, w, h: H } = T.all, m = tmat(), q = new Rect(); // all：連同蒙版。蒙版可能比圖層的內容大
  T.ver++;
  if (T.g) { const [a, b, c, d] = meshBox(T.g), e = (c - a) * .3 + 6, f = (d - b) * .3 + 6; q.add(a - e, b - f, 1); q.add(c + e, d + f, 1); }
  else if (T.q) for (let i = 0; i < 8; i += 2) q.add(T.q[i], T.q[i + 1], 6);
  else for (const [a, b] of [[x, y], [x + w, y], [x, y + H], [x + w, y + H]]) q.add(m[0] * a + m[2] * b + m[4], m[1] * a + m[3] * b + m[5], 3);
  if (T.at) doc.touch(T.at);
  doc.touch(q); T.at = q; ovDirty = true;
}
function tmat() { const cx = T.b.x + T.b.w / 2, cy = T.b.y + T.b.h / 2, c = Math.cos(T.r), s = Math.sin(T.r), m = [c * T.sx, s * T.sx, -s * T.sy, c * T.sy]; return [...m, cx + T.tx - m[0] * cx - m[2] * cy, cy + T.ty - m[1] * cx - m[3] * cy]; }
function handles() {
  const { x, y, w, h: H } = T.b, m = tmat(), P = (a, b) => toScreen(m[0] * a + m[2] * b + m[4], m[1] * a + m[3] * b + m[5]);
  const q = [[x, y], [x + w / 2, y], [x + w, y], [x + w, y + H / 2], [x + w, y + H], [x + w / 2, y + H], [x, y + H], [x, y + H / 2]].map(p => P(...p)), c = T.q ? toScreen(...quadMid(T.q)) : P(x + w / 2, y + H / 2);
  if (T.q) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, a = T.q; q[i * 2] = toScreen(a[i * 2], a[i * 2 + 1]); q[i * 2 + 1] = toScreen((a[i * 2] + a[j * 2]) / 2, (a[i * 2 + 1] + a[j * 2 + 1]) / 2); }
  const L = Math.hypot(q[1][0] - c[0], q[1][1] - c[1]) || 1;
  q.push([q[1][0] + (q[1][0] - c[0]) / L * 30, q[1][1] + (q[1][1] - c[1]) / L * 30]);
  return q;
}
function dragQuad(i, d0) {
  const q0 = T.q, C = quadMid(q0), a0 = Math.atan2(d0[1] - C[1], d0[0] - C[0]), fin = () => { if (T) { T.fast = false; xfTouch(); } };
  const on = i < 0 ? [0, 1, 2, 3] : i % 2 ? [(i - 1) / 2, (i + 1) / 2 % 4] : [i / 2];
  T.fast = T.b.w * T.b.h * T.ids.length > 2e5; // 內容較大時拖曳中先用一半解析度，放開再畫清楚
  return { end: fin, cancel: fin, move: (d, e) => {
    if (!T) return;
    if (i === 8) { let a = Math.atan2(d[1] - C[1], d[0] - C[0]) - a0; if (e.shiftKey) a = Math.round(a / (Math.PI / 12)) * Math.PI / 12; quadSet(quadTurn(q0, a)); return; }
    let x = d[0] - d0[0], y = d[1] - d0[1];
    if (e.shiftKey) { if (Math.abs(x) > Math.abs(y)) y = 0; else x = 0; } // Shift：只沿水平或垂直移動
    quadSet(q0.map((v, k) => on.includes(k >> 1) ? v + (k & 1 ? y : x) : v));
  } };
}
function dragTransform(p, e) {
  const s = xfSnap(), a = T.g ? dragMesh(p, toDoc(...p)) : dragBox(p, e), mv = a.move;
  let once = false;
  a.move = (d, e) => { if (!once && T) { once = true; T.hs.push(s); } mv(d, e); };
  return a;
}
function dragBox(p, e) {
  const i = handles().findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 16), s0 = { ...T }, d0 = toDoc(...p), upd = xfTouch;
  if (!T.q && e && (e.ctrlKey || e.metaKey) && i >= 0 && i < 8) freeQuad(true); // Ctrl＋拖曳控制點：直接改成自由變形
  if (T.q) return dragQuad(i, d0);
  if (i < 0) return { move: d => { T.tx = s0.tx + d[0] - d0[0]; T.ty = s0.ty + d[1] - d0[1]; upd(); } };
  const C = [T.b.x + T.b.w / 2 + s0.tx, T.b.y + T.b.h / 2 + s0.ty];
  if (i === 8) { const a0 = Math.atan2(d0[1] - C[1], d0[0] - C[0]); return { move: (d, e) => { T.r = s0.r + Math.atan2(d[1] - C[1], d[0] - C[0]) - a0; if (e.shiftKey) T.r = Math.round(T.r / (Math.PI / 12)) * Math.PI / 12; upd(); } }; }
  const loc = d => { const x = d[0] - C[0], y = d[1] - C[1], c = Math.cos(s0.r), s = Math.sin(s0.r); return [x * c + y * s, -x * s + y * c]; }, l0 = loc(d0), ex = i !== 1 && i !== 5, ey = i !== 3 && i !== 7;
  return { move: (d, e) => { // 角點等比縮放，按 Shift 可自由變形
    const l = loc(d);
    let kx = ex && Math.abs(l0[0]) > .5 ? l[0] / l0[0] : 1, ky = ey && Math.abs(l0[1]) > .5 ? l[1] / l0[1] : 1;
    if (ex && ey && !e.shiftKey) kx = ky = (l[0] * l0[0] + l[1] * l0[1]) / (l0[0] ** 2 + l0[1] ** 2 || 1);
    T.sx = s0.sx * kx || .001; T.sy = s0.sy * ky || .001; upd();
  } };
}
function endQuad(ok) {
  const { ids, q } = T, r = rectOf(T.b), same = [r[0], r[1], r[0] + r[2], r[1], r[0] + r[2], r[1] + r[3], r[0], r[1] + r[3]].every((v, i) => Math.abs(v - q[i]) < .02), hold = leaveBent(ok && !same);
  if (!hold) return;
  const op = mkOp('pf', { r, q }), st = [], m = quadMat(r, q);
  ids.forEach((l, i) => commit({ ...op, ...(i ? { i: opId(), t: tick() } : {}), l, _show: hold.find(h => h.l === l) }, st));
  keepBent(ids);
  movePanels(ids, p => matPt(m, ...p).slice(0, 2), st);
  if (S.sel) { // 選取範圍跟著變形；超出透視能表示的範圍就取消選取
    let far = false;
    const sb = S.sel.map(s => { const a = dec(s, 2), o = []; for (let i = 0; i < a.length; i += 2) { const p = matPt(m, a[i] / 2, a[i + 1] / 2); if (!(p[2] > .02) || Math.abs(p[0]) > 2e4 || Math.abs(p[1]) > 2e4) { far = true; break; } o.push(Math.round(p[0] * 2), Math.round(p[1] * 2)); } return enc(o, 2); });
    softly(sb); st.push({ sa: S.sel, sb: far ? null : sb }); S.sel = far ? null : sb; syncCmd();
  }
  pushUndo(st);
}
function endTransform(ok) {
  if (!T) return;
  if (T.g || T.q) { (T.g ? endMesh : endQuad)(ok); return doc.idle(); }
  const ids = T.ids, m = tmat().map(v => Math.round(v * 1e5) / 1e5), same = m.every((v, i) => Math.abs(v - [1, 0, 0, 1, 0, 0][i]) < 1e-4);
  const old = doc.over;
  T = null; doc.over = null; $('#tbar').hidden = true; ovDirty = true;
  if (!ok || same) { doc.touch(); return; }
  const op = mkOp('xf', { m }), st = [], hold = [old, ...old.also].map(o => { const cut = o.cut || layerOf(o.l).cv; return { l: o.l, draw: (c, r) => { if (o.base) blit(c, o.base, r); c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip(); c.transform(...m); c.drawImage(cut, 0, 0); c.restore(); } }; }); // 算好之前先留著預覽
  ids.forEach((l, i) => commit({ ...op, ...(i ? { i: opId(), t: tick() } : {}), l, _show: hold.find(h => h.l === l) }, st));
  if (!ids.every(l => { const w = layerOf(l).wait; return w && w.show; })) doc.touch(); // 都留著預覽：畫面沒有變，不必重畫
  else if (gpu && gpu.hold === 'xf') gpu.last = true;
  movePanels(ids, p => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]], st);
  if (S.sel) {
    const sb = S.sel.map(s => { const a = dec(s, 2), o = []; for (let i = 0; i < a.length; i += 2) o.push(Math.round(m[0] * a[i] + m[2] * a[i + 1] + m[4] * 2), Math.round(m[1] * a[i] + m[3] * a[i + 1] + m[5] * 2)); return enc(o, 2); });
    softly(sb); st.push({ sa: S.sel, sb }); S.sel = sb;
  }
  pushUndo(st);
  return doc.idle();
}
function layerAt(d) { // 畫面上這個位置看得到的最上面的圖層；線條很細，所以附近幾點都算
  const r = clamp(Math.ceil(4 / S.v.z), 1, 12), x = Math.max(0, Math.floor(d[0]) - r), y = Math.max(0, Math.floor(d[1]) - r), w = Math.min(doc.w, Math.floor(d[0]) + r + 1) - x, H = Math.min(doc.h, Math.floor(d[1]) + r + 1) - y;
  if (w < 1 || H < 1) return null;
  doc.tree();
  const px = l => { if (l.pend) doc.build(l); return l.cv.ctx.getImageData(x, y, w, H).data; }, shown = l => { for (let p = l; p; p = p.up) if (p.m.v === 0 || !p.m.a) return false; return true; };
  for (const l of doc.order().reverse()) {
    if (l.m.fo || !shown(l)) continue;
    const need = [px(l)], hide = []; // 剪裁圖層要在底下的圖層範圍內才看得到，蒙版遮住的不算
    if (l.m.cl) { const o = kidsOf(l.up ? l.up.id : ''); let i = o.indexOf(l); while (i > 0 && o[i].m.cl) i--; const b = o[i]; if (b !== l && !b.m.cl) { if (!shown(b)) continue; if (!b.m.fo) need.push(px(b)); if (b.mask && b.mask.m.v) hide.push(px(b.mask)); } }
    for (let p = l; p; p = p.up) if (p.mask && p.mask.m.v) hide.push(px(p.mask));
    for (let i = 3; i < need[0].length; i += 4) if (need.every(q => q[i] > 24) && hide.every(q => q[i] < 230)) return l;
  }
  return null;
}
function selectLayer(l) {
  S.mk = false; S.ms = null; S.lay = l.id; presAt = 0; sendPres(); showLayer(l);
}
function pickLayer(d) { // Ctrl＋Shift＋點畫面：選取點到的圖層
  const l = layerAt(d);
  if (l) { selectLayer(l); toast('已選取「' + l.m.n + '」', 1400); } else toast('這裡沒有圖層內容。', 1400);
  return { move() {} };
}
function grabLayer(d, p) { // 圖層移動工具：點到哪個圖層就選取並移動它
  const l = layerAt(d);
  if (!l) return null;
  let on = false;
  for (let k = l; k; k = k.up) if (picked().includes(k)) on = true;
  if (!on) selectLayer(l);
  let mv = null, dead = false;
  return { move: (q, e, s) => { if (!mv && !dead && Math.hypot(s[0] - p[0], s[1] - p[1]) > 4) { mv = moveLayer(d); dead = !mv; } if (mv) mv.move(q); }, end: () => { if (mv) mv.end(); }, cancel: () => { if (mv) mv.cancel(); } };
}
function moveLayer(d) {
  if (doc.busy) { toast(fxName() + '處理中，請稍等一下。'); return null; }
  if (!startTransform(false)) return null;
  return { move: p => { if (!T) return; T.tx = Math.round(p[0] - d[0]); T.ty = Math.round(p[1] - d[1]); xfTouch(); }, end: () => endTransform(true), cancel: () => endTransform(false) };
}

/* ---------- 編輯命令 ---------- */
const clearLayer = () => { if (can()) commit(mkOp('clr', {})); };
const fillAll = () => { if (can()) commit(mkOp('f', { c: color(), f: [pageRect()] })); };
const allSel = () => setSel([pageRect()]);
const deselect = () => { if (S.sel) setSel(null); };
function invertSel() { if (!S.sel) return; setSel(softly(trace(flipped(selMask(S.sel, doc.w, doc.h)), doc.w, doc.h))); }
function growSel(n) {
  if (!S.sel) return;
  const q = selEdge(S.sel), e = Math.abs(n) + 1;
  q.add(q.a, q.b, e); q.add(q.c, q.d, e);
  const r = q.int(doc.w, doc.h);
  if (r.w <= 0 || r.h <= 0) { setSel(null); return; }
  let m = selPatch(S.sel, r, doc.w, doc.h);
  m = n < 0 ? flipped(dilate(flipped(m), r.w, r.h, -n)) : dilate(m, r.w, r.h, n);
  setSel(softly(trace(m, r.w, r.h, r.x, r.y)));
}
function layerSel() {
  if (doc.busy) return afterFx(() => layerSel());
  const l = layerOf(S.lay), d = l.cv.ctx.getImageData(0, 0, doc.w, doc.h).data, m = new Uint8Array(doc.w * doc.h);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 100 ? 1 : 0;
  const f = trace(m, doc.w, doc.h);
  if (f.length) setSel(f); else toast('這個圖層沒有內容。');
}
function clearOutside() {
  if (!S.sel || !can()) return;
  const s = trace(flipped(selMask(S.sel, doc.w, doc.h)), doc.w, doc.h);
  if (s.length) commit({ ...mkOp('clr', {}), s });
}
async function selToLayer(cut) { // 剪下（複製）並貼上，合併成一步復原
  if (doc.busy) return afterFx(() => selToLayer(cut));
  if (cut && !can()) return;
  const n = S.undo.length, old = clip;
  clip = null; copy(cut, true);
  if (clip) { await paste(); S.undo.push(Object.assign(S.undo.splice(n).flat(), { n: cut ? '剪下並貼上' : '複製並貼上' })); syncCmd(); } else clip = old;
}
let clip = null;
function layerCut() { // 目前圖層（或選擇範圍內）的圖案，裁掉四周的空白
  const l = layerOf(S.lay), masked = l && (doc.tree(), l.mask) && l.mask.m.v, b = l && bounds(masked ? doc.src(l, { x: 0, y: 0, w: doc.w, h: doc.h }) : l.cv, S.sel, masked ? null : l.box);
  if (!b) return null;
  const c = mk(b.w, b.h); c.ctx.drawImage(b.cut, -b.x, -b.y);
  return { c, x: b.x, y: b.y };
}
function copy(cut, quiet) {
  if (doc.busy) return afterFx(() => copy(cut, quiet));
  const b = layerCut();
  if (!b) { toast('沒有可以複製的內容。'); return; }
  clip = b;
  if (cut) clearLayer(); else if (!quiet) toast('已複製。');
}
async function paste(src) {
  const q = src || clip;
  if (!q) { toast('還沒有複製任何內容。'); return; }
  const st = [], id = addLayer(q.n || '貼上', st), op = { i: opId(), t: tick(), l: id, k: 'im', r: [Math.round(q.x), Math.round(q.y), q.c.width, q.c.height], d: q.c.toDataURL(q.photo ? 'image/jpeg' : 'image/png', .9) };
  await loadImg(op);
  commit(op, st);
  if (q.sn) st.n = q.sn;
  pushUndo(st);
}
/* ---------- 素材：把圖案存在這台裝置，任何一張畫布都能再拿來用 ---------- */
const MATMAX = 300;
async function addMat(c, n) { // 存成素材；成功傳回 true
  const k = Math.min(1, 132 / Math.max(c.width, c.height)), t = mk(Math.max(1, Math.round(c.width * k)), Math.max(1, Math.round(c.height * k)));
  t.ctx.imageSmoothingQuality = 'high'; t.ctx.drawImage(c, 0, 0, t.width, t.height);
  try {
    if (!Store.db) throw 0;
    if ((await Store.mats()).length >= MATMAX) { toast('素材最多 ' + MATMAX + ' 個，請先刪除用不到的。'); return false; }
    await Store.putMat({ id: rid(12), n: String(n || '素材').slice(0, 40), t: Date.now(), w: c.width, h: c.height, th: t.toDataURL('image/png') }, c.toDataURL('image/png'));
    return true;
  } catch { toast('無法儲存素材，裝置的儲存空間可能不足。'); return false; }
}
async function matImg(m) { // 讀出素材原圖；讀不到或途中換了畫布就傳回 null
  if (doc.loading || act) return null;
  if (PL) plOff();
  if (T) await endTransform(true);
  const D = doc, d = await Store.matData(m.id).catch(() => null), im = new Image();
  try { if (!d) throw 0; im.src = d; await im.decode(); } catch { toast('讀不到這個素材。'); return null; }
  return doc !== D || doc.loading ? null : im;
}
async function useMat(m) { // 放到目前看得到的畫面中央，接著就能調整大小與角度
  const im = await matImg(m), D = doc;
  if (!im) return;
  const k = Math.min(1, doc.w / im.width, doc.h / im.height), c = mk(Math.max(1, Math.round(im.width * k)), Math.max(1, Math.round(im.height * k)));
  c.ctx.imageSmoothingQuality = 'high'; c.ctx.drawImage(im, 0, 0, c.width, c.height);
  const r = view.getBoundingClientRect(), p = toDoc(r.width / 2, r.height / 2), at = (v, s, all) => clamp(v - s / 2, 0, all - s);
  deselect();
  await paste({ c, x: at(p[0], c.width, doc.w), y: at(p[1], c.height, doc.h), n: m.n, sn: '貼上素材' });
  if (doc !== D) return;
  setTool('move'); startTransform(true);
}
async function importImage(file) {
  if (file && /\.psd$/i.test(file.name || '')) { openPSD(file); return; }
  if (!file || !/^image\//.test(file.type)) { toast('請選擇圖片檔（PNG、JPG、WebP）。'); return; }
  let b;
  try { b = await createImageBitmap(file); } catch { toast('無法讀取這張圖片。'); return; }
  const k = Math.min(1, doc.w / b.width, doc.h / b.height), c = mk(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k)));
  c.ctx.imageSmoothingQuality = 'high'; c.ctx.drawImage(b, 0, 0, c.width, c.height);
  deselect();
  await paste({ c, x: (doc.w - c.width) / 2, y: (doc.h - c.height) / 2, n: (file.name || '圖片').replace(/\.\w+$/, ''), photo: file.type === 'image/jpeg' });
  setTool('move'); startTransform(true);
}

async function saveRoom(id, metas, ops, rm) { // 把準備好的圖層與內容寫成一張新的畫布
  for (const [q, m] of metas) await Store.putMeta(id, 'layer/' + q, { m, r: [tick(), SESS] });
  if (ops.length) await Store.putOps(id, ops);
  await Store.putMeta(id, 'room', { ...rm, r: [tick(), SESS] });
  await Store.putRoom({ id, n: rm.n, t: Date.now(), th: '' });
}
/* ---------- 開啟 PSD：做成一張新的畫布 ---------- */
async function openPSD(file) {
  if (!Store.db) { toast('這個瀏覽器無法使用本機儲存，不能開啟 PSD。'); return null; }
  if (PL) plOff();
  if (T) await endTransform(true);
  const my = opened, wait = () => new Promise(r => setTimeout(r));
  loading('正在讀取 PSD…', 0);
  try {
    await wait();
    const f = parsePSD(await file.arrayBuffer()), k = Math.min(1, Math.sqrt(MAXPX / (f.w * f.h))), W = Math.max(64, Math.floor(f.w * k)), H = Math.max(64, Math.floor(f.h * k)), id = newCode(W, H), ops = [], metas = [], lost = new Set();
    if (!okCode(id)) throw new Error('畫布尺寸不支援');
    const put = (l, q) => { // 一張圖變成一筆「貼上圖片」
      if (!q || !new Uint32Array(q.im.data.buffer).some(v => v >>> 24)) return;
      let c = mk(q.im.width, q.im.height), r = [q.x, q.y, c.width, c.height];
      c.ctx.putImageData(q.im, 0, 0);
      if (k < 1) { const x = Math.floor(q.x * k), y = Math.floor(q.y * k), s = mk(Math.max(1, Math.min(W, Math.ceil((q.x + c.width) * k)) - x), Math.max(1, Math.min(H, Math.ceil((q.y + c.height) * k)) - y)); s.ctx.imageSmoothingQuality = 'high'; s.ctx.drawImage(c, q.x * k - x, q.y * k - y, c.width * k, c.height * k); c = s; r = [x, y, c.width, c.height]; }
      ops.push({ i: opId(), t: tick(), l, k: 'im', r, d: c.toDataURL('image/png') });
    };
    let bg = '#ffffff', src = f.layers;
    if (src.reduce((n, l) => n + (l.sec === 3 ? 0 : 1) + (l.mask ? 1 : 0), 0) > 190) { lost.add('圖層太多，已改用合併後的影像'); src = []; }
    if (!src.length) { metas.push(['l1', cleanMeta({ n: '圖層 1', o: 1 })]); put('l1', await f.flat()); }
    const stack = [{ id: '', n: 0 }], top = () => stack[stack.length - 1];
    let used = !src.length;
    for (let i = 0; i < src.length; i++) {
      const L = src[i];
      loading('正在讀取 PSD…', i / src.length);
      await wait();
      if (my !== opened) return null;
      if (L.sec === 3) { stack.push({ id: 'L' + rid(9), n: 0 }); continue; }
      const fo = L.sec === 1 || L.sec === 2;
      if (fo && stack.length < 2) continue;
      const me = fo ? stack.pop().id : 'L' + rid(9), key = fo && L.gkey || L.key, hit = BLENDS.find(b => b[2] === key), pa = top().id;
      const m = { n: L.name || (fo ? '資料夾' : '圖層'), o: ++top().n, a: L.a * L.fill, b: fo && key === 'pass' ? 'pass' : hit ? hit[0] : PSD_NEAR[key] || 'source-over', v: L.v, cl: L.cl ? 1 : 0, al: L.al ? 1 : 0, pa, ...(fo ? { fo: 1 } : {}) };
      if (!hit && key !== 'pass') lost.add('部分合成模式改用相近的效果');
      if (L.fx) lost.add('圖層樣式（陰影、光暈等）');
      if (!fo) {
        const q = await L.pixels();
        if (!q && L.adj) { lost.add('調整圖層與填色圖層'); top().n--; continue; }
        if (!metas.length && !pa && q && L.v && m.a === 1 && m.b === 'source-over' && !L.cl && !L.mask && q.im.width === f.w && q.im.height === f.h) { // 最下面整張同色：當成紙張
          const d = new Uint32Array(q.im.data.buffer), c = d[0];
          if (c >>> 24 === 255 && d.every(v => v === c)) { bg = rgb2hex(c & 255, c >> 8 & 255, c >> 16 & 255); continue; }
        }
        put(me, q); used = true;
      }
      metas.push([me, cleanMeta(m)]);
      const mk0 = L.mask && await L.maskPixels();
      if (mk0) { const q = 'L' + rid(9); metas.push([q, cleanMeta({ n: '蒙版', mo: me, v: L.mask.off ? 0 : 1 })]); put(q, mk0); }
    }
    if (!metas.some(([q]) => q === 'l1')) metas.push(['l1', cleanMeta(used ? { n: '圖層 1', o: 1, del: 1 } : { n: '圖層 1', o: 1e6 })]); // 只有紙張時留一個空圖層
    await saveRoom(id, metas, ops, { n: (file.name || 'PSD').replace(/\.psd$/i, '').slice(0, 60), bg });
    if (my !== opened) return null;
    await openRoom(id);
    toast('已開啟 PSD（' + W + ' × ' + H + '）' + (k < 1 ? '，原本的 ' + f.w + ' × ' + f.h + ' 太大，已等比例縮小' : '') + '。' + (lost.size ? '沒有完整保留：' + [...lost].join('、') + '。' : ''), lost.size || k < 1 ? 9000 : 4000);
    return id;
  } catch (e) { console.warn(e); toast('無法開啟這個 PSD：' + (e instanceof RangeError ? '檔案不完整或已損壞' : e.message || '檔案損壞') + '。', 7000); return null; } finally { if (my === opened) loading(); }
}
/* ---------- 變更畫布尺寸：做成一張新的畫布，圖層都保留，原本的畫布不動 ---------- */
async function resizeCopy(W, H, ox, oy, [kx, ky] = [1, 1]) { // 原本的內容放大 kx、ky 倍後，左上角放在 (ox, oy)
  const id = newCode(W, H), src = doc, my = opened, old = room, lay = S.lay, same = kx === 1 && ky === 1, k = (kx + ky) / 2, wait = () => new Promise(r => setTimeout(r));
  if (!okCode(id)) { toast('畫布尺寸不正確。'); return null; }
  if (!Store.db) { toast('這個瀏覽器無法使用本機儲存，不能建立新的畫布。'); return null; }
  if (PL) plEnd(false);
  if (T) await endTransform(true);
  loading('正在建立新的畫布…', 0);
  try {
    await wait();
    const ls = src.order(), all = [...ls, ...ls.filter(l => l.mask).map(l => l.mask)], ops = [], metas = [], pt = s => encPoly(closed(polyOf(s).map(p => [p[0] * kx + ox, p[1] * ky + oy])));
    if (!all.some(l => l.id === 'l1')) metas.push(['l1', cleanMeta({ n: '圖層 1', o: 1, del: 1 })]); // 每張畫布都預設有 l1
    for (let i = 0; i < all.length; i++) {
      const l = all[i], m = { ...l.m };
      if (m.fr) m.fr = pt(m.fr);
      if (m.bl) m.bl = m.bl.map(pt);
      if (m.ef) m.ef = [clamp(Math.round(m.ef[0] * k), 1, 60), m.ef[1]];
      if (m.tn) { m.tn = m.tn.slice(); m.tn[0] = clamp(Math.round(m.tn[0] * k * 2) / 2, 3, 60); }
      metas.push([l.id, cleanMeta(m)]);
      if (m.fo || m.aj) continue;
      if (l.pend) src.build(l);
      const b = l.box.empty ? null : l.box.int(src.w, src.h), e = same ? 0 : 2; // 只存有內容的範圍
      let x0 = 0, y0 = 0, x1 = W, y1 = H;
      if (!m.mo) {
        if (!b) continue;
        x0 = Math.max(0, Math.floor(b.x * kx + ox) - e); y0 = Math.max(0, Math.floor(b.y * ky + oy) - e); x1 = Math.min(W, Math.ceil((b.x + b.w) * kx + ox) + e); y1 = Math.min(H, Math.ceil((b.y + b.h) * ky + oy) + e);
      }
      if (x1 <= x0 || y1 <= y0) continue;
      const c = mk(x1 - x0, y1 - y0), x = c.ctx;
      x.imageSmoothingEnabled = !same; x.imageSmoothingQuality = 'high';
      x.drawImage(l.cv, ox - x0, oy - y0, src.w * kx, src.h * ky);
      if (m.mo) { // 蒙版：多出來的地方延續邊緣，原本隱藏的外側還是隱藏
        const R = Math.round(ox + src.w * kx), B = Math.round(oy + src.h * ky);
        x.imageSmoothingEnabled = false;
        if (oy > 0) x.drawImage(c, 0, oy, W, 1, 0, 0, W, oy);
        if (B < H) x.drawImage(c, 0, B - 1, W, 1, 0, B, W, H - B);
        if (ox > 0) x.drawImage(c, ox, 0, 1, H, 0, 0, ox, H);
        if (R < W) x.drawImage(c, R - 1, 0, 1, H, R, 0, W - R, H);
      }
      const d = new Uint32Array(x.getImageData(0, 0, c.width, c.height).data.buffer);
      if (d.some(v => v >>> 24)) ops.push({ i: opId(), t: tick(), l: l.id, k: 'im', r: [x0, y0, c.width, c.height], d: c.toDataURL('image/png') });
      loading('正在建立新的畫布…', (i + 1) / all.length);
      await wait();
      if (my !== opened) return null;
    }
    await saveRoom(id, metas, ops, old);
    if (my !== opened) return null;
    await openRoom(id);
    if (code === id && layerOf(lay)) { S.lay = lay; layersUI(); }
    toast('已建立 ' + W + ' × ' + H + ' 的新畫布，原本的畫布仍保留在「新增／開啟茶繪」裡。', 6000);
    return id;
  } catch (e) { console.warn(e); toast('無法建立新的畫布，可能是儲存空間不足。', 6000); return null; } finally { if (my === opened) loading(); }
}
function cropToSel() { // 依選擇範圍的外框裁切
  if (doc.busy) return afterFx(() => cropToSel());
  if (!S.sel) { toast('請先用「選取範圍」選出要留下的部分。'); return; }
  let [a, b, c, d] = [1e9, 1e9, -1e9, -1e9];
  for (const s of S.sel) { const p = dec(s, 2); for (let i = 0; i + 1 < p.length; i += 2) { a = Math.min(a, p[i] / 2); b = Math.min(b, p[i + 1] / 2); c = Math.max(c, p[i] / 2); d = Math.max(d, p[i + 1] / 2); } }
  a = clamp(Math.floor(a), 0, doc.w); b = clamp(Math.floor(b), 0, doc.h); c = clamp(Math.ceil(c), 0, doc.w); d = clamp(Math.ceil(d), 0, doc.h);
  if (c - a < 64 || d - b < 64) { toast('選擇範圍太小，每邊至少要 64 像素。'); return; }
  sizeDlg([c - a, d - b, -a, -b]);
}

/* ---------- 圖層命令 ---------- */
const kidsOf = id => doc.tree().get(id) || [];
const inside = id => { const o = []; const go = k => { for (const l of kidsOf(k)) { o.push(l); if (l.m.fo) go(l.id); } }; go(id); return o; };
function spotMeta(meta) { // 加在目前圖層上方；目前是資料夾時加在裡面
  const c = layerOf(S.lay), pa = !c ? '' : c.m.fo && !meta.fo ? c.id : (doc.tree(), c.up) ? c.up.id : '', o = kidsOf(pa), i = o.indexOf(c), up = i < 0 ? null : o[i + 1];
  const at = i < 0 ? (o.length ? o[o.length - 1].m.o + 1 : 1) : up ? (c.m.o + up.m.o) / 2 : c.m.o + 1;
  return cleanMeta({ o: at, pa, cl: up && up.m.cl ? 1 : 0, ...meta });
}
function makeLayer(meta, st) {
  const m = spotMeta(meta), id = 'L' + rid(9);
  putMeta(id, m);
  const s = { l: id, a: { ...m, del: 1 }, b: m };
  if (st) st.push(s); else pushUndo([s]);
  S.mk = false; S.lay = id; layersUI();
  return id;
}
const addLayer = (n, st) => makeLayer({ n: n || '圖層 ' + (doc.layers.size + 1) }, st);
function addFolder(wrap) {
  if (wrap && multi().length) {
    const ls = picked(), st = [], n = [...doc.layers.values()].filter(l => l.m && l.m.fo).length + 1;
    if (lockedIn(ls)) return null;
    S.lay = ls[ls.length - 1].id;
    const id = makeLayer({ n: '資料夾 ' + n, fo: 1, b: 'pass' }, st);
    ls.forEach((l, i) => editMeta(l.id, { pa: id, o: i + 1, ...(i ? {} : { cl: 0 }) }, st));
    pushUndo(st); layersUI();
    return id;
  }
  const c = layerOf(S.lay), st = [], n = [...doc.layers.values()].filter(l => l.m && l.m.fo).length + 1, id = makeLayer({ n: '資料夾 ' + n, fo: 1, b: 'pass', ...(wrap ? { cl: c.m.cl } : {}) }, st);
  if (wrap) { editMeta(c.id, { pa: id, cl: 0 }, st); S.lay = c.id; }
  pushUndo(st); layersUI();
}
function delLayer() {
  const l = layerOf(S.lay), ps = picked(), gone = ps.flatMap(k => [k, ...(k.m.fo ? inside(k.id) : [])]), o = doc.order(), i = o.indexOf(l), left = o.filter(k => !gone.includes(k)), st = [];
  if (!left.some(k => !k.m.fo)) { toast('至少要保留一個圖層。'); return; }
  S.mk = false; S.lay = (o.slice(0, i).reverse().find(k => left.includes(k)) || left[0]).id;
  gone.forEach(k => editMeta(k.id, { del: 1 }, st));
  pushUndo(st);
}
function dupLayer() {
  if (doc.busy) return afterFx(() => dupLayer());
  const l = layerOf(S.lay), st = [], copyInto = (src, id) => {
    if (src.mask) { const n = 'L' + rid(9), m = { ...src.mask.m, mo: id }, k = src.mask; putMeta(n, m); st.push({ l: n, a: { ...m, del: 1 }, b: m }); copyInto(k, n); }
    const ops = src.ops.filter(o => !o.u).map(o => { const q = bareOp(o); delete q.v; Object.assign(q, { i: opId(), t: tick(), l: id }); if (o.k === 'b') q.sd = o.sd || o.i; if (o._im) q._im = o._im; return q; }); // sd：沿用原本的亂數，複製出來才會一樣
    if (!commitCopy(src, id, ops)) for (const q of ops) commit(q, st);
    for (const k of src.m.fo ? kidsOf(src.id).slice() : []) { const n = 'L' + rid(9), m = { ...k.m, pa: id }; putMeta(n, m); st.push({ l: n, a: { ...m, del: 1 }, b: m }); copyInto(k, n); }
  };
  const many = multi().length > 0, ls = picked(), top = many ? ls[ls.length - 1] : l, pa = (doc.tree(), top.up) ? top.up.id : '', o = kidsOf(pa);
  let at = o.indexOf(top);
  if (many && ls.some(k => !k.m.cl)) while (o[at + 1] && o[at + 1].m.cl) at++; // 不要插進別人的剪裁群組中間
  const lo = o[at].m.o, up = o[at + 1], gap = up ? (up.m.o - lo) / (ls.length + 1) : 1, ids = ls.map((k, i) => {
    if (k.pend) doc.build(k);
    const id = 'L' + rid(9), m = { ...k.m, n: k.m.n + ' 的複製', pa, o: lo + gap * (i + 1) };
    putMeta(id, m); st.push({ l: id, a: { ...m, del: 1 }, b: m });
    copyInto(k, id);
    return id;
  });
  S.mk = false; S.lay = ids.pop(); st.n = '複製圖層'; pushUndo(st); setMulti(ids);
}
async function mergePicked() { // 合併選到的圖層：先放進同一個資料夾再合成，整個過程算一步復原
  if (doc.busy) return afterFx(() => mergePicked());
  const ls = picked(), n = S.undo.length, d = doc, name = ls[ls.length - 1].m.n;
  if (lockedIn(ls.flatMap(l => [l, ...(l.m.fo ? inside(l.id) : [])]))) return;
  const id = addFolder(true);
  if (!id) return;
  editMeta(id, { n: name, b: 'source-over' });
  await mergeFolder(doc.layer(id));
  if (doc !== d) return;
  S.undo.push(Object.assign(S.undo.splice(n).flat(), { n: '合併圖層' })); syncCmd();
}
async function mergeDown() {
  if (doc.busy) return afterFx(() => mergeDown());
  if (multi().length) { await mergePicked(); return; }
  const a = layerOf(S.lay), st = [];
  if (a.m.fo) { await mergeFolder(a); return; }
  const o = kidsOf((doc.tree(), a.up) ? a.up.id : ''), b = o[o.indexOf(a) - 1];
  if (b && b.m.aj) { toast('下方是色調補償圖層，請把它也選起來一起合併。'); return; }
  if (!b || b.m.fo) { toast(b ? '下方是資料夾，請先合併資料夾。' : '下方沒有可以合併的圖層。'); return; }
  if (a.m.lk || b.m.lk) { toast('其中一個圖層已鎖定。'); return; }
  if (a.m.aj) { // 把色調寫進下方圖層，保留它原本的名稱、合成模式與不透明度
    const n = S.undo.length, d = doc, m = b.m;
    if (a.m.v) editMeta(b.id, { b: 'source-over', a: 1 }, st); else { editMeta(a.id, { del: 1 }, st); S.lay = b.id; pushUndo(st); layersUI(); return; }
    pushUndo(st);
    S.lay = a.id; setMulti([b.id]);
    const id = addFolder(true);
    if (!id) { undo(); return; }
    editMeta(id, { n: m.n, b: m.b, a: m.a, cl: m.cl });
    await mergeFolder(doc.layer(id));
    if (doc === d) { S.undo.push(Object.assign(S.undo.splice(n).flat(), { n: '合併圖層' })); syncCmd(); }
    return;
  }
  for (const l of [a, b]) if (l.m.tn) { commit({ i: opId(), t: tick(), l: l.id, k: 'tn', tn: l.m.tn }, st); editMeta(l.id, { tn: null }, st); }
  for (const l of [a, b]) if (l.m.lc) { commit({ i: opId(), t: tick(), l: l.id, k: 'lc', c: l.m.lc }, st); editMeta(l.id, { lc: '' }, st); }
  if (b.m.bl) editMeta(b.id, { bl: null }, st); // 合併後就是一般圖層，不再重新填白
  const rim = l => { if (!l.m.ef) return; if (l.mask) { bakeMask(l, st); doc.tree(); } commit({ i: opId(), t: tick(), l: l.id, k: 'ef', ef: l.m.ef }, st); editMeta(l.id, { ef: null }, st); }, clip = a.m.cl && !b.m.cl; // 外框寫入內容；剪裁上來的圖層要先合併，才不會蓋到下層的外框
  rim(a);
  if (!clip) rim(b);
  if (b.mask) bakeMask(b, st);
  if (a.m.v) commit({ i: opId(), t: tick(), l: b.id, k: 'mg', fr: a.id, ...(a.mask && a.mask.m.v ? { ma: a.mask.id } : {}), a: a.m.a, bl: a.m.b, cl: a.m.cl && !b.m.cl ? 1 : 0 }, st);
  if (clip) { doc.tree(); rim(b); }
  S.mk = false; S.lay = b.id;
  editMeta(a.id, { del: 1 }, st);
  pushUndo(st);
}
async function mergeFolder(f) { // 把資料夾的內容合成一個圖層
  const d = doc, all = inside(f.id), full = { x: 0, y: 0, w: doc.w, h: doc.h }, c = mk(doc.w, doc.h), st = [];
  if (f.m.lk || all.some(l => l.m.lk)) { toast('資料夾裡有鎖定的圖層。'); return; }
  doc.paintGroup(c.ctx, full, null, doc.tree(), f.id, 1);
  if (f.mask && f.mask.m.v) doc.cutMask(c, f.mask, full);
  const b = bounds(c, null), m = { ...f.m, fo: 0, b: gco(f.m.b) }, id = 'L' + rid(9);
  let op = null;
  if (b) {
    const t = mk(b.w, b.h); t.ctx.drawImage(c, -b.x, -b.y);
    op = { i: opId(), t: tick(), l: id, k: 'im', r: [b.x, b.y, b.w, b.h], d: t.toDataURL('image/png') };
    await loadImg(op);
    if (doc !== d) return;
  }
  const n = cleanMeta(m);
  putMeta(id, n); st.push({ l: id, a: { ...n, del: 1 }, b: n });
  if (op) commit(op, st);
  S.mk = false; S.lay = id;
  [f, ...all].forEach(l => editMeta(l.id, { del: 1 }, st));
  pushUndo(st); layersUI();
}
/* 圖層蒙版 */
const hideBy = (sel, inside) => { const f = inside ? sel.slice() : [pageRect(), ...sel]; return sel.f ? { f: [pageRect()], s: f, sf: sel.f } : { f }; }; // 把範圍外（內）塗成隱藏
function addMask(inside) {
  const l = layerOf(S.lay), st = [], id = 'M' + rid(9), m = cleanMeta({ n: '蒙版', mo: l.id });
  doc.tree();
  if (l.mask) { toast('這個圖層已經有蒙版了。'); S.mk = true; layersUI(); return; }
  if (l.m.lk) { toast('「' + l.m.n + '」已鎖定。'); return; }
  putMeta(id, m); st.push({ l: id, a: { ...m, del: 1 }, b: m });
  if (S.sel) { // 預設隱藏選擇範圍外
    commit({ i: opId(), t: tick(), l: id, k: 'f', c: '#000000', ...hideBy(S.sel, inside) }, st);
    st.push({ sa: S.sel, sb: null }); S.sel = null; ovDirty = true;
  }
  S.mk = true; pushUndo(st); layersUI();
}
function bakeMask(l, st) { const k = l.mask; if (k.m.v) commit({ i: opId(), t: tick(), l: l.id, k: 'am', ma: k.id }, st); editMeta(k.id, { del: 1 }, st); }
function dropMask(bake) {
  if (doc.busy) return afterFx(() => dropMask(bake));
  const l = layerOf(S.lay), st = [];
  doc.tree();
  if (!l.mask) { toast('這個圖層沒有蒙版。'); return; }
  if (l.m.lk) { toast('「' + l.m.n + '」已鎖定。'); return; }
  if (bake && l.m.aj) { toast('色調補償圖層的蒙版不能套用，可以直接與下方圖層合併。'); return; }
  if (bake && l.m.fo) { toast('資料夾的蒙版不能套用，可以改用合併資料夾。'); return; }
  if (bake) bakeMask(l, st); else editMeta(l.mask.id, { del: 1 }, st);
  S.mk = false; pushUndo(st); layersUI();
}
function toggleMask() { const l = layerOf(S.lay); doc.tree(); if (l.mask) editMeta(l.mask.id, { v: l.mask.m.v ? 0 : 1 }); else toast('這個圖層沒有蒙版。'); }
function moveOrder(id, to, rows, shut) { // rows：畫面上由上而下的圖層；to：插入位置
  const up = rows[to - 1], dn = rows[to], into = up && up.m.fo && !shut(up.id), pa = into ? up.id : dn ? (dn.up ? dn.up.id : '') : '';
  const o = kidsOf(pa).filter(k => k.id !== id), i = into ? o.length : dn ? o.indexOf(dn) + 1 : 0, lo = o[i - 1], hi = o[i]; // o 由下到上
  editMeta(id, { pa, o: lo && hi ? (lo.m.o + hi.m.o) / 2 : lo ? lo.m.o + 1 : hi ? hi.m.o - 1 : 1 }, null);
}
function toggleTint() { const l = layerOf(S.lay); if (!l || l.m.aj) return; if (l.m.fo) { toast('資料夾不能設定圖層顏色，請選擇裡面的圖層。'); return; } editPicked({ lc: l.m.lc ? '' : S.opt.lc }); }
function toggleEdge() { const l = layerOf(S.lay); if (!l || l.m.aj) return; editPicked({ ef: l.m.ef ? null : S.opt.ef }); }
function setEdge(i, v) { const l = layerOf(S.lay); if (!l || !l.m.ef) return; const ef = l.m.ef.slice(); ef[i] = v; S.opt.ef = ef; saveCfg(); editPicked({ ef }); }
function toggleTone() { const l = layerOf(S.lay); if (!l || l.m.aj) return; if (l.m.fo) { toast('資料夾不能設定網點，請選擇裡面的圖層。'); return; } editPicked({ tn: l.m.tn ? null : S.opt.tn }); }
const togg = k => { const l = layerOf(S.lay), ms = multi(); if (!l) return; const v = l.m[k] ? 0 : 1; if (!ms.length) { editMeta(l.id, { [k]: v }); return; } const st = []; [l.id, ...ms].forEach(id => editMeta(id, { [k]: v }, st)); pushUndo(st); };

/* ---------- 匯出 ---------- */
async function saveBlob(name, blob) {
  if (window.ChahuiApp) { // Android App：由原生程式存到「下載」
    const b = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); });
    toast(window.ChahuiApp.save(name, blob.type || 'application/octet-stream', b) ? '已存到「下載」資料夾：' + name : '儲存失敗，請確認儲存空間。');
    return;
  }
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const fname = () => (room.n || '茶繪').replace(/[\\/:*?"<>|]/g, '_');
function exportAs(k) {
  if (doc.busy) return afterFx(() => exportAs(k));
  if (k === 'psd') { toast('正在產生 PSD…'); setTimeout(() => saveBlob(fname() + '.psd', toPSD(doc)), 50); return; }
  if (doc.w * doc.h > 4e6) toast('正在匯出大畫布，請稍候…');
  const j = k === 'jpg', c = doc.flat(j ? doc.bg || '#ffffff' : k === 'png' ? doc.bg : '', l => !!l.m.dr);
  c.toBlob(b => saveBlob(fname() + (j ? '.jpg' : '.png'), b), j ? 'image/jpeg' : 'image/png', .94);
}
