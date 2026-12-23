/* State flow: every new view goes through onState → renderAll (or a battle replay first). */
(function () {
  const { $, S } = SC;
  SC.onState = (v, dl, quiet) => {
    SC.stopLobbyTimer();
    const prevRound = S.view ? S.view.round : 0;
    S.view = v; S.deadline = dl || 0; S.awaitPick = false;
    const pk = JSON.stringify([v.me.pendingReward, v.me.pendingEvent]); // a new loot or event resets the chosen offer
    if (pk !== S.pickKey) { S.pickKey = pk; S.pickSel = null; }
    if (v.ended && !S.battle && (!v.last || S.lastReplayRound >= v.last.round || !v.last.replay)) return SC.renderEnd();
    if ($('.screen.active').id !== 'game') SC.show('game');
    if (v.last && v.last.replay && v.last.round > S.lastReplayRound && (!quiet || prevRound !== v.round)) {
      S.lastReplayRound = v.last.round;
      if (S.battle) SC.closeBattle();
      renderPanels();
      SC.playBattle(v.last);
      return;
    }
    SC.renderAll();
    SC.showNotice();
    if (v.event && v.event !== S.lastEvent && !S.battle) { S.lastEvent = v.event; SC.toast(v.event); }
  };
  // Engine notices (event results) as a toast, once each.
  SC.showNotice = () => { const n = S.view.me.notice; if (n && n.n !== S.lastNotice && !S.battle) { S.lastNotice = n.n; SC.toast(n.text); } };
  function renderPanels() { SC.renderTop(); SC.renderLeader(); SC.renderHud(); SC.renderDock(); }
  SC.renderAll = () => {
    if (!S.view || (S.view.ended && !S.battle)) return;
    renderPanels();
    if (!S.battle) { SC.renderBoard(); SC.renderOpp(); SC.renderDetail(); }
    SC.renderSquadView();
    SC.renderAction();
  };
  // Round timer: seconds left, then your spare time counting down (orange) until you fight.
  setInterval(() => {
    const e = S.view && S.deadline && !S.battle && $('#timer');
    if (!e) return;
    const left = (S.deadline - Date.now() - S.clockOffset) / 1000, me = S.view.me, spare = me.spare || 0;
    const inSpare = left <= 0 && !me.fought;
    e.classList.toggle('spare', inSpare);
    e.innerHTML = inSpare ? `Spare ${Math.max(0, Math.ceil(spare + left))}s` : `${Math.max(0, Math.ceil(left))}s${me.fought ? '' : `<small> +${Math.floor(spare)}</small>`}`;
  }, 250);

  SC.preload();
  // rejoin a running server game after reload
  if (SC.store.abToken && location.protocol !== 'file:' && !SC.OFFLINE) SC.net(() => {});
})();
