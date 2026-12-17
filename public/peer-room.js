/* global Peer */
// Peer-to-peer room for the public web build (needs PeerJS, global Peer).
// Same interface as the artifact `room` capability, so room-conn.js runs on either:
//   R.join(name) -> room with peers(), presence(patch), onPeers(fn), on(topic, fn), emit(topic, data), leave().
// Star topology: the first browser to claim the room's peer id is its hub and relays
// presence and messages to everyone else. Signaling uses the free PeerJS cloud;
// game data flows browser to browser over WebRTC.
(function () {
  const PREFIX = 'squadchess-v1-';
  // ?peerhost=host:port points at a self-hosted PeerJS server (used by tests).
  const opts = () => {
    const q = new URLSearchParams(location.search).get('peerhost');
    if (!q) return { debug: 0 };
    const [host, port] = q.split(':');
    return { host, port: +port || 9000, path: '/', secure: location.protocol === 'https:', debug: 0 };
  };
  const openPeer = (id) => new Promise((res, rej) => {
    const p = id ? new Peer(id, opts()) : new Peer(opts());
    const fail = (e) => { p.destroy(); rej(e); };
    p.once('open', () => { p.off('error', fail); res(p); });
    p.once('error', fail);
  });

  class PeerRoom {
    constructor(name) {
      this.hubId = PREFIX + name;
      this.pres = {}; this.list = new Map(); this.conns = new Map();
      this.subs = {}; this.peerSubs = new Set(); this.closed = false;
    }
    async open() {
      try {
        this.P = await openPeer(this.hubId);
        this.hub = true; this.me = this.P.id; this.list.set(this.me, this.pres);
        this.P.on('connection', (c) => this.accept(c));
      } catch (e) {
        if (e.type !== 'unavailable-id') throw new Error('Could not reach the multiplayer service (' + (e.type || e.message) + ')');
        this.hub = false;
        this.P = await openPeer(null); this.me = this.P.id;
        await this.connectHub();
      }
      this.P.on('error', (e) => console.warn('peer:', e.type));
      this.P.on('disconnected', () => { if (!this.closed) this.P.reconnect(); });
    }

    // ---- hub side ----
    accept(c) {
      c.on('open', () => this.conns.set(c.peer, c));
      c.on('data', (m) => {
        if (!m || typeof m !== 'object') return;
        if (m.k === 'pres') { this.list.set(c.peer, Object.assign({}, this.list.get(c.peer), m.p)); this.sendPeers(); }
        else if (m.k === 'emit') this.deliver(c.peer, String(m.topic), m.data);
      });
      const gone = () => { if (!this.conns.has(c.peer) && !this.list.has(c.peer)) return; this.conns.delete(c.peer); this.list.delete(c.peer); this.sendPeers(); };
      c.on('close', gone); c.on('error', gone);
    }
    deliver(from, topic, data) {
      for (const [id, c] of this.conns) if (id !== from && c.open) c.send({ k: 'emit', from, topic, data });
      if (from !== this.me) this.fire(topic, { peer: from, data, sameTab: false });
    }
    sendPeers() {
      const arr = [...this.list];
      for (const c of this.conns.values()) if (c.open) c.send({ k: 'peers', arr });
      this.firePeers();
    }

    // ---- client side ----
    connectHub() {
      return new Promise((res, rej) => {
        const c = this.P.connect(this.hubId, { reliable: true, serialization: 'json' });
        const t = setTimeout(() => rej(new Error('Room not reachable')), 15000);
        c.on('open', () => { clearTimeout(t); this.hubConn = c; c.send({ k: 'pres', p: this.pres }); res(); });
        c.on('data', (m) => {
          if (!m || typeof m !== 'object') return;
          if (m.k === 'peers' && Array.isArray(m.arr)) { this.list = new Map(m.arr); this.firePeers(); }
          else if (m.k === 'emit') this.fire(String(m.topic), { peer: m.from, data: m.data, sameTab: false });
        });
        c.on('close', () => { if (this.closed) return; this.list = new Map([[this.me, this.pres]]); this.firePeers(); });
      });
    }

    // ---- room interface ----
    peers() { return [...this.list].map(([peer, presence]) => ({ peer, presence, isMe: peer === this.me, sameTab: peer === this.me })); }
    presence(patch) {
      Object.assign(this.pres, patch);
      if (this.hub) { this.list.set(this.me, this.pres); this.sendPeers(); }
      else if (this.hubConn && this.hubConn.open) this.hubConn.send({ k: 'pres', p: patch });
      return Promise.resolve();
    }
    onPeers(fn) { this.peerSubs.add(fn); setTimeout(() => this.peerSubs.has(fn) && fn(this.peers()), 0); return () => this.peerSubs.delete(fn); }
    on(topic, fn) { (this.subs[topic] = this.subs[topic] || new Set()).add(fn); return () => this.subs[topic].delete(fn); }
    emit(topic, data) {
      if (this.hub) this.deliver(this.me, topic, data);
      else if (this.hubConn && this.hubConn.open) this.hubConn.send({ k: 'emit', topic, data });
      return Promise.resolve();
    }
    leave() { this.closed = true; this.peerSubs.clear(); this.subs = {}; try { this.P.destroy(); } catch (e) {} return Promise.resolve(); }
    fire(topic, m) { for (const fn of this.subs[topic] || []) { try { fn(m); } catch (e) { console.error(e); } } }
    firePeers() { const p = this.peers(); for (const fn of this.peerSubs) { try { fn(p); } catch (e) { console.error(e); } } }
  }

  // burst: messages per 40 ms pump tick (data channels take far more than the artifact room).
  window.AB_ROOM = { burst: 30, join: async (name) => { const r = new PeerRoom(name); await r.open(); return r; } };
})();
