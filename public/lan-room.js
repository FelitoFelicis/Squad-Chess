// LAN room for the desktop app: the Squad Chess exe runs a small hub (WebSocket + UDP discovery) on every PC.
// Same interface as peer-room.js, so room-conn.js runs on it:
//   R.join(name) -> room with peers(), presence(patch), onPeers(fn), on(topic, fn), emit(topic, data), leave().
// window.AB_LAN.host = 'ip:port' of the hub to use (null = the hub this page came from).
(function () {
  class LanRoom {
    constructor(host, name) { this.url = 'ws://' + host + '/lan/room?name=' + encodeURIComponent(name); this.pres = {}; this.list = new Map(); this.subs = {}; this.peerSubs = new Set(); }
    open() {
      return new Promise((res, rej) => {
        const ws = this.ws = new WebSocket(this.url);
        const t = setTimeout(() => { rej(new Error('LAN host not reachable')); try { ws.close(); } catch (e) {} }, 6000);
        ws.onerror = () => { clearTimeout(t); rej(new Error('LAN host not reachable')); };
        ws.onmessage = (ev) => {
          const m = JSON.parse(ev.data);
          if (m.k === 'hello') { clearTimeout(t); this.me = m.me; this.list.set(this.me, this.pres); res(); }
          else if (m.k === 'peers') { this.list = new Map(m.arr); this.firePeers(); }
          else if (m.k === 'emit') this.fire(String(m.topic), { peer: m.from, data: m.data, sameTab: false });
        };
        ws.onclose = () => { if (this.closed) return; this.list = new Map([[this.me, this.pres]]); this.firePeers(); };
      });
    }
    send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
    peers() { return [...this.list].map(([peer, presence]) => ({ peer, presence: presence || {}, isMe: peer === this.me, sameTab: peer === this.me })); }
    presence(patch) { Object.assign(this.pres, patch); this.send({ k: 'pres', p: patch }); return Promise.resolve(); }
    onPeers(fn) { this.peerSubs.add(fn); setTimeout(() => this.peerSubs.has(fn) && fn(this.peers()), 0); return () => this.peerSubs.delete(fn); }
    on(topic, fn) { (this.subs[topic] = this.subs[topic] || new Set()).add(fn); return () => this.subs[topic].delete(fn); }
    emit(topic, data) { this.send({ k: 'emit', topic, data }); return Promise.resolve(); }
    leave() { this.closed = true; this.peerSubs.clear(); this.subs = {}; try { this.ws.close(); } catch (e) {} return Promise.resolve(); }
    fire(topic, m) { for (const fn of this.subs[topic] || []) { try { fn(m); } catch (e) { console.error(e); } } }
    firePeers() { const p = this.peers(); for (const fn of this.peerSubs) { try { fn(p); } catch (e) { console.error(e); } } }
  }
  window.AB_LAN = { host: null, burst: 60, join: async (name) => { const r = new LanRoom(window.AB_LAN.host || location.host, name); await r.open(); return r; } };
})();
