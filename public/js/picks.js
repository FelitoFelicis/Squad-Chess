/* Choices shown directly on the arena (no window, no backdrop), in this order:
   1. target mode: "click a unit" / "pick an item" (S.target, started by shop buys, rewards, events)
   2. reward pick after a duel (opens as soon as the battle ends)
   3. global event (altar / merchant / treasure)
   4. level-up choice (class / trait / mastery) */
(function () {
  const { $, S } = SC;

  const owned = () => SC.me().board.filter(Boolean);
  const itemName = (it) => `${SC.icon(AB.ITEMS[it.id].icon)} <span style="color:${SC.RAR(it.r).color}">${SC.RAR(it.r).name} ${AB.ITEMS[it.id].name}</span>`;

  // ---------- target mode ----------
  // o = { need: 'unit' | 'item', title, pick(loc, itemIdx) }
  // need 'unit' opens the squad view (all unit info windows side by side) to pick from.
  SC.startTarget = (o) => {
    S.target = o; S.selected = null;
    if (S.battle) SC.closeBattle(); else SC.renderAll();
  };
  SC.endTarget = () => { S.target = null; SC.renderAll(); };

  function nextUpgradeUid() {
    const all = owned();
    if (S.upUid) { const u = all.find((x) => x.uid === S.upUid); if (u && u.pend && u.pend.length) return u.uid; S.upUid = null; }
    const u = all.find((x) => x.pend && x.pend.length && !S.upDismissed.has(x.uid + ':' + x.pend[0]));
    return u ? u.uid : null;
  }

  SC.renderPicks = () => {
    const P = $('#picks'), m = SC.me(), B = S.battle;
    const hide = () => { P.className = ''; P.innerHTML = ''; };
    if (!m || S.awaitPick || (B && !B.done)) return hide();
    if (S.target && !B) return targetHtml(P);
    S.target = null;
    if (m.pendingReward) return rewardHtml(P, m.pendingReward);
    if (B) return hide();
    if (m.pendingEvent && m.pendingEvent.revealed) { revealedPick(m.pendingEvent); return targetHtml(P); }
    if (m.pendingEvent) return eventHtml(P, m.pendingEvent);
    const uid = nextUpgradeUid();
    if (uid) { S.upUid = uid; return upgradeHtml(P, uid); }
    hide();
  };
  // Is a choice open on the arena? (hides the action bar)
  SC.picking = () => { const m = SC.me(); return !!(m && (S.target || m.pendingReward || m.pendingEvent || S.upUid)); };

  function show(P, cls, title, cards, extra) {
    P.className = 'show ' + cls;
    const res = S.battle && S.battle.done ? `<div class="pk-res">${$('#bResult').innerHTML}</div>` : '';
    P.innerHTML = `${res}<div class="pk-title">${title}</div>${cards ? `<div class="pk-cards">${cards}</div>` : ''}<div class="pk-extra">${extra || ''}</div>`;
  }

  function targetHtml(P) {
    const T = S.target, m = SC.me();
    if (T.need === 'unit') { P.className = ''; P.innerHTML = ''; return; } // the squad view shows the choice
    let list = '';
    if (T.need === 'item') {
      list = '<div class="pk-items">';
      m.board.forEach((u, i) => {
        if (!u || !u.items.length) return;
        list += `<div class="pk-iu">${SC.sprite(u.type, '', u.lvl)}${u.items.map((it, j) => `<button class="pk-it" style="--rc:${SC.RAR(it.r).color}" data-ti="board:${i}:${j}">${itemName(it)}${it.lvl > 1 ? ' <sup>Lv' + it.lvl + '</sup>' : ''}</button>`).join('')}</div>`;
      });
      list += '</div>';
    }
    show(P, 'target', T.title, '', `${list}<button class="pbtn dim" id="pkBack">${SC.icon('back')} Back</button>`);
    SC.$$('[data-ti]', P).forEach((b) => (b.onclick = () => { const [zone, i, j] = b.dataset.ti.split(':'); T.pick({ zone, i: +i }, +j); }));
    $('#pkBack').onclick = () => { SC.sfx('click'); SC.endTarget(); };
  }

  function rewardHtml(P, R) {
    const rar = SC.RAR(R.rarity), first = !owned().length;
    const title = R.forced ? (first ? 'Choose your first unit' : 'Choose a new unit') : `<span style="color:${rar.color}">${rar.name}</span> loot`;
    const cards = R.options.map((o, i) => SC.card(SC.offerCard(o, { attrs: `data-r="${i}"`, cls: 'pickable-card' }, true))).join('');
    const extra = R.forced ? '' : `<button class="pbtn goldc" data-r="-1">Take ${SC.gold(R.gold)} instead</button>`;
    show(P, 'reward', title, cards, extra);
    SC.$$('[data-r]', P).forEach((c) => (c.onclick = () => {
      const idx = +c.dataset.r, o = R.options[idx];
      if (o && o.kind === 'item') {
        if (!owned().length) return SC.toast('You need a unit first');
        SC.sfx('click');
        return SC.startTarget({ need: 'unit', item: o, title: `Pick the unit that gets the ${itemName(o)}`, pick: (to) => { SC.sfx('buy'); S.target = null; send({ type: 'pickReward', idx, to }); } });
      }
      if (o && o.kind === 'unit' && SC.placeFor() === 'FULL') return SC.sellToPlace(AB.lineOf(o.type), (x) => send(Object.assign({ type: 'pickReward', idx }, x)));
      SC.sfx(idx < 0 ? 'sell' : 'buy'); send({ type: 'pickReward', idx });
    }));
  }

  function eventHtml(P, E) {
    const d = AB.EVENTS[E.kind];
    const cards = E.choices.map((c, i) => SC.card(SC.eventCard(c, { attrs: `data-e="${i}"`, cls: 'pickable-card' }))).join('');
    show(P, 'event', `${SC.icon(d.icon)} ${d.name}<div class="pk-sub">${d.text}</div>`, cards, `<button class="pbtn dim" id="pkSkip">Skip</button>`);
    SC.$$('[data-e]', P).forEach((c) => (c.onclick = () => {
      const choice = +c.dataset.e, ch = E.choices[choice];
      SC.sfx('click');
      if (ch.need === 'item') {
        return SC.startTarget({ need: 'item', title: `Pick the item you trade for the ${itemName(ch.item)}`,
          pick: (to, item) => { SC.sfx('buy'); S.target = null; send({ type: 'event', choice, to, item }); } });
      }
      if (ch.id === 'mystery') { S.awaitPick = true; SC.renderPicks(); return SC.act({ type: 'event', choice, reveal: true }); } // roll it first
      const title = ch.id === 'sacrifice' ? 'Pick the unit you sacrifice. Its items are lost.' : `Pick the unit that gets the ${itemName(ch.item)}`;
      SC.startTarget({ need: 'unit', item: ch.id === 'take' ? ch.item : null, title, pick: (to) => { SC.sfx(ch.id === 'sacrifice' ? 'sell' : 'buy'); S.target = null; send({ type: 'event', choice, to }); } });
    }));
    $('#pkSkip').onclick = () => { SC.sfx('click'); send({ type: 'event', choice: -1 }); };
  }

  // The mystery item was rolled: show it and pick its unit right away. Closing skips the event.
  function revealedPick(E) {
    const c = E.choices[0];
    if (S.target && S.target.revealed) return;
    S.target = { need: 'unit', revealed: true, item: c.item, title: `Mystery item: ${itemName(c.item)} ${SC.itemFx(c.item)} Pick the unit that gets it.`,
      pick: (to) => { SC.sfx('buy'); S.target = null; send({ type: 'event', choice: 0, to }); },
      onClose: () => { S.target = null; send({ type: 'event', choice: -1 }); } };
    S.selected = null;
  }

  function upgradeHtml(P, uid) {
    const u = owned().find((x) => x.uid === uid);
    const L = u.pend[0], opts = AB.upgradeOptions(u, L), b = AB.baseDef(u.type);
    if (!opts.length) { send({ type: 'upgrade', uid, idx: 0 }); return; }
    const what = L === 2 ? 'choose a class' : L <= 4 ? 'choose a trait' : 'choose a mastery';
    show(P, 'upgrade', `${b.name} reached Lv${L}: ${what}`, opts.map((o, i) => SC.card(SC.upgradeCard(o, u, { attrs: `data-i="${i}"`, cls: 'pickable-card' }))).join(''),
      `<button class="pbtn dim" id="pkLater">Later</button>`);
    SC.$$('[data-i]', P).forEach((c) => (c.onclick = () => { SC.sfx('merge'); S.upUid = null; send({ type: 'upgrade', uid, idx: +c.dataset.i }); }));
    $('#pkLater').onclick = () => { S.upDismissed.add(uid + ':' + L); S.upUid = null; SC.renderAll(); };
  }

  // Send a pick. If the battle result is still on screen, leave it first.
  function send(a) {
    S.awaitPick = true;
    if (S.battle) SC.closeBattle();
    SC.renderPicks(); SC.renderSquadView();
    SC.act(a);
  }
})();
