// Multiplayer server: static files + WebSocket rooms (matchmaking queue and 4-digit friend lobbies).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const AB = require('../shared/engine.js');
const C = AB.CONFIG;

const PORT = process.env.PORT || 8080;
const ROOT = path.join(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };

const server = http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/') url = '/public/index.html';
  else if (!url.startsWith('/shared/')) url = '/public' + url;
  const file = path.normalize(path.join(ROOT, url));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
const clients = new Map(); // token -> client
const rooms = new Map();   // id -> room
const queues = new Map();  // size -> room waiting
let roomSeq = 1;

function send(c, msg) { if (c && c.ws && c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); }
function newCode() { let c; do { c = String(1000 + Math.floor(Math.random() * 9000)); } while ([...rooms.values()].some((r) => r.code === c && !r.T)); return c; }

function createRoom(kind, size, opts) {
  const r = { id: roomSeq++, kind, size, code: kind === 'lobby' ? newCode() : null, rounds: (opts && opts.rounds) || C.DEFAULT_LENGTH, timer: opts && opts.timer != null ? opts.timer : C.DEFAULT_TIMER, host: null, members: [], T: null, clock: null, wait: null, startAt: 0 };
  rooms.set(r.id, r);
  return r;
}
function lobbyInfo(r) {
  return { t: 'lobby', kind: r.kind, code: r.code, size: r.size, rounds: r.rounds, timer: r.timer, host: r.host, players: r.members.map((tk) => ({ name: clients.get(tk).name, me: false, token: tk === r.host ? 'host' : '' })), startAt: r.startAt, max: C.MAX_HUMANS };
}
function broadcastLobby(r) { const info = lobbyInfo(r); for (const tk of r.members) send(clients.get(tk), Object.assign({}, info, { isHost: tk === r.host })); }

function joinRoom(c, r) {
  leaveRoom(c);
  if (r.members.length >= C.MAX_HUMANS) return send(c, { t: 'error', msg: 'Room is full (' + C.MAX_HUMANS + ' players).' });
  r.members.push(c.token); c.room = r.id;
  if (!r.host) r.host = c.token;
  broadcastLobby(r);
  if (r.kind === 'queue' && r.members.length >= C.MAX_HUMANS) startRoom(r);
}
function leaveRoom(c) {
  const r = rooms.get(c.room); c.room = null;
  if (!r) return;
  if (r.T) { const p = r.T.byId.get(c.token); if (p) p.away = true; checkRound(r); return; }
  r.members = r.members.filter((t) => t !== c.token);
  if (r.host === c.token) r.host = r.members[0] || null;
  if (!r.members.length) { clearTimeout(r.wait); rooms.delete(r.id); if (queues.get(r.size) === r) queues.delete(r.size); }
  else broadcastLobby(r);
}

function startRoom(r) {
  if (r.T) return;
  clearTimeout(r.wait);
  if (queues.get(r.size) === r) queues.delete(r.size);
  r.T = new AB.Tournament({ size: r.size, rounds: r.rounds, timer: r.timer, humans: r.members.map((tk) => ({ id: tk, name: clients.get(tk).name })) });
  r.T.start();
  r.clock = new AB.RoundClock(r.T, { force: (p) => { r.T.act(p.id, { type: 'ready' }); sendState(r, p.id, false); }, check: () => checkRound(r) });
  r.clock.start();
  pushStates(r);
}
function sendState(r, tk, quiet) { const c = clients.get(tk); if (c && c.room === r.id) send(c, { t: 'state', view: r.T.view(tk), deadline: r.T.deadline, now: Date.now(), quiet }); }
function pushStates(r) {
  for (const tk of r.members) sendState(r, tk, false);
}
function connectedHumans(r) { return r.members.filter((tk) => { const c = clients.get(tk); return c && c.room === r.id && c.ws && c.ws.readyState === 1; }); }
function checkRound(r) {
  if (!r.T || r.T.ended) return;
  const live = connectedHumans(r);
  if (!live.length) return; // nobody watching: the room expires later
  if (live.every((tk) => r.T.byId.get(tk).ready)) resolveRoom(r);
  else { const n = live.filter((tk) => r.T.byId.get(tk).ready).length; for (const tk of live) send(clients.get(tk), { t: 'ready', n, of: live.length }); }
}
function resolveRoom(r) {
  if (!r.T || r.T.ended) return;
  r.clock.stop();
  // players without a connection play on autopilot
  for (const tk of r.members) { const c = clients.get(tk); const p = r.T.byId.get(tk); if (!c || c.room !== r.id || !c.ws || c.ws.readyState !== 1) { p.bot = true; r.T.botPrep(p); p.bot = false; } }
  r.T.resolve();
  if (r.T.ended) { pushStates(r); setTimeout(() => rooms.delete(r.id), 30 * 60 * 1000); return; }
  r.clock.start();
  pushStates(r);
  if (!connectedHumans(r).length && Date.now() - (r.lastSeen || 0) > 5 * 60 * 1000) { r.clock.stop(); rooms.delete(r.id); }
}

wss.on('connection', (ws) => {
  let c = null;
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.t === 'hello') {
      const tk = typeof m.token === 'string' && m.token.length >= 8 ? m.token.slice(0, 64) : Math.random().toString(36).slice(2) + Date.now().toString(36);
      c = clients.get(tk) || { token: tk, room: null };
      if (c.ws && c.ws !== ws) try { c.ws.close(); } catch (e) {}
      c.ws = ws; c.name = String(m.name || 'Player').replace(/[<>]/g, '').slice(0, 18) || 'Player';
      clients.set(tk, c);
      send(c, { t: 'welcome', token: tk, config: { sizes: C.SIZES, maxHumans: C.MAX_HUMANS } });
      const r = rooms.get(c.room);
      if (r) { r.lastSeen = Date.now(); if (r.T) { const p = r.T.byId.get(tk); if (p) p.away = false; pushStates(r); } else broadcastLobby(r); }
      return;
    }
    if (!c) return;
    const r = rooms.get(c.room);
    if (r) r.lastSeen = Date.now();
    switch (m.t) {
      case 'queue': {
        const size = C.SIZES.includes(+m.size) ? +m.size : 128;
        let q = queues.get(size);
        if (!q) { q = createRoom('queue', size); queues.set(size, q); q.startAt = Date.now() + C.QUEUE_WAIT * 1000; q.wait = setTimeout(() => startRoom(q), C.QUEUE_WAIT * 1000); }
        joinRoom(c, q); break;
      }
      case 'createLobby': {
        const size = C.SIZES.includes(+m.size) ? +m.size : 128;
        const rounds = C.LENGTHS.includes(+m.rounds) ? +m.rounds : C.DEFAULT_LENGTH;
        const timer = C.TIMERS.includes(+m.timer) ? +m.timer : C.DEFAULT_TIMER;
        joinRoom(c, createRoom('lobby', size, { rounds, timer })); break;
      }
      case 'joinLobby': {
        const target = [...rooms.values()].find((x) => x.kind === 'lobby' && x.code === String(m.code) && !x.T);
        if (!target) send(c, { t: 'error', msg: 'No open lobby with code ' + String(m.code).slice(0, 4) });
        else joinRoom(c, target);
        break;
      }
      case 'lobbySettings':
        if (r && !r.T && r.host === c.token && r.kind === 'lobby') {
          if (C.SIZES.includes(+m.size)) r.size = +m.size;
          if (C.LENGTHS.includes(+m.rounds)) r.rounds = +m.rounds;
          if (C.TIMERS.includes(+m.timer)) r.timer = +m.timer;
          broadcastLobby(r);
        }
        break;
      case 'startLobby': if (r && !r.T && r.host === c.token) startRoom(r); break;
      case 'leave': leaveRoom(c); send(c, { t: 'left' }); break;
      case 'act': {
        if (!r || !r.T || r.T.ended) break;
        const err = r.T.act(c.token, m.a);
        if (err) send(c, { t: 'error', msg: err });
        sendState(r, c.token, !(m.a && m.a.type === 'ready')); // ready = the fight happened: show it
        if (m.a && m.a.type === 'ready') checkRound(r);
        break;
      }
    }
  });
  ws.on('close', () => { if (c && c.ws === ws) { c.ws = null; const r = rooms.get(c.room); if (r && !r.T) leaveRoom(c); else if (r) checkRound(r); } });
});

server.listen(PORT, () => console.log('Auto battler running on http://localhost:' + PORT));
