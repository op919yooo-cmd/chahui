/* 儲存（IndexedDB）與點對點同步（WebRTC）。
   每位參加者都保存完整紀錄；加入時互相補齊缺少的操作。 */
'use strict';

const Store = {
  db: null, mem: null,
  async open() {
    try {
      this.db = await new Promise((ok, no) => {
        const r = indexedDB.open('chahui', 1);
        r.onupgradeneeded = () => {
          const d = r.result;
          d.createObjectStore('ops'); d.createObjectStore('meta'); d.createObjectStore('rooms');
        };
        r.onsuccess = () => ok(r.result);
        r.onerror = () => no(r.error);
      });
    } catch (e) { console.warn('無法使用本機儲存', e); }
    return !!this.db;
  },
  run(store, mode, fn) {
    if (!this.db) return Promise.resolve(undefined);
    return new Promise((ok, no) => {
      const t = this.db.transaction(store, mode), q = fn(t.objectStore(store));
      t.oncomplete = () => ok(q && q.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  },
  range: room => IDBKeyRange.bound([room], [room, []]),
  ops(room) { return this.run('ops', 'readonly', s => s.getAll(this.range(room))).then(r => r || []); },
  putOps(room, ops) { return this.run('ops', 'readwrite', s => { for (const o of ops) s.put(bareOp(o), [room, o.i]); }); },
  async meta(room) {
    const o = {};
    if (!this.db) return o;
    const [k, v] = await Promise.all([this.run('meta', 'readonly', s => s.getAllKeys(this.range(room))), this.run('meta', 'readonly', s => s.getAll(this.range(room)))]);
    k.forEach((q, i) => { o[q[1]] = v[i]; });
    return o;
  },
  putMeta(room, key, v) { return this.run('meta', 'readwrite', s => s.put(v, [room, key])); },
  async rooms() {
    if (!this.db) return [];
    return ((await this.run('rooms', 'readonly', s => s.getAll())) || []).sort((a, b) => b.t - a.t);
  },
  putRoom(r) { return this.run('rooms', 'readwrite', s => s.put(r, r.id)); },
  async delRoom(id) {
    await this.run('ops', 'readwrite', s => s.delete(this.range(id)));
    await this.run('meta', 'readwrite', s => s.delete(this.range(id)));
    await this.run('rooms', 'readwrite', s => s.delete(id));
  },
  /* 素材：每台裝置共用一份。縮圖 t/ 與原圖 d/ 分開放，開面板時不必讀進所有原圖 */
  mats() { return this.run('meta', 'readonly', s => s.getAll(IDBKeyRange.bound(['~mat', 't/'], ['~mat', 't/\uffff']))).then(r => (r || []).sort((a, b) => b.t - a.t)); },
  matData(id) { return this.run('meta', 'readonly', s => s.get(['~mat', 'd/' + id])); },
  putMat(m, d) { return this.run('meta', 'readwrite', s => { s.put(m, ['~mat', 't/' + m.id]); if (d) s.put(d, ['~mat', 'd/' + m.id]); }); },
  delMat(id) { return this.run('meta', 'readwrite', s => { s.delete(['~mat', 't/' + id]); s.delete(['~mat', 'd/' + id]); }); }
};

class P2P {
  /* h: {msg(data, peer), pres(data, peer), join(peer), leave(peer), sync(have) -> 缺少的資料, status(text)} */
  constructor(code, h) { this.code = code; this.h = h; this.peers = new Set(); this.dead = false; this.last = 0; }
  async start() {
    const { joinRoom } = await import('./vendor/nostr/index.mjs');
    if (this.dead) return;
    // 房間代碼同時當密碼：中繼站只看得到加密後的連線資訊
    this.room = joinRoom({ appId: 'chahui-atelier-v1', password: this.code, identity: 'none' }, this.code);
    this.m = this.room.makeAction('m');
    this.p = this.room.makeAction('p');
    this.s = this.room.makeAction('sync', { kind: 'request' });
    this.m.onMessage((d, { peerId }) => this.h.msg(d, peerId));
    this.p.onMessage((d, { peerId }) => this.h.pres(d, peerId));
    this.s.onRequest(have => this.h.sync(have));
    this.room.onPeerJoin(({ peerId }) => { this.peers.add(peerId); this.h.join(peerId); }, { replay: true });
    this.room.onPeerLeave(({ peerId }) => { this.peers.delete(peerId); this.h.leave(peerId); });
    this.room.onError(e => { console.warn('連線', e); if (e && e.code === 'peer-connect-failed') this.h.status('nat'); });
    this.h.status('ready');
  }
  send(d) { if (this.m && this.peers.size) Promise.resolve(this.m.send(d)).catch(e => console.warn('傳送失敗', e)); }
  pres(d, target) { if (this.p && this.peers.size) Promise.resolve(this.p.send(d, target ? { target } : undefined)).catch(() => {}); }
  ask(peer, have) { return this.s.request(have, { target: peer, timeoutMs: 90000 }); }
  async leave() { this.dead = true; if (this.room) try { await this.room.leave(); } catch (e) { console.warn(e); } }
}
