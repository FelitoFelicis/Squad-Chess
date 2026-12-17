/* Squads on the arena (3×3 stone podests each), tooltips, drag & drop, unit picking.
   Unit info windows live in info.js. There is no bench: every unit stands on the field. */
(function () {
  const { $, S, esc } = SC;
  // Grid order as drawn. Position p: column floor(p/3) (0 front, 2 back), lane p%3. g = team group.
  SC.ROWS_L = (g) => [0, 1, 2].map((r) => [6 + r, 3 + r, r].map((x) => x + g * 9)); // left side: back | mid | front
  SC.ROWS_R = (g) => [0, 1, 2].map((r) => [r, 3 + r, 6 + r].map((x) => x + g * 9)); // right side: front | mid | back

  // Is the player choosing something by clicking a unit right now?
  SC.singleRound = () => S.view && S.view.match.type === 'single' && !S.battle && !S.view.me.ready;
  SC.unitPickMode = () => (S.target && S.target.need === 'unit') || (SC.singleRound() && !S.target && !SC.picking());

  SC.unitHtml = (u, i) => {
    const m = SC.me(), pend = u.pend && u.pend.length, champ = SC.singleRound() && m.champion === u.uid;
    const hp = AB.unitSpec(u, m, i).hp;
    return `<div class="unit ${S.selected === u.uid ? 'sel' : ''} ${champ ? 'champ' : ''}" data-drag="board:${i}" data-uid="${u.uid}" data-type="${u.type}" data-tip="unit:${u.uid}">
      ${SC.sprite(u.type, '', u.lvl)}<span class="lv">${u.lvl}</span>${SC.hpBar(100, hp)}
      ${pend ? `<span class="up" data-up="${u.uid}" title="Choose upgrade">${SC.icon('up')}Lv${u.pend[0]}</span>` : ''}
      ${champ ? '<span class="fighter">FIGHTER</span>' : ''}</div>`;
  };

  SC.renderBoard = () => {
    const m = SC.me(), cnt = m.board.filter(Boolean).length, full = cnt >= m.slots, pick = SC.unitPickMode();
    $('#sqMeHead').innerHTML = SC.plate(m.place, m.name, m.power, `<span class="num cnt">${cnt}/${m.slots}</span>`);
    const box = $('#board'); box.className = 'grid';
    let h = '';
    for (const row of SC.ROWS_L(0)) for (const pos of row) {
      const u = m.board[pos];
      h += `<div class="slot ${pos < 3 ? 'front' : ''} ${pick && u ? 'pickable' : ''} ${!u && full ? 'locked' : ''}" data-drop="board:${pos}" data-pos="0:${pos}">${u ? SC.unitHtml(u, pos) : ''}</div>`;
    }
    box.innerHTML = h;
    SC.bindUnitBadges(box);
  };
  SC.bindUnitBadges = (root) => {
    SC.$$('[data-up]', root).forEach((s) => s.addEventListener('pointerdown', (e) => { e.stopPropagation(); SC.sfx('click'); S.upDismissed.clear(); S.upUid = s.dataset.up; SC.renderAll(); }));
  };

  SC.renderOpp = () => {
    const v = S.view, mt = v.match, box = $('#oppBoard');
    let units = [], head = '';
    if (AB.isNeutralType(mt.type)) head = `<span class="nm">${mt.type === 'boss' ? 'Boss' : 'Neutral monsters'}</span>`;
    else if (mt.opp[0]) {
      const o = mt.opp[0];
      units = o.units.slice();
      if (mt.type === 'single') { const c = units.find((u) => u.uid === o.champion) || units[0]; units = c ? [Object.assign({}, c, { pos: 1 })] : []; }
      head = SC.plate(o.place, o.name + (mt.ghost ? ' (ghost)' : ''), o.power) + (mt.opp[1] ? SC.plate(mt.opp[1].place, mt.opp[1].name, mt.opp[1].power) : '');
    }
    $('#sqOppHead').innerHTML = head;
    box.className = 'grid';
    let h = '';
    for (const row of SC.ROWS_R(0)) for (const pos of row) {
      const u = units.find((x) => x.pos === pos);
      h += `<div class="slot ${pos < 3 ? 'front' : ''}">${u ? `<div class="unit still">${SC.sprite(u.type, '', u.lvl)}<span class="lv">${u.lvl}</span>${SC.hpBar(100, AB.baseDef(u.type).hp * (1 + 0.55 * (u.lvl - 1)))}</div>` : ''}</div>`;
    }
    box.innerHTML = h;
  };

  // Name plate above a squad: rank, name, squad rating.
  SC.plate = (place, name, power, extra) => `<span class="plate">${place ? `<b class="num rk">#${place}</b>` : ''}<span class="nm">${esc(name)}</span>${power != null ? SC.rating(power) : ''}${extra || ''}</span>`;

  // ---------- tooltips ----------
  const itemTip = (it) => {
    const d = AB.ITEMS[it.id], R = SC.RAR(it.r), fx = d.aura || d.per;
    let h = `<b style="color:${R.color}">${R.name} ${d.name}</b>${it.lvl > 1 ? ' Lv' + it.lvl : ''}<div class="muted">${SC.itemKind(d)}</div>${SC.itemFx(it)}${SC.explainFx(fx)}`;
    if (d.set) { // set bonus always at the bottom of the tooltip
      const S3 = AB.SETS[d.set];
      h += `<div class="tset"><b>${S3.name}</b>: ${Object.keys(AB.ITEMS).filter((k) => AB.ITEMS[k].set === d.set).map((k) => AB.ITEMS[k].name).join(', ')}<div class="fxs"><span class="aura-l">2 items</span>${SC.chips(S3[2])}</div><div class="fxs"><span class="aura-l">3 items</span>${SC.chips(S3[3])}</div></div>`;
    }
    return h;
  };
  document.addEventListener('pointerover', (e) => {
    const t = e.target.closest('[data-tip]'), tip = $('#tip');
    if (!t || !S.view || drag.active) { tip.style.display = 'none'; return; }
    const [k, a, b] = t.dataset.tip.split(':'), m = SC.me(); let h = '';
    if (k === 'round') h = SC.roundInfo();
    else if (k === 'item') { const u = m.board[+a], it = u && u.items[+b]; if (it) h = itemTip(it); }
    else if (k === 'shop') {
      const o = m.shop[SC.shopList(a)][b];
      if (o && o.kind === 'unit') { const d = AB.UNITS[o.type]; h = `<b>${d.name}</b> Lv${o.lvl} (${d.role})${(d.abilities || []).map((x) => '<div>' + x.desc + '</div>').join('')}${(o.traits || []).map((t) => `<div>${SC.icon(AB.upgradeDef(t).icon)} <b>${AB.upgradeDef(t).name}</b> ${AB.upgradeDef(t).desc}</div>`).join('')}${d.classes ? `<div class="muted">Lv2 classes: ${d.classes.map((c) => AB.UNITS[c].name).join(' or ')}</div>` : ''}`; }
      else if (o && o.kind === 'perk') { const d = AB.PERKS[o.id]; h = `<b>${d.name}</b><div class="muted">Perk: a passive power-up for one unit. Takes no item slot and stacks.</div><div class="fxs">${SC.chips(d.per)}</div>${SC.explainFx(d.per)}`; }
      else if (o && o.kind === 'evolve') { const up = o.up, d = up.kind === 'class' ? { name: AB.UNITS[up.id].name, desc: AB.UNITS[up.id].abilities.map((x) => x.desc).join(' ') } : AB.upgradeDef(up.id); h = `<b>${AB.baseDef(o.type).name} → Lv${o.lvl + 1}: ${d.name}</b><div>${d.desc}</div><div class="muted">Click to evolve your unit.</div>`; }
      else if (o && AB.SPECIALS[o.kind]) h = `<b>${AB.SPECIALS[o.kind].name}</b><div>${AB.SPECIALS[o.kind].desc}</div>`;
      else if (o && o.kind === 'item') h = itemTip(o) + `<div class="muted">Click, then pick the unit that gets it. Item slots: Lv1 unit ${AB.itemCap({ lvl: 1 })}, +${AB.CONFIG.ITEM_SLOTS_PER_LVL} per level.</div>`;
    } else if (k === 'unit') {
      const i = m.board.findIndex((x) => x && x.uid === a), u = m.board[i];
      if (u) { const s = AB.unitSpec(u, m, i); h = `<b>${AB.baseDef(u.type).name}</b> Lv${u.lvl}${SC.stats(s)}<div class="fxs">${SC.specExtras(s)}</div>${u.items.map((it) => `<div class="tipit">${SC.icon(AB.ITEMS[it.id].icon)}${SC.itemFx(it)}</div>`).join('')}<span class="muted">Click for details</span>`; }
    }
    if (!h) { tip.style.display = 'none'; return; }
    tip.innerHTML = h; tip.style.display = 'block';
    const r = t.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - 320, r.left) + 'px';
    tip.style.top = (r.bottom + tip.offsetHeight + 10 > innerHeight ? r.top - tip.offsetHeight - 6 : r.bottom + 6) + 'px';
  });

  // ---------- drag & drop (pointer events: mouse + touch) ----------
  // Sources: data-drag="board:i" | "shopu:i" (unit offers) | "shopi:i" (item offers). Targets: data-drop="board:i".
  const drag = { cur: null, active: false };
  const dropAt = (e) => { const n = document.elementFromPoint(e.clientX, e.clientY); return n && n.closest('[data-drop]'); };
  const loc = (s) => { const [zone, i] = s.split(':'); return { zone, i: +i }; };
  document.addEventListener('pointerdown', (e) => {
    const src = e.target.closest('[data-drag]');
    if (!src || !S.view || S.battle || e.button > 0) return;
    drag.cur = { src: src.dataset.drag, x: e.clientX, y: e.clientY, node: src, ghost: null };
  });
  document.addEventListener('pointermove', (e) => {
    const d = drag.cur; if (!d) return;
    if (!drag.active && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 && !S.target) {
      drag.active = true; $('#tip').style.display = 'none';
      const g = SC.el('div', 'dragghost'), ty = d.node.dataset.type, ic = d.node.querySelector('.art .ico');
      if (ty && SC.img(ty)) g.style.backgroundImage = `url(${SC.img(ty)})`; else if (ic) g.style.backgroundImage = `url("${ic.getAttribute('src')}")`;
      document.body.appendChild(g); d.ghost = g;
    }
    if (drag.active) {
      d.ghost.style.left = e.clientX + 'px'; d.ghost.style.top = e.clientY + 'px';
      SC.$$('.hover').forEach((n) => n.classList.remove('hover'));
      const t = dropAt(e); if (t) t.classList.add('hover');
    }
  });
  document.addEventListener('pointerup', (e) => {
    const d = drag.cur; if (!d) return;
    drag.cur = null;
    SC.$$('.hover').forEach((n) => n.classList.remove('hover'));
    if (!drag.active) return clickOn(d.src);
    drag.active = false; d.ghost.remove();
    const t = dropAt(e); if (t) handleDrop(d.src, t.dataset.drop);
  });
  function handleDrop(src, dst) {
    const A = loc(src), B = loc(dst), m = SC.me();
    if (B.zone !== 'board') return;
    if (A.zone === 'board') { SC.sfx('click'); S.upDismissed.clear(); return SC.act({ type: 'move', from: A, to: B }); }
    if (A.zone === 'shopu') {
      const o = m.shop.units[A.i], dst = m.board[B.i];
      if (o.kind === 'evolve') return SC.buyUnitOffer(A.i);
      const full = m.board.filter(Boolean).length >= m.slots, merge = dst && AB.lineOf(dst.type) === AB.lineOf(o.type) && dst.lvl < SC.C.MAX_LEVEL;
      if (!merge && (dst || full)) return SC.buyUnitOffer(A.i);
      if (m.gold < o.cost) return SC.toast('Not enough gold');
      SC.sfx('buy'); return SC.act({ type: 'buy', list: 'units', idx: A.i, to: B });
    }
    if (A.zone === 'shopi' || A.zone === 'shopp') {
      const list = SC.shopList(A.zone.slice(4)), o = m.shop[list][A.i];
      if (o.kind === 'slot') { SC.sfx('buy'); return SC.act({ type: 'buy', list, idx: A.i }); }
      if (!m.board[B.i]) return SC.toast('Drop it on a unit');
      if (o.kind === 'item' && !AB.canEquip(m.board[B.i], o)) return SC.toast('That unit has no free item slot');
      SC.sfx('buy'); return SC.act({ type: 'buy', list, idx: A.i, to: B });
    }
  }
  function clickOn(src) {
    const A = loc(src), m = SC.me();
    if (S.target) { const u = m.board[A.i]; if (S.target.need === 'unit' && A.zone === 'board' && u && SC.pickState(S.target, u).ok) S.target.pick(A, u); return; }
    if (A.zone === 'board') {
      const u = m.board[A.i]; if (!u) return;
      SC.sfx('click');
      if (SC.singleRound() && !SC.picking()) return SC.act({ type: 'champion', uid: u.uid });
      S.selected = S.selected !== u.uid ? u.uid : null; SC.renderBoard(); SC.renderDetail();
      return;
    }
    if (A.zone === 'shopu') SC.buyUnitOffer(A.i);
    if (A.zone === 'shopi') SC.buyItemOffer(A.i);
    if (A.zone === 'shopp') SC.buyItemOffer(A.i, 'perks');
  }

  // A new unit needs a free field slot; when the field is full the player merges or sells.
  SC.shopList = (k) => (k === 'u' ? 'units' : k === 'p' ? 'perks' : 'items');
  SC.placeFor = () => { const m = SC.me(); return m.board.filter(Boolean).length < m.slots ? 'slot' : 'FULL'; };
  // Field full: click a unit of the same line to merge the new unit into it, or any other unit to sell it.
  // done({ to }) merges, done({ sell }) sells.
  SC.sellToPlace = (type, done) => SC.startTarget({ need: 'unit', place: type,
    title: `Your field is full. Pick ${/^[AEIOU]/.test(AB.UNITS[type].name) ? 'an' : 'a'} ${AB.UNITS[type].name} to merge the new one into, or a unit to sell.`,
    pick: (loc, u) => { const merge = AB.lineOf(u.type) === type; SC.sfx(merge ? 'merge' : 'sell'); SC.endTarget(); done(merge ? { to: loc } : { sell: loc }); } });

  SC.buyUnitOffer = (idx) => {
    const m = SC.me(), o = m.shop.units[idx];
    if (!o || o.sold) return;
    if (m.gold < o.cost) return SC.toast('Not enough gold');
    if (o.kind === 'unit' && SC.placeFor() === 'FULL') return SC.sellToPlace(AB.lineOf(o.type), (x) => SC.act(Object.assign({ type: 'buy', list: 'units', idx }, x)));
    SC.sfx('buy'); SC.act({ type: 'buy', list: 'units', idx });
  };
  // Items, perks and contracts need a unit: click the offer, then pick a unit in the squad view.
  SC.buyItemOffer = (idx, list) => {
    list = list || 'items';
    const m = SC.me(), o = m.shop[list][idx];
    if (!o || o.sold) return;
    if (m.gold < o.cost) return SC.toast('Not enough gold');
    if (o.kind === 'slot') { SC.sfx('buy'); return SC.act({ type: 'buy', list, idx }); }
    if (!m.board.some(Boolean)) return SC.toast('You need a unit first');
    const what = o.kind === 'contract' ? 'Pick the unit that leaves your squad for gold' : o.kind === 'pouch' ? `Pick the unit that gets ${SC.icon('s_satchel')} +1 item slot`
      : o.kind === 'perk' ? `Pick the unit that gets the perk ${SC.icon(AB.PERKS[o.id].icon)} ${AB.PERKS[o.id].name}`
      : `Pick the unit that gets the ${SC.icon(AB.ITEMS[o.id].icon)} <span style="color:${SC.RAR(o.r).color}">${AB.ITEMS[o.id].name}</span>`;
    SC.startTarget({ need: 'unit', title: what, contract: o.kind === 'contract', item: o.kind === 'item' ? o : null, pick: (to) => { SC.sfx('buy'); SC.endTarget(); SC.act({ type: 'buy', list, idx, to }); } });
  };
})();
