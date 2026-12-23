/* Picks. Every choice uses the same view: the offer cards in the dock (bottom bar) and the squad view
   (all unit info windows side by side) to choose the unit. In order:
   1. S.target: an explicit pick started by the client (which item a new item replaces)
   2. loot after a fight (item cards, or gold instead)
   3. global event (altar / merchant / treasure, a revealed mystery item)
   A pick spec: { title, cards, extra, bind(root), unitOk(u, i) -> { ok, label }, onUnit(loc, u), itemOk(u, i, j), onItem(loc, j), onClose } */
(function () {
  const { S } = SC;
  const itemName = (it) => { const d = AB.ITEMS[it.id]; return `${SC.icon(d.icon)} <span style="color:${SC.RAR(d.r).color}">${d.name}</span>`; };
  SC.itemName = itemName;

  SC.startTarget = (o) => { S.target = o; if (S.battle && S.battle.done) SC.closeBattle(); else SC.renderAll(); };
  SC.endTarget = () => { S.target = null; SC.renderAll(); };
  SC.currentPick = () => {
    const m = SC.me(); if (!m || S.awaitPick) return null;
    if (S.target) return S.target;
    if (m.pendingReward) return rewardPick(m.pendingReward);
    if (S.battle) return null;
    if (m.pendingEvent) return eventPick(m.pendingEvent);
    return null;
  };
  SC.picking = () => !!SC.currentPick();

  // Option cards; S.pickSel = the chosen one (units then answer to it).
  const optCards = (list, card) => list.map((o, i) => SC.card(card(o, { attrs: `data-opt="${i}"`, cls: 'pickable-card' + (S.pickSel === i ? ' chosen' : '') }))).join('');
  const bindOpts = (root, onOpt) => SC.$$('[data-opt]', root).forEach((c) => (c.onclick = () => { SC.sfx('click'); onOpt(+c.dataset.opt); }));
  const choose = (i) => { S.pickSel = i; SC.renderDock(); SC.renderSquadView(); };
  // A unit's answer to an item: can it take it, and does it replace one?
  const itemOk = (it) => (u) => AB.hasItem(u, it.id) ? { ok: false, label: 'Already carries it' } : AB.isFull(u) ? { ok: true, label: 'Replaces an item' } : { ok: true, label: 'Gets it' };
  // Give an item to a unit: a full unit first picks the item it loses. done(replace) sends the action.
  SC.giveItem = (it, loc, u, done) => {
    if (!AB.isFull(u)) return done(undefined);
    S.target = { title: `${AB.UNITS[u.type].name} has no free item slot. Pick the item that ${itemName(it)} replaces. The old item is destroyed.`,
      unitOk: (x) => (x === u ? { ok: false, wait: true, label: 'Pick the item to replace' } : { ok: false, label: '' }),
      itemOk: (x, i) => i === loc.i, onItem: (l, j) => { S.target = null; done(j); }, onClose: () => SC.endTarget() };
    SC.renderAll();
  };

  function rewardPick(R) {
    const o = R.options[S.pickSel];
    const rar = SC.RAR(R.rarity);
    return {
      title: `<span style="color:${rar.color}">${rar.name}</span> loot: pick an item, then the unit that gets it`,
      cards: optCards(R.options, (x, e) => SC.itemCard(x, e)),
      extra: `<button class="pbtn goldc" id="pkGold">Take ${SC.gold(R.gold)} instead</button>`,
      bind: (root) => { bindOpts(root, choose); SC.$('#pkGold', root).onclick = () => { SC.sfx('sell'); send({ type: 'pickReward', idx: -1 }); }; },
      unitOk: o ? itemOk(o) : () => ({ ok: false, wait: true, label: '' }),
      onUnit: (loc, u) => SC.giveItem(o, loc, u, (replace) => { SC.sfx('buy'); send({ type: 'pickReward', idx: S.pickSel, to: loc, replace }); }),
      onClose: () => { SC.sfx('sell'); send({ type: 'pickReward', idx: -1 }); },
    };
  }

  function eventPick(E) {
    const d = AB.EVENTS[E.kind], skip = () => send({ type: 'event', choice: -1 });
    if (E.choices.length === 1) S.pickSel = 0;
    const c = E.choices[S.pickSel];
    const P = {
      title: `${SC.icon(d.icon)} <b>${d.name}</b> ${d.text}`,
      cards: optCards(E.choices, (x, e) => SC.eventCard(x, e)),
      extra: '<button class="pbtn dim" id="pkSkip">Skip</button>',
      bind: (root) => {
        bindOpts(root, (i) => { if (E.choices[i].id === 'mystery') { S.awaitPick = true; SC.renderAll(); return SC.act({ type: 'event', choice: i, reveal: true }); } choose(i); });
        SC.$('#pkSkip', root).onclick = () => { SC.sfx('click'); skip(); };
      },
      unitOk: () => ({ ok: false, wait: true, label: '' }),
      onClose: skip,
    };
    if (!c) return P;
    if (c.id === 'sacrifice') {
      P.unitOk = (u) => (u.lvl >= SC.C.MAX_LEVEL ? { ok: false, label: 'Max level' } : { ok: true, label: `Sacrifice: reborn as Lv${u.lvl + 1}` });
      P.onUnit = (loc) => { SC.sfx('sell'); send({ type: 'event', choice: S.pickSel, to: loc }); };
    } else if (c.id === 'trade') {
      P.unitOk = null;
      P.itemOk = (u, i, j) => AB.ITEMS[u.items[j].id].r < 4;
      P.onItem = (loc, j) => { SC.sfx('buy'); send({ type: 'event', choice: S.pickSel, to: loc, item: j }); };
    } else if (c.item) {
      P.unitOk = itemOk(c.item);
      P.onUnit = (loc, u) => SC.giveItem(c.item, loc, u, (replace) => { SC.sfx('buy'); send({ type: 'event', choice: S.pickSel, to: loc, replace }); });
    }
    return P;
  }

  // Send a pick. If the battle result is still on screen, leave it first.
  function send(a) {
    S.awaitPick = true; S.pickSel = null; S.target = null;
    if (S.battle) SC.closeBattle(); else SC.renderAll();
    SC.act(a);
  }
})();
