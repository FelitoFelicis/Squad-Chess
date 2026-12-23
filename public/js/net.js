/* Connections. LocalConn = singleplayer in this tab. NetConn = node server (WebSocket).
   RoomConn (artifact-room.js, window.AB_NET) = hosted multiplayer. All expose act(a) and leave(). */
(function () {
  const { $, S } = SC;
  class LocalConn {
    constructor(size, rounds, name, timer) {
      this.T = new AB.Tournament({ size, rounds, timer, humans: [{ id: 'me', name }] });
      this.T.start();
      this.local = true;
      this.clock = new AB.RoundClock(this.T, { force: () => this.act({ type: 'ready' }), check: () => {} });
      this.clock.start();
      setTimeout(() => SC.onState(this.T.view('me'), this.T.deadline, false), 0);
    }
    act(a) {
      const err = this.T.act('me', a);
      if (err) SC.toast(err === 'FULL' ? 'Your field is full: sell a unit to make room' : err);
      if (a.type === 'ready' && this.T.byId.get('me').ready) {
        S.simulating = true; this.clock.stop(); SC.renderAction();
        setTimeout(() => { if (S.conn !== this) return; this.T.resolve(); this.clock.start(); S.simulating = false; SC.onState(this.T.view('me'), this.T.deadline, false); }, 40);
      } else SC.onState(this.T.view('me'), this.T.deadline, true);
    }
    leave() { this.clock.stop(); }
  }
  class NetConn {
    constructor(onOpen) {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      this.ws = new WebSocket(proto + '://' + location.host);
      this.ws.onopen = () => this.ws.send(JSON.stringify({ t: 'hello', token: SC.store.abToken, name: SC.myName() }));
      this.ws.onmessage = (ev) => SC.handleMsg(JSON.parse(ev.data), this);
      this.ws.onclose = () => {
        $('#netStatus').textContent = 'Disconnected from server.';
        if (S.conn === this) { SC.toast('Connection lost. Reconnecting…'); setTimeout(() => { if (S.conn === this) S.conn = new NetConn(); }, 2000); }
      };
      this.onOpen = onOpen;
    }
    send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
    act(a) { this.send({ t: 'act', a }); }
    leave() { this.send({ t: 'leave' }); }
  }
  SC.LocalConn = LocalConn;

  SC.handleMsg = (m, c) => {
    if (m.t === 'welcome') { SC.store.abToken = m.token; $('#netStatus').textContent = 'Connected.'; if (c.onOpen) { c.onOpen(c); c.onOpen = null; } }
    else if (m.t === 'lobby') SC.renderLobby(m);
    else if (m.t === 'state') { S.clockOffset = m.now - Date.now(); SC.onState(m.view, m.deadline, !!m.quiet); }
    else if (m.t === 'ready') { if (S.view) { S.view.humansReady = m.n; S.view.humans = m.of; if (!S.battle) SC.renderAction(); } }
    else if (m.t === 'error') SC.toast(m.msg);
    else if (m.t === 'left') { SC.stopLobbyTimer(); S.view = null; SC.show('menu'); }
  };
  SC.myName = () => { const n = $('#name').value.trim() || 'Hero'; SC.store.abName = n; return n; };
  // lan: use the LAN hub (desktop app) instead of the online room.
  SC.net = (cb, lan) => {
    if (window.AB_NET) {
      if (!S.conn || !S.conn.room || S.conn.lan !== !!lan) {
        if (S.conn && S.conn.room) S.conn.leave();
        S.conn = window.AB_NET(SC.handleMsg, SC.myName, lan ? window.AB_LAN : null);
      }
      $('#netStatus').textContent = 'Connecting…';
      return S.conn.ready.then(() => { $('#netStatus').textContent = ''; cb(S.conn); }, (e) => { S.conn = null; $('#netStatus').textContent = e.message; });
    }
    if (S.conn && S.conn.ws && S.conn.ws.readyState === 1) return cb(S.conn);
    if (location.protocol === 'file:') return SC.toast('Multiplayer needs the server: run "npm start" and open http://localhost:8080');
    $('#netStatus').textContent = 'Connecting…';
    S.conn = new NetConn(cb);
  };
})();
