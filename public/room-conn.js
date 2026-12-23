/* global AB */
// Serverless multiplayer: the host's browser runs the tournament and streams each
// player's view to them. Mirrors server/server.js's protocol. Runs on a room:
// window.AB_ROOM (peer-room.js, public web build), window.AB_LAN (lan-room.js, desktop LAN) or the claude.ai
// artifact `room` capability. AB_NET(handle, nameFn, room) takes the room to use (default: the online one).
(function () {
  const C = AB.CONFIG;
  const onlineRoom = () => window.AB_ROOM ? Promise.resolve(window.AB_ROOM)
    : (window.claude && window.claude.use) ? window.claude.use('room').catch(() => null) : Promise.resolve(null);

  // ---- compression helpers (views are 10-130 KB, messages max 4 KB) ----
  async function gz(str) {
    if (typeof CompressionStream === 'undefined') return 'r' + str;
    const buf = await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    let bin = ''; const b = new Uint8Array(buf);
    for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return 'g' + btoa(bin);
  }
  async function gunz(s) {
    if (s[0] === 'r') return s.slice(1);
    const bin = atob(s.slice(1)); const b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  const CHUNK = 3000;
  const timerOf = (o) => (o && C.TIMERS.includes(+o.timer) ? +o.timer : C.DEFAULT_TIMER); // 0 = off is a valid choice

  class RoomConn {
    constructor(handle, nameFn, room) {
      this.handle = handle; this.nameFn = nameFn; this.room = true; this.lan = room === window.AB_LAN && !!room;
      const roomP = room ? Promise.resolve(room) : onlineRoom();
      this.R = null; this.N = null; this.offs = []; this.q = []; this.seq = {}; this.lastSeq = 0; this.parts = {};
      this.ready = roomP.then((r) => { if (!r) throw new Error(window.AB_ROOM ? 'Multiplayer is not available.' : 'Multiplayer is not available in this view (you must be signed in to claude.ai and have access to this page).'); this.R = r; });
      this.pump = setInterval(() => this.flush(), 40);
    }
    myPeer() { const me = this.N && this.N.peers().find((p) => p.isMe && p.sameTab); return me && me.peer; }
    flush() { for (let k = 0; k < ((this.R && this.R.burst) || 1) && this.q.length; k++) { const [room, topic, data] = this.q.shift(); room.emit(topic, data).catch(() => {}); } }
    emit(topic, data) { if (this.N) this.q.push([this.N, topic, data]); }

    async joinNamed(name, pres) {
      await this.leaveNamed();
      try { this.N = await this.R.join(name); } catch (e) { this.handle({ t: 'error', msg: 'Could not join (' + (e.code || e.message) + ')' }); return false; }
      this.pres = Object.assign({ name: this.nameFn(), t: Date.now() }, pres);
      await this.N.presence(this.pres);
      const N = this.N;
      this.offs.push(N.onPeers(() => this.onPeers()));
      this.offs.push(N.on('start', (m) => this.onStart(m)));
      this.offs.push(N.on('st', (m) => this.onSt(m)));
      this.offs.push(N.on('act', (m) => this.onAct(m)));
      this.offs.push(N.on('rdy', (m) => { if (m.data && m.data.g === this.g && !this.host) this.handle({ t: 'ready', n: m.data.n, of: m.data.of }); }));
      this.offs.push(N.on('err', (m) => { const d = m.data || {}; if (d.g === this.g && d.to === this.myPeer()) this.handle({ t: 'error', msg: String(d.msg).slice(0, 120) }); }));
      clearInterval(this.tick); this.tick = setInterval(() => this.lobbyTick(), 500);
      return true;
    }
    async leaveNamed() {
      this.offs.forEach((f) => { try { f(); } catch (e) {} }); this.offs = [];
      clearInterval(this.tick); if (this.clock) this.clock.stop();
      if (this.N) { const N = this.N; this.N = null; try { await N.leave(); } catch (e) {} }
      this.T = null; this.g = null; this.host = false; this.mode = null;
    }
    async setPres(patch) { Object.assign(this.pres, patch); if (this.N) await this.N.presence(patch).catch(() => {}); }

    // ---- lobby / queue ----
    waiting() { return this.N ? this.N.peers().filter((p) => p.presence && p.presence.name && !p.presence.g && p.presence.mode === this.mode) : []; }
    lobbyHost() {
      const w = this.waiting();
      if (this.mode === 'lobby') return w.find((p) => p.presence.host);
      return w.slice().sort((a, b) => (a.presence.t - b.presence.t) || (a.peer < b.peer ? -1 : 1))[0];
    }
    onPeers() {
      if (!this.N) return;
      const peers = this.N.peers();
      if (this.g) { // in game
        if (this.host && this.T) { for (const p of this.T.humans()) p.away = !peers.some((x) => x.peer === p.id); this.checkRound(); }
        else if (this.hostPeer && !peers.some((x) => x.peer === this.hostPeer) && Date.now() - this.joinedAt > 3000) {
          this.handle({ t: 'error', msg: 'The host left the game.' }); this.leaveNamed(); this.handle({ t: 'left' });
        }
        return;
      }
      this.renderLobby();
    }
    renderLobby() {
      const h = this.lobbyHost(); const me = this.myPeer();
      if (!h) return;
      const w = this.waiting().sort((a, b) => a.presence.t - b.presence.t).slice(0, C.MAX_HUMANS);
      this.handle({ t: 'lobby', kind: this.mode, code: this.code, size: +h.presence.size || 128, rounds: +h.presence.rounds || C.DEFAULT_LENGTH, timer: timerOf(h.presence), isHost: h.peer === me,
        players: w.map((p) => ({ name: String(p.presence.name).slice(0, 18), token: p.peer === h.peer ? 'host' : '' })),
        startAt: this.mode === 'queue' ? h.presence.t + C.QUEUE_WAIT * 1000 : 0, max: C.MAX_HUMANS });
    }
    lobbyTick() {
      if (!this.N || this.g) return;
      const h = this.lobbyHost(), me = this.myPeer();
      if (!h) {
        if (this.mode === 'lobby' && Date.now() - this.joinedAt > 7000) { this.handle({ t: 'error', msg: 'No open lobby with code ' + this.code }); this.leaveNamed(); this.handle({ t: 'left' }); }
        return;
      }
      if (this.mode === 'queue' && h.peer === me && (Date.now() >= h.presence.t + C.QUEUE_WAIT * 1000 || this.waiting().length >= C.MAX_HUMANS)) this.startGame();
      else if (this.mode === 'queue') this.renderLobby();
    }

    async send(m) {
      switch (m.t) {
        case 'queue': {
          const size = C.SIZES.includes(+m.size) ? +m.size : 128;
          this.mode = 'queue'; this.code = null; this.joinedAt = Date.now();
          if (await this.joinNamed('ab-q-' + size, { mode: 'queue', size, rounds: C.DEFAULT_LENGTH, timer: C.DEFAULT_TIMER })) { this.mode = 'queue'; this.joinedAt = Date.now(); }
          break;
        }
        case 'createLobby': {
          const code = String(1000 + Math.floor(Math.random() * 9000));
          if (await this.joinNamed('ab-l-' + code, { mode: 'lobby', host: true, size: +m.size || 128, rounds: +m.rounds || C.DEFAULT_LENGTH, timer: timerOf(m) })) { this.mode = 'lobby'; this.code = code; this.joinedAt = Date.now(); this.renderLobby(); }
          break;
        }
        case 'joinLobby': {
          const code = String(m.code).replace(/\D/g, '').slice(0, 4);
          if (await this.joinNamed('ab-l-' + code, { mode: 'lobby' })) { this.mode = 'lobby'; this.code = code; this.joinedAt = Date.now(); this.handle({ t: 'lobby', kind: 'lobby', code, size: 0, rounds: 0, timer: 0, isHost: false, players: [], startAt: 0, max: C.MAX_HUMANS }); }
          break;
        }
        case 'lobbySettings': if (this.pres && this.pres.host) { await this.setPres({ size: +m.size, rounds: +m.rounds, timer: timerOf(m) }); this.renderLobby(); } break;
        case 'startLobby': { const h = this.lobbyHost(); if (h && h.peer === this.myPeer()) this.startGame(); break; }
        case 'leave': await this.leaveNamed(); this.handle({ t: 'left' }); break;
      }
    }
    leave() { this.send({ t: 'leave' }); }

    // ---- host side ----
    startGame() {
      if (this.g) return;
      const me = this.myPeer(); const h = this.lobbyHost();
      const roster = this.waiting().sort((a, b) => a.presence.t - b.presence.t).slice(0, C.MAX_HUMANS).map((p) => [p.peer, String(p.presence.name).slice(0, 18)]);
      const size = +h.presence.size || 128, rounds = +h.presence.rounds || C.DEFAULT_LENGTH, timer = timerOf(h.presence);
      this.g = Math.random().toString(36).slice(2, 10); this.host = true; this.hostPeer = me; this.joinedAt = Date.now();
      this.setPres({ g: this.g });
      this.emit('start', { g: this.g, size, rounds, roster });
      this.T = new AB.Tournament({ size, rounds, timer, humans: roster.map(([id, name]) => ({ id, name })) });
      this.T.start();
      this.clock = new AB.RoundClock(this.T, { force: (p) => { this.T.act(p.id, { type: 'ready' }); this.sendView(p.id, false); }, check: () => this.checkRound() });
      this.clock.start(); this.pushStates();
    }
    pushStates() { for (const p of this.T.humans()) this.sendView(p.id, false); }
    async sendView(pid, quiet) {
      const v = this.T.view(pid);
      const dl = this.T.ended ? 0 : this.T.deadline;
      if (pid === this.myPeer()) return this.handle({ t: 'state', view: v, deadline: dl, now: Date.now(), quiet });
      if (quiet && v.last) v.last = Object.assign({}, v.last, { replay: null });
      const seq = this.seq[pid] = (this.seq[pid] || 0) + 1;
      const data = await gz(JSON.stringify(v));
      const n = Math.ceil(data.length / CHUNK);
      for (let i = 0; i < n; i++) this.emit('st', { g: this.g, to: pid, s: seq, i, n, q: quiet ? 1 : 0, dl: dl ? dl - Date.now() : 0, d: data.slice(i * CHUNK, (i + 1) * CHUNK) });
    }
    onAct(m) {
      const d = m.data || {};
      if (!this.host || !this.T || d.g !== this.g || m.sameTab) return;
      if (!this.T.byId.get(m.peer) || !this.T.byId.get(m.peer).human) return;
      const err = this.T.act(m.peer, d.a);
      if (err) this.emit('err', { g: this.g, to: m.peer, msg: err });
      this.sendView(m.peer, !(d.a && d.a.type === 'ready')); // ready = the fight happened: send its replay
      if (d.a && d.a.type === 'ready') this.checkRound();
    }
    act(a) {
      if (!this.g) return;
      if (!this.host) return this.emit('act', { g: this.g, a });
      const me = this.myPeer(); const err = this.T.act(me, a);
      if (err) this.handle({ t: 'error', msg: err });
      this.sendView(me, a.type !== 'ready');
      if (a.type === 'ready') this.checkRound();
    }
    checkRound() {
      if (!this.T || this.T.ended) return;
      const live = this.T.humans().filter((p) => !p.away);
      if (live.every((p) => p.ready)) return this.resolve();
      const n = live.filter((p) => p.ready).length;
      this.handle({ t: 'ready', n, of: live.length });
      this.emit('rdy', { g: this.g, n, of: live.length });
    }
    resolve() {
      if (!this.T || this.T.ended) return;
      this.clock.stop();
      for (const p of this.T.humans()) if (p.away && !p.ready) { p.bot = true; this.T.botPrep(p); p.bot = false; }
      this.T.resolve();
      this.clock.start();
      this.pushStates();
    }

    // ---- client side ----
    onStart(m) {
      const d = m.data || {}; const me = this.myPeer();
      if (this.g || m.sameTab || !Array.isArray(d.roster) || !d.roster.some((r) => r[0] === me)) return;
      this.g = d.g; this.host = false; this.hostPeer = m.peer; this.joinedAt = Date.now();
      this.setPres({ g: this.g });
      this.handle({ t: 'error', msg: 'Tournament starting…' });
    }
    async onSt(m) {
      const d = m.data || {};
      if (this.host || d.g !== this.g || d.to !== this.myPeer() || m.peer !== this.hostPeer) return;
      const k = d.s; const P = this.parts[k] || (this.parts[k] = { n: d.n, got: 0, a: [] });
      if (P.a[d.i] == null) { P.a[d.i] = d.d; P.got++; }
      if (P.got < P.n) return;
      delete this.parts[k];
      for (const key in this.parts) if (+key < k) delete this.parts[key];
      if (k < this.lastSeq) return;
      this.lastSeq = k;
      try {
        const view = JSON.parse(await gunz(P.a.join('')));
        if (k < this.lastSeq) return;
        this.handle({ t: 'state', view, deadline: d.dl ? Date.now() + d.dl : 0, now: Date.now(), quiet: !!d.q });
      } catch (e) { console.error(e); }
    }
  }

  window.AB_NET = (handle, nameFn, room) => new RoomConn(handle, nameFn, room);
})();
