/* Menu, lobby, options window, quick buttons (fullscreen, mute, options). */
(function () {
  const { $, S, C, esc, store } = SC;

  // quick buttons
  const syncMute = () => ($('#qMute').innerHTML = SC.icon(store.abMute === '1' ? 'mute' : 'sound'));
  $('#qFull').innerHTML = SC.icon('full'); $('#qOpt').innerHTML = SC.icon('gear'); $('#optClose').innerHTML = SC.icon('x'); syncMute();
  $('#qMute').onclick = () => { store.abMute = store.abMute === '1' ? '0' : '1'; syncMute(); SC.sfx('click'); };
  $('#qFull').onclick = () => {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else (document.documentElement.requestFullscreen() || Promise.resolve()).catch(() => SC.toast('Fullscreen is blocked in this view'));
    } catch (e) { SC.toast('Fullscreen is blocked in this view'); }
  };

  // options window: same for menu and game. Quit leaves the tournament (game) or closes the app (desktop exe).
  SC.openOptions = (on) => {
    const inGame = $('#game').classList.contains('active');
    $('#btnQuit').style.display = inGame || window.SC_EXE ? '' : 'none';
    $('#btnQuit span').textContent = inGame ? 'Quit to menu' : 'Quit game';
    $('#optWin').classList.toggle('show', on);
  };
  $('#qOpt').onclick = () => { SC.sfx('click'); SC.openOptions(!$('#optWin').classList.contains('show')); };
  $('#optClose').onclick = () => { SC.sfx('click'); SC.openOptions(false); };
  $('#optWin').addEventListener('pointerdown', (e) => { if (e.target.id === 'optWin') SC.openOptions(false); });
  // Main menu Quit: only in the desktop app (a browser tab can't close itself).
  $('#btnExit').style.display = window.SC_EXE ? '' : 'none';
  $('#btnExit').onclick = () => { if (window.scQuit) window.scQuit(); else window.close(); };
  $('#btnQuit').onclick = () => {
    SC.openOptions(false);
    if (!$('#game').classList.contains('active')) { if (window.SC_EXE) { if (window.scQuit) window.scQuit(); else window.close(); } return; }
    SC.quitToMenu();
  };
  SC.quitToMenu = () => {
    if (S.battle) SC.closeBattle();
    if (S.conn && S.conn.leave) S.conn.leave();
    S.conn = null; S.view = null; S.battle = null; S.target = null; S.selected = null; S.lastReplayRound = 0;
    SC.show('menu'); openPanel(null);
  };

  // menu icons (pixel / sprite icons, no emoji)
  SC.$$('[data-ic]').forEach((n) => (n.innerHTML = SC.icon(n.dataset.ic)));

  // segmented pickers
  const pickVal = (k) => +$(`[data-pick="${k}"] .seg .on`).dataset.v;
  SC.$$('.pick .seg').forEach((seg) => seg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    SC.$$('button', seg).forEach((x) => x.classList.toggle('on', x === b)); SC.sfx('click');
    if (seg.closest('[data-pick="optSpeed"]')) { store.abSpeed = b.dataset.v; S.speed = +b.dataset.v; }
  }));
  const openPanel = (id) => { SC.$$('#menu .menu-panel.sub').forEach((p) => p.classList.toggle('show', p.id === id)); $('#menuMain').style.display = id ? 'none' : ''; };
  SC.openPanel = openPanel;
  SC.$$('[data-open]').forEach((b) => (b.onclick = () => { SC.sfx('click'); openPanel(b.dataset.open); }));
  $('#btnOptions').onclick = () => { SC.sfx('click'); SC.openOptions(true); };
  $('#optVol').value = store.abVol || 60; $('#optVol').oninput = (e) => { store.abVol = e.target.value; };
  $('#optAutoSkip').checked = store.abAutoSkip === '1'; $('#optAutoSkip').onchange = (e) => { store.abAutoSkip = e.target.checked ? '1' : '0'; };
  SC.$$('[data-pick="optSpeed"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(store.abSpeed || 2)));

  $('#name').value = store.abName || '';
  $('#btnSolo').onclick = () => { SC.sfx('ready'); S.conn = new SC.LocalConn(pickVal('soloSize'), pickVal('soloLen'), SC.myName(), pickVal('soloTimer')); };
  $('#btnQueue').onclick = () => SC.net((c) => c.send({ t: 'queue', size: pickVal('mpSize') }));
  $('#btnCreate').onclick = () => SC.net((c) => c.send({ t: 'createLobby', size: pickVal('mpSize'), rounds: C.DEFAULT_LENGTH }));
  $('#btnJoin').onclick = () => { const code = $('#code').value.trim(); if (!/^\d{4}$/.test(code)) return SC.toast('Enter the 4-digit room code'); SC.net((c) => c.send({ t: 'joinLobby', code })); };
  $('#btnLeave').onclick = () => { if (S.conn) S.conn.leave(); if (location.hash) history.replaceState(null, '', location.pathname + location.search); SC.show('menu'); };
  $('#btnStartLobby').onclick = () => S.conn.send({ t: 'startLobby' });
  $('#btnMenu').onclick = () => SC.quitToMenu();
  if (SC.OFFLINE && !window.AB_NET) $('#pMulti').innerHTML = '<h2>Multiplayer</h2><p class="muted">This copy is singleplayer only. Run the server version (npm start) for queues and 4-digit friend lobbies.</p>' + `<button class="mb dim back">${SC.icon('back')}Back</button>`;
  // LAN (desktop app, or a page served by its hub): host a lobby, see open lobbies on the network, join by IP.
  const lanJoin = (host, code) => { window.AB_LAN.host = host || null; SC.net((c) => c.send({ t: 'joinLobby', code }), true); };
  if (window.AB_LAN && window.AB_NET) fetch('/lan/info').then((r) => r.json()).then((info) => {
    SC.LAN = info; $('#lanBox').classList.add('on');
    $('#btnLanHost').onclick = () => { SC.sfx('click'); window.AB_LAN.host = null; SC.net((c) => c.send({ t: 'createLobby', size: pickVal('mpSize'), rounds: C.DEFAULT_LENGTH }), true); };
    $('#btnLanJoin').onclick = () => {
      const ip = $('#lanIp').value.trim(), code = $('#lanCode').value.trim();
      if (!ip || !/^\d{4}$/.test(code)) return SC.toast('Enter the host IP and the 4-digit lobby code');
      lanJoin(/:\d+$/.test(ip) ? ip : ip + ':' + info.port, code);
    };
    const poll = () => {
      if (!$('#pMulti').classList.contains('show')) return;
      fetch('/lan/games').then((r) => r.json()).then((gs) => {
        $('#lanGames').innerHTML = gs.length ? gs.map((g, i) => `<div class="lanrow"><span>${esc(g.name)} · <b class="num">${g.players}</b> ${g.players === 1 ? 'player' : 'players'} · code <b class="num">${esc(g.code)}</b></span><button class="pbtn small" data-lan="${i}">Join</button></div>`).join('') : 'No open LAN lobbies found yet.';
        SC.$$('[data-lan]').forEach((b) => (b.onclick = () => { const g = gs[+b.dataset.lan]; lanJoin(g.host, g.code); }));
      }).catch(() => {});
    };
    setInterval(poll, 2000); poll();
  }).catch(() => {});
  // Opened from an invite link: join that lobby right away.
  const inv = /room=(\d{4})/.exec(location.hash);
  if (inv && (window.AB_NET || !SC.OFFLINE)) setTimeout(() => SC.net((c) => c.send({ t: 'joinLobby', code: inv[1] })), 300);
  SC.$$('#menu .back').forEach((b) => (b.onclick = () => { SC.sfx('click'); openPanel(null); }));

  // lobby
  let lobbyTimer;
  SC.stopLobbyTimer = () => clearInterval(lobbyTimer);
  SC.renderLobby = (m) => {
    SC.show('lobby');
    $('#lobbyTitle').textContent = m.kind === 'lobby' ? 'Friend lobby' : 'Matchmaking queue';
    $('#lobbyCode').textContent = m.code || '';
    $('#lobbyCode').style.display = m.code ? '' : 'none';
    // Invite link: the room code rides in the URL (#room=1234); opening it joins the lobby.
    const canLink = m.code && /^https?:$/.test(location.protocol) && !window.claude && !window.SC_EXE && !(S.conn && S.conn.lan);
    $('#btnInvite').style.display = canLink ? '' : 'none';
    if (canLink) {
      if (location.hash !== '#room=' + m.code) history.replaceState(null, '', '#room=' + m.code);
      $('#btnInvite').onclick = () => { const url = location.href; (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => SC.toast('Invite link copied: send it to your friends'), () => SC.toast(url)); };
    }
    $('#lobbyPlayers').innerHTML = m.players.map((p) => `<li>${esc(p.name)}${p.token === 'host' ? ' <span class="badge CH">HOST</span>' : ''}</li>`).join('');
    const host = m.isHost && m.kind === 'lobby';
    const timerName = (t) => (t ? t + 's' : 'Off');
    $('#lobbySettings').innerHTML = host
      ? `<div class="row">Size <select id="lsSize">${C.SIZES.map((s) => `<option ${s === m.size ? 'selected' : ''}>${s}</option>`).join('')}</select> Rounds <select id="lsLen">${C.LENGTHS.map((s) => `<option ${s === m.rounds ? 'selected' : ''}>${s}</option>`).join('')}</select> Timer <select id="lsTimer">${C.TIMERS.map((s) => `<option value="${s}" ${s === m.timer ? 'selected' : ''}>${timerName(s)}</option>`).join('')}</select></div>`
      : `<div class="muted">${m.size} players · ${m.rounds} rounds · timer ${timerName(m.timer)}</div>`;
    if (host) $('#lsSize').onchange = $('#lsLen').onchange = $('#lsTimer').onchange = () => S.conn.send({ t: 'lobbySettings', size: +$('#lsSize').value, rounds: +$('#lsLen').value, timer: +$('#lsTimer').value });
    $('#btnStartLobby').style.display = host ? '' : 'none';
    clearInterval(lobbyTimer);
    const info = () => {
      let s = `${m.players.length}/${m.max} humans — ${m.size - m.players.length} bots will fill the bracket.`;
      if (m.kind === 'queue') s += ` Starting in ${Math.max(0, Math.ceil((m.startAt - Date.now() - S.clockOffset) / 1000))}s…`;
      else if (m.code && S.conn && S.conn.lan) s += SC.LAN && SC.LAN.ips && SC.LAN.ips.length ? ` LAN game: friends on your network see it under Multiplayer, or join with IP ${SC.LAN.ips[0]} and code ${m.code}.` : ' LAN game: friends on your network see it under Multiplayer.';
      else if (m.code) s += $('#btnInvite').style.display === '' ? ' Send the invite link to your friends.' : ' Share the code with your friends.';
      $('#lobbyInfo').textContent = s;
    };
    info(); lobbyTimer = setInterval(info, 500);
  };
})();
