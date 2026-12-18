/* Squad Chess client — core: shared state and tiny helpers.
   Every other file in js/ adds its functions to the global SC object.
   Load order: core, icons, ui, audio, net, hud, squad, info, dock, picks, battle, end, menu, main. */
/* global AB */
window.SC = (function () {
  const SC = {};
  SC.C = AB.CONFIG;
  SC.$ = (s, root) => (root || document).querySelector(s);
  SC.$$ = (s, root) => Array.from((root || document).querySelectorAll(s));
  SC.el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  SC.esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let store; try { store = window.localStorage; store.getItem('x'); } catch (e) { store = {}; }
  SC.store = store;
  SC.OFFLINE = !!window.AB_OFFLINE;

  // All mutable client state lives here.
  SC.S = {
    conn: null,            // LocalConn | NetConn | RoomConn
    view: null,            // latest tournament view for this player
    deadline: 0, clockOffset: 0,
    selected: null,        // uid of the selected unit: the shop buys for it (there is always one)
    detail: false,         // info window of the selected unit open
    lastReplayRound: 0, lastEvent: null,
    simulating: false,     // local round is being resolved
    battle: null,          // running/finished replay, null when preparing
    squadView: false,      // all unit info windows side by side (Squad button)
    target: null,          // explicit pick (see picks.js), e.g. the item a new item replaces
    pickSel: null, pickKey: '', // chosen offer of the open loot / event pick
    lastNotice: 0,         // last engine notice shown as a toast
    awaitPick: false,      // a pick was sent, wait for the next state
    speed: +(store.abSpeed || 2),
  };
  SC.me = () => SC.S.view && SC.S.view.me;
  SC.act = (a) => SC.S.conn && SC.S.conn.act(a);

  SC.show = (id) => SC.$$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  let toastT;
  SC.toast = (msg) => { const t = SC.$('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => (t.style.display = 'none'), 2600); };
  return SC;
})();
