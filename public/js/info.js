/* Unit info windows: the detail panel (click a unit) and the squad view. The squad view shows the same
   info windows side by side on the arena (no extra window): opened by the shop's Squad button and whenever
   a unit has to be picked (equip an item, make room, sacrifice…). */
(function () {
  const { $, S, C } = SC;
  const itemUpCost = (it) => Math.round(C.ITEM_UPGRADE_COST * it.lvl * (1 + 0.3 * (it.r | 0)));

  // How a unit answers the current pick: { ok, label } (label shown on the window's top).
  SC.pickState = (T, u) => {
    if (T.item && !AB.canEquip(u, T.item)) return { ok: false, label: `No free item slot (${u.items.length}/${AB.itemCap(u)})` };
    if (T.place) return AB.lineOf(u.type) === T.place && u.lvl < C.MAX_LEVEL ? { ok: true, label: 'Merge into this unit', merge: true } : { ok: true, label: `Sell for ${SC.gold(AB.sellValue(u))}` };
    if (T.contract) return { ok: true, label: `Sell for ${SC.gold(AB.sellValue(u))}` };
    return { ok: true, label: '' };
  };

  // One unit info window. opts.pick: pick state (clickable, no buttons). opts.close: id of a red X button.
  SC.unitInfo = (u, i, opts) => {
    opts = opts || {};
    const m = SC.me(), b = AB.baseDef(u.type), s = AB.unitSpec(u, m, i), line = AB.UNITS[AB.lineOf(u.type)], P = opts.pick;
    const role = `${b.tier === 1 ? 'Basic' : line.name + ' class'} · ${b.role}${b.targeting ? ' · hits ' + b.targeting : ''}${b.taunt ? ' · taunt' : ''}`;
    let h = opts.close ? SC.xbtn(opts.close) : '';
    if (P && P.label) h += `<div class="pickl ${P.merge ? 'merge' : ''} ${P.ok ? '' : 'no'}">${P.label}</div>`;
    h += `<div class="dt-top"><div class="portrait">${SC.sprite(u.type, '', u.lvl)}</div><div class="dt-id"><div class="dt-name">${b.name}</div><div class="sub">${role}</div>
      <div class="sub">Level <b class="num">${u.lvl}/${C.MAX_LEVEL}</b>${u.lvl < C.MAX_LEVEL ? ` · ${u.copies || 1}/${Math.pow(2, u.lvl)} copies to Lv${u.lvl + 1}` : ''}</div></div></div>`;
    for (const a of b.abilities || []) h += `<div class="abil">${a.desc}</div>`; // special ability right below the picture
    h += SC.stats(s);
    const ex = SC.specExtras(s); if (ex) h += `<div class="fxs">${ex}</div>`;
    // squad synergy of this unit's line + item sets
    const syn = AB.squadSynergy(m)[AB.lineOf(u.type)], SY = AB.SYNERGIES[AB.lineOf(u.type)];
    if (SY) { const n = syn ? syn.n : 0; h += SC.bonusLine(SY.name, n, n >= 2 ? 4 : 2, n >= 2 ? SY[n >= 4 ? 4 : 2] : SY[2], n >= 2); }
    for (const id of u.traits || []) { const t = AB.upgradeDef(id); h += `<div class="abil tr">${SC.icon(t.icon)}<span><b>${t.name}</b> ${t.desc}</span></div>`; }
    if (!P && u.pend && u.pend.length) h += `<button class="pbtn go" data-upnow="${u.uid}">${SC.icon('up')} Choose Lv${u.pend[0]} upgrade</button>`;
    if (u.perks && u.perks.length) { const cnt = {}; u.perks.forEach((id) => (cnt[id] = (cnt[id] || 0) + 1));
      h += `<div class="ihead">Perks</div><div class="perks">${Object.keys(cnt).map((id) => `<span class="perk" title="${AB.PERKS[id].name}">${SC.icon(AB.PERKS[id].icon)}${cnt[id] > 1 ? `<b class="num">x${cnt[id]}</b>` : ''}${SC.chips(AB.PERKS[id].per, cnt[id])}</span>`).join('')}</div>`; }
    const cap = AB.itemCap(u);
    h += `<div class="ihead">Items <b class="num">${u.items.length}/${cap}</b></div><div class="icards">`;
    h += u.items.map((it, j) => {
      const d = AB.ITEMS[it.id], R = SC.RAR(it.r), c = itemUpCost(it);
      const btn = P ? '' : `<button class="pbtn small" data-iup="${i}:${j}" ${it.lvl >= C.ITEM_MAX_LEVEL || m.gold < c ? 'disabled' : ''} title="Upgrade to Lv${it.lvl + 1}">${SC.icon('up')}${SC.gold(c)}</button>`;
      return `<div class="icard" style="--rc:${R.color}" data-tip="item:${i}:${j}"><span class="ilv num">${it.lvl}</span>${SC.icon(d.icon)}<div class="in" style="color:${R.color}">${d.name}</div>${btn}</div>`;
    }).join('');
    for (let k = u.items.length; k < cap; k++) h += '<div class="icard empty"></div>';
    h += '</div>';
    // item set bonuses sit below the items
    const sets = AB.unitSets(u), have = {};
    for (const it of u.items) { const d = AB.ITEMS[it.id]; if (d.set) (have[d.set] = have[d.set] || new Set()).add(it.id); }
    for (const k in have) h += SC.bonusLine(AB.SETS[k].name, have[k].size, 3, sets[k] ? sets[k].fx : AB.SETS[k][2], !!sets[k]);
    const cls = P ? (P.ok ? 'pickable' : 'blocked') : '';
    return `<div class="dcard ${cls}" ${P && P.ok ? `data-pickunit="${i}"` : ''}>${h}</div>`;
  };

  function bindInfo(root) {
    SC.$$('[data-upnow]', root).forEach((x) => (x.onclick = (e) => { e.stopPropagation(); S.upDismissed.clear(); S.upUid = x.dataset.upnow; S.squadView = false; SC.renderAll(); }));
    SC.$$('[data-iup]', root).forEach((x) => (x.onclick = (e) => { e.stopPropagation(); const [i, j] = x.dataset.iup.split(':').map(Number); SC.sfx('buy'); SC.act({ type: 'upgradeItem', from: { zone: 'board', i }, item: j }); }));
  }

  // ---------- detail panel (click a unit) ----------
  SC.findSel = () => { if (!S.selected) return null; const i = SC.me().board.findIndex((u) => u && u.uid === S.selected); return i >= 0 ? { zone: 'board', i, u: SC.me().board[i] } : null; };
  SC.renderDetail = () => {
    const f = SC.findSel(), D = $('#detail');
    if (!f || S.battle || S.target || S.squadView) { D.classList.remove('show'); return; }
    D.innerHTML = SC.unitInfo(f.u, f.i, { close: 'bClose' }); D.classList.add('show');
    $('#bClose').onclick = () => { SC.sfx('click'); S.selected = null; SC.renderBoard(); SC.renderDetail(); };
    bindInfo(D);
  };

  // ---------- squad view: the unit info windows side by side on the arena ----------
  SC.renderSquadView = () => {
    const V = $('#squadView'), m = SC.me(), T = S.target;
    const pick = T && T.need === 'unit';
    if (!m || S.battle || !(S.squadView || pick)) { V.className = ''; V.innerHTML = ''; return; }
    const cards = m.board.map((u, i) => u ? SC.unitInfo(u, i, { pick: pick ? SC.pickState(T, u) : null }) : '').join('');
    V.className = 'show' + (pick ? ' picking' : '');
    V.innerHTML = `<div class="sv-head"><span class="sv-title">${pick ? T.title : 'Your squad'}</span>${SC.xbtn('svClose')}</div><div class="sv-row">${cards || '<span class="hint">No units yet.</span>'}</div>`;
    $('#svClose').onclick = () => { SC.sfx('click'); if (pick && T.onClose) T.onClose(); else if (pick) SC.endTarget(); else { S.squadView = false; SC.renderAll(); } };
    SC.$$('[data-pickunit]', V).forEach((c) => (c.onclick = () => { const i = +c.dataset.pickunit; T.pick({ zone: 'board', i }, m.board[i]); }));
    bindInfo(V);
  };
})();
