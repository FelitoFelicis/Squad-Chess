/* Squads on the arena (2×2 stone podests each), tooltips, drag & drop.
   Unit info windows live in info.js. Every squad has 4 units; they only change by evolving. */
(function () {
  const { $, S, esc } = SC;
  // Grid order as drawn. Position p: column floor(p/2) (0 front, 1 back), lane p%2. g = team group.
  const N = AB.BOARD;
  SC.ROWS_L = (g) => [0, 1].map((r) => [2 + r, r].map((x) => x + g * N)); // left side: back | front
  SC.ROWS_R = (g) => [0, 1].map((r) => [r, 2 + r].map((x) => x + g * N)); // right side: front | back
  SC.isFrontPos = (pos) => pos % N < 2;

  // Is the player choosing something by clicking a unit right now?
  SC.singleRound = () => S.view && S.view.match.type === 'single' && !S.battle && !S.view.me.ready;

  SC.unitHtml = (u, i) => {
    const m = SC.me(), champ = SC.singleRound() && m.champion === u.uid, sel = SC.selUnit();
    const hp = AB.unitSpec(u, m, i).hp;
    return `<div class="unit ${sel && sel.u === u ? 'sel' : ''} ${champ ? 'champ' : ''}" data-drag="board:${i}" data-uid="${u.uid}" data-type="${u.type}" data-lvl="${u.lvl}" data-tip="unit:${u.uid}">
      ${SC.sprite(u.type, '', u.lvl)}${SC.hpBar(100, hp, u.lvl)}
      ${champ ? '<span class="fighter">FIGHTER</span>' : ''}</div>`;
  };

  SC.renderBoard = () => {
    const m = SC.me(), pick = SC.singleRound() && !SC.picking();
    $('#sqMeHead').innerHTML = SC.plate(m.place, m.name, m.power);
    const box = $('#board'); box.className = 'grid';
    let h = '';
    for (const row of SC.ROWS_L(0)) for (const pos of row) {
      const u = m.board[pos];
      h += `<div class="slot ${SC.isFrontPos(pos) ? 'front' : ''} ${pick && u ? 'pickable' : ''}" data-drop="board:${pos}" data-pos="0:${pos}">${u ? SC.unitHtml(u, pos) : ''}</div>`;
    }
    box.innerHTML = h;
  };

  SC.renderOpp = () => {
    const v = S.view, mt = v.match, box = $('#oppBoard');
    let units = [], head = '';
    if (AB.isNeutralType(mt.type)) head = `<span class="nm">${mt.type === 'boss' ? 'Boss' : 'Neutral monsters'}</span>`;
    else if (mt.opp[0]) {
      const o = mt.opp[0];
      units = o.units.slice();
      if (mt.type === 'single') { const c = units.find((u) => u.uid === o.champion) || units[0]; units = c ? [Object.assign({}, c, { pos: 0 })] : []; }
      head = SC.plate(o.place, o.name + (mt.ghost ? ' (ghost)' : ''), o.power) + (mt.opp[1] ? SC.plate(mt.opp[1].place, mt.opp[1].name, mt.opp[1].power) : '');
    }
    $('#sqOppHead').innerHTML = head;
    box.className = 'grid';
    let h = '';
    for (const row of SC.ROWS_R(0)) for (const pos of row) {
      const u = units.find((x) => x.pos === pos);
      h += `<div class="slot ${SC.isFrontPos(pos) ? 'front' : ''}">${u ? `<div class="unit still">${SC.sprite(u.type, '', u.lvl)}${SC.hpBar(100, SC.baseSpec(u.type).hp, u.lvl)}</div>` : ''}</div>`;
    }
    box.innerHTML = h;
  };

  // Name plate above a squad: rank, name, squad rating.
  SC.plate = (place, name, power, extra) => `<span class="plate">${place ? `<b class="num rk">#${place}</b>` : ''}<span class="nm">${esc(name)}</span>${power != null ? SC.rating(power) : ''}${extra || ''}</span>`;

  // ---------- tooltips ----------
  const itemTip = (it) => {
    const d = AB.ITEMS[it.id], R = SC.RAR(d.r), fx = d.aura || d.per;
    let h = `<b style="color:${R.color}">${d.name}</b> <span style="color:${R.color}">${R.name}</span><div class="muted">${SC.itemKind(d)}</div>${SC.itemFx(it)}${SC.explainFx(fx)}`;
    if (d.set) { // set bonus always at the bottom of the tooltip
      const S3 = AB.SETS[d.set];
      h += `<div class="tset"><b>${S3.name}</b>: ${Object.keys(AB.ITEMS).filter((k) => AB.ITEMS[k].set === d.set).map((k) => `<span style="color:${SC.RAR(AB.ITEMS[k].r).color}">${AB.ITEMS[k].name}</span>`).join(', ')}${[...Array(S3.size - 1).keys()].map((k) => `<div class="fxs"><span class="aura-l">${k + 2} items</span>${SC.chips(S3[k + 2])}</div>`).join('')}</div>`;
    }
    return h;
  };
  // Unit type: tags, abilities and line synergy (shop evolves, info windows).
  const typeTip = (type, m, lvl) => {
    const b = AB.UNITS[type], line = b.line && AB.SYNERGIES[b.line], L = lvl || b.lvl, gear = AB.GEAR[L];
    let h = `<b>${b.name}</b> Lv${L}${gear ? ` <span style="color:${gear.color}">${gear.name} gear</span>` : ''}<div class="muted">${b.tags}${b.taunt ? ' · taunts melee' : ''}${b.targeting ? ' · hits the ' + (b.targeting === 'weakest' ? 'weakest' : 'back row') : ''}</div>`;
    if (b.aura) h += `<div>Aura: all allies +${Math.round(b.aura.pct * 100)}% ${AB.STATS[b.aura.stat].name}.</div>`;
    if (b.fx) h += `<div class="fxs">${SC.chips(b.fx)}</div>`;
    h += b.abilities.map((a) => `<div>${a.desc}</div>`).join('');
    if (line) { const syn = m && AB.squadSynergy(m)[b.line], n = syn ? syn.n : 0; h += `<div class="tset"><b>${line.name}</b> (${AB.UNITS[b.line].name} line on the field: <b class="num">${n}</b>)<div class="fxs"><span class="aura-l">2 units</span>${SC.chips(line[2])}</div><div class="fxs"><span class="aura-l">4 units</span>${SC.chips(line[4])}</div></div>`; }
    if (b.next.length) h += `<div class="muted">Evolves into: ${b.next.map((x) => AB.UNITS[x].name).join(' or ')}</div>`;
    else if (L < SC.C.MAX_LEVEL) h += `<div class="muted">Levels up to Lv${SC.C.MAX_LEVEL}: more stats, stronger abilities, better gear.</div>`;
    return h;
  };
  // Tooltips: mouse hover; on touch screens a long press (the tap then does nothing).
  document.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') showTip(e.target.closest('[data-tip]')); });
  function showTip(t) {
    const tip = $('#tip');
    if (!t || !S.view || drag.active) { tip.style.display = 'none'; return; }
    const [k, a, b] = t.dataset.tip.split(':'), m = SC.me(); let h = '';
    if (k === 'round') h = SC.roundInfo();
    else if (k === 'item') { const u = m.board[+a], it = u && u.items[+b]; if (it) h = itemTip(it); }
    else if (k === 'abil') { const u = m.board.find((x) => x && x.uid === a); if (u) h = typeTip(u.type, m, u.lvl); }
    else if (k === 'perk') { const d = AB.PERKS[a]; h = `<b>${d.name}</b><div class="muted">Perk: takes no item slot and stacks.</div><div class="fxs">${SC.chips(d.per)}</div>${SC.explainFx(d.per)}`; }
    else if (k === 'shop') {
      const o = m.shop[SC.shopList(a)][b];
      if (o && o.kind === 'perk') { const d = AB.PERKS[o.id]; h = `<b>${d.name}</b><div class="muted">Perk for the selected unit: a passive power-up. Takes no item slot and stacks.</div><div class="fxs">${SC.chips(d.per)}</div>${SC.explainFx(d.per)}`; }
      else if (o && o.kind === 'evolve') h = typeTip(o.to, m, o.to === o.type ? o.lvl + 1 : 0) + `<div class="muted">Click to ${o.to === o.type ? 'level up' : 'evolve'} your Lv${o.lvl} ${AB.UNITS[o.type].name}. It keeps its items and perks.</div>`;
      else if (o && AB.SPECIALS[o.kind]) h = `<b>${AB.SPECIALS[o.kind].name}</b><div>${AB.SPECIALS[o.kind].desc}. Goes to the selected unit.</div>`;
      else if (o && o.kind === 'item') h = itemTip(o) + '<div class="muted">Click to buy it for the selected unit, or drag it onto a unit.</div>';
    } else if (k === 'unit') {
      const i = m.board.findIndex((x) => x && x.uid === a), u = m.board[i];
      if (u) { const s = AB.unitSpec(u, m, i); h = `<b>${AB.UNITS[u.type].name}</b> Lv${u.lvl}${SC.stats(s)}<div class="fxs">${SC.specExtras(s)}</div>${AB.UNITS[u.type].abilities.map((x) => `<div class="muted">${x.desc}</div>`).join('')}<span class="muted">Click to select</span>`; }
    }
    if (!h) { tip.style.display = 'none'; return; }
    tip.innerHTML = h; tip.style.display = 'block';
    const r = t.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - 320, r.left) + 'px';
    tip.style.top = Math.max(4, r.bottom + tip.offsetHeight + 10 > innerHeight ? r.top - tip.offsetHeight - 6 : r.bottom + 6) + 'px';
    tip.style.left = Math.max(4, Math.min(innerWidth - tip.offsetWidth - 4, r.left)) + 'px';
  }

  // ---------- drag & drop (pointer events: mouse + touch) ----------
  // Sources: data-drag="board:i" | "shopu:i" (unit offers) | "shopi:i" (item offers). Targets: data-drop="board:i".
  const drag = { cur: null, active: false };
  const dropAt = (e) => { const n = document.elementFromPoint(e.clientX, e.clientY); return n && n.closest('[data-drop]'); };
  const loc = (s) => { const [zone, i] = s.split(':'); return { zone, i: +i }; };
  // Touch: only units on the field can be dragged (a swipe elsewhere scrolls); a long press shows the tooltip.
  let press = null;
  const touchTip = (e) => {
    clearTimeout(press); $('#tip').style.display = 'none';
    if (e.pointerType !== 'touch') return;
    const t = e.target.closest('[data-tip]'); if (!t) return;
    press = setTimeout(() => { showTip(t); if (drag.cur) drag.cur.pressed = true; }, 450);
  };
  document.addEventListener('pointerdown', (e) => {
    touchTip(e);
    const src = e.target.closest('[data-drag]');
    if (!src || !S.view || S.battle || e.button > 0) return;
    drag.cur = { src: src.dataset.drag, x: e.clientX, y: e.clientY, node: src, ghost: null, touch: e.pointerType === 'touch' };
  });
  document.addEventListener('pointercancel', () => { clearTimeout(press); drag.cur = null; });
  document.addEventListener('pointermove', (e) => {
    const d = drag.cur; if (!d) return;
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6;
    if (moved) clearTimeout(press);
    if (moved && d.touch && !d.src.startsWith('board')) { drag.cur = null; return; }
    if (!drag.active && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 && !SC.picking()) {
      drag.active = true; $('#tip').style.display = 'none';
      const g = SC.el('div', 'dragghost'), ty = d.node.dataset.type, lv = +d.node.dataset.lvl || 0, ic = d.node.querySelector('.art .ico');
      if (ty && SC.img(ty, lv)) g.style.backgroundImage = `url(${SC.img(ty, lv)})`; else if (ic) g.style.backgroundImage = `url("${ic.getAttribute('src')}")`;
      document.body.appendChild(g); d.ghost = g;
    }
    if (drag.active) {
      d.ghost.style.left = e.clientX + 'px'; d.ghost.style.top = e.clientY + 'px';
      SC.$$('.hover').forEach((n) => n.classList.remove('hover'));
      const t = dropAt(e); if (t) t.classList.add('hover');
    }
  });
  document.addEventListener('pointerup', (e) => {
    clearTimeout(press);
    const d = drag.cur; if (!d) return;
    drag.cur = null;
    SC.$$('.hover').forEach((n) => n.classList.remove('hover'));
    if (d.pressed) return; // long press: tooltip only
    if (!drag.active) return clickOn(d.src);
    drag.active = false; d.ghost.remove();
    const t = dropAt(e); if (t) handleDrop(d.src, t.dataset.drop);
  });
  function handleDrop(src, dst) {
    const A = loc(src), B = loc(dst), m = SC.me();
    if (B.zone !== 'board') return;
    if (A.zone === 'board') { SC.sfx('click'); return SC.act({ type: 'move', from: A, to: B }); }
    const u = m.board[B.i]; if (!u) return;
    if (A.zone === 'shopu') return SC.buyEvolve(A.i, B);
    S.selected = u.uid; // dropping an item on a unit buys it for that unit
    SC.buyOffer(A.i, SC.shopList(A.zone.slice(4)));
  }
  function clickOn(src) {
    const A = loc(src), m = SC.me();
    if (A.zone === 'board') {
      const u = m.board[A.i]; if (!u || SC.picking()) return;
      SC.sfx('click');
      if (SC.singleRound()) SC.act({ type: 'champion', uid: u.uid });
      const sel = SC.selUnit(); S.detail = sel && sel.u === u ? !S.detail : true;
      return SC.selectUnit(u.uid);
    }
    if (A.zone === 'shopu') SC.buyEvolve(A.i);
    else SC.buyOffer(A.i, SC.shopList(A.zone.slice(4)));
  }

  SC.shopList = (k) => (k === 'u' ? 'units' : k === 'p' ? 'perks' : 'items');
  // Evolve: one unit of that type and level evolves right away; with several, the player picks which one.
  SC.buyEvolve = (idx, loc) => {
    const m = SC.me(), o = m.shop.units[idx];
    if (!o || o.sold) return;
    if (m.gold < o.cost) return SC.toast('Not enough gold');
    const ok = (u) => u && u.type === o.type && u.lvl === o.lvl;
    const send = (i) => { SC.sfx('merge'); SC.endTarget(); SC.act({ type: 'buy', list: 'units', idx, to: { zone: 'board', i } }); };
    if (loc && ok(m.board[loc.i])) return send(loc.i);
    const list = m.board.map((u, i) => (ok(u) ? i : -1)).filter((i) => i >= 0);
    if (!list.length) return SC.toast('No unit for that evolve');
    if (list.length === 1) return send(list[0]);
    const up = o.to === o.type, to = AB.UNITS[o.to], an = /^[AEIOU]/.test(to.name) ? 'an ' : 'a ';
    SC.startTarget({ title: `${up ? 'Level up' : 'Evolve'}: pick the ${AB.UNITS[o.type].name} that becomes ${up ? 'Lv' + (o.lvl + 1) : an + to.name}`,
      cards: SC.card(SC.evolveCard(o, { price: o.cost })),
      unitOk: (u) => (ok(u) ? { ok: true, label: up ? `Lv${o.lvl} → Lv${o.lvl + 1}` : `Becomes ${an}${to.name}` } : { ok: false, label: '' }),
      onUnit: (l) => send(l.i), onClose: () => SC.endTarget() });
  };
  // Items, perks and Satchels go to the selected unit. A full unit first picks the item it loses.
  SC.buyOffer = (idx, list) => {
    const m = SC.me(), o = m.shop[list][idx], f = SC.selUnit();
    if (!o || o.sold || !f) return;
    if (m.gold < o.cost) return SC.toast('Not enough gold');
    if (o.kind !== 'item') { SC.sfx('buy'); return SC.act({ type: 'buy', list, idx, to: f }); }
    if (AB.hasItem(f.u, o.id)) return SC.toast(AB.UNITS[f.u.type].name + ' already carries it');
    SC.giveItem(o, f, f.u, (replace) => { SC.sfx('buy'); SC.endTarget(); SC.act({ type: 'buy', list, idx, to: { zone: 'board', i: f.i }, replace }); });
  };
})();
