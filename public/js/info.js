/* Unit info windows: the detail panel (click a unit) and the squad view. A window shows the unit and its stats,
   with the item cards below; abilities are in the tooltip of the portrait. The squad view shows the same windows
   side by side on the arena: opened by the shop's Squad button and for every pick (loot, events, item to replace). */
(function () {
  const { $, S, C } = SC;

  // The unit the shop buys for. There is always one while you prepare: the clicked one, else the first.
  SC.selUnit = () => {
    const b = SC.me().board;
    let i = b.findIndex((u) => u && u.uid === S.selected);
    if (i < 0) { i = b.findIndex(Boolean); S.selected = i >= 0 ? b[i].uid : null; }
    return i >= 0 ? { zone: 'board', i, u: b[i] } : null;
  };
  SC.selectUnit = (uid) => { S.selected = uid; SC.renderBoard(); SC.renderDock(); SC.renderDetail(); SC.renderSquadView(); };

  // One unit info window. opts.pick: { ok, label } (window clickable), opts.itemPick(j): item card clickable,
  // opts.close: id of a red X button, opts.sel: highlight as the shop's unit.
  SC.unitInfo = (u, i, opts) => {
    opts = opts || {};
    const m = SC.me(), b = AB.UNITS[u.type], s = AB.unitSpec(u, m, i), P = opts.pick;
    let h = opts.close ? SC.xbtn(opts.close) : '';
    if (P && P.label) h += `<div class="pickl ${P.ok || P.wait ? '' : 'no'}">${P.label}</div>`;
    const perks = {}; (u.perks || []).forEach((id) => (perks[id] = (perks[id] || 0) + 1));
    h += `<div class="dt-top"><div class="portrait" data-tip="abil:${u.uid}">${SC.sprite(u.type)}</div><div class="dt-id"><div class="dt-name" data-tip="abil:${u.uid}">${b.name}</div>
      <div class="sub">Level <b class="num">${u.lvl}/${C.MAX_LEVEL}</b> · ${b.tags}</div>
      ${Object.keys(perks).length ? `<div class="perks">${Object.keys(perks).map((id) => `<span class="perk" data-tip="perk:${id}">${SC.icon(AB.PERKS[id].icon)}${perks[id] > 1 ? `<b class="num">x${perks[id]}</b>` : ''}</span>`).join('')}</div>` : ''}</div></div>`;
    h += SC.stats(s);
    const ex = SC.specExtras(s); if (ex) h += `<div class="fxs">${ex}</div>`;
    const cap = AB.itemCap(u);
    h += `<div class="ihead">Items <b class="num">${u.items.length}/${cap}</b></div><div class="icards">`;
    h += u.items.map((it, j) => {
      const d = AB.ITEMS[it.id], R = SC.RAR(d.r), can = opts.itemPick && opts.itemPick(j);
      return `<div class="icard ${can ? 'pickable' : opts.itemPick ? 'blocked' : ''}" style="--rc:${R.color}" data-tip="item:${i}:${j}" ${can ? `data-pickitem="${i}:${j}"` : ''}>${SC.icon(d.icon)}<div class="in" style="color:${R.color}">${d.name}</div></div>`;
    }).join('');
    for (let k = u.items.length; k < cap; k++) h += '<div class="icard empty"></div>';
    h += '</div>';
    // item set bonuses below the items
    const sets = AB.unitSets(u), have = {};
    for (const it of u.items) { const d = AB.ITEMS[it.id]; if (d.set) (have[d.set] = have[d.set] || new Set()).add(it.id); }
    for (const k in have) h += SC.bonusLine(AB.SETS[k].name, have[k].size, 3, sets[k] ? sets[k].fx : AB.SETS[k][2], !!sets[k]);
    const cls = (P ? (P.ok ? 'pickable' : P.wait ? '' : 'blocked') : '') + (opts.sel ? ' sel' : '');
    return `<div class="dcard ${cls}" ${P && P.ok ? `data-pickunit="${i}"` : ''} ${!P && !opts.itemPick ? `data-selunit="${u.uid}"` : ''}>${h}</div>`;
  };

  // ---------- detail panel (the selected unit) ----------
  SC.renderDetail = () => {
    const D = $('#detail'), f = S.view && !S.battle && SC.selUnit();
    if (!f || !S.detail || SC.currentPick() || S.squadView) { D.classList.remove('show'); return; }
    D.innerHTML = SC.unitInfo(f.u, f.i, { close: 'bClose' }); D.classList.add('show');
    $('#bClose').onclick = () => { SC.sfx('click'); S.detail = false; SC.renderDetail(); };
  };

  // ---------- squad view: all unit windows side by side, with the open pick on top ----------
  SC.renderSquadView = () => {
    const V = $('#squadView'), m = SC.me(), B = S.battle;
    const P = m && (!B || B.done) ? SC.currentPick() : null;
    if (!m || (B && !P) || !(S.squadView || P)) { V.className = ''; V.innerHTML = ''; return; }
    const sel = SC.selUnit();
    const wins = m.board.map((u, i) => u ? SC.unitInfo(u, i, P ? { pick: P.unitOk ? P.unitOk(u, i) : null, itemPick: P.itemOk ? (j) => P.itemOk(u, i, j) : null } : { sel: sel && sel.u === u }) : '').join('');
    const res = B && B.done ? `<div class="pk-res">${$('#bResult').innerHTML}</div>` : '';
    let head = `<div class="sv-head"><span class="sv-title">${P ? P.title : 'Your squad'}</span>${SC.xbtn('svClose')}</div>`;
    if (P && (P.cards || P.extra)) head += `<div class="sv-opts">${P.cards || ''}${P.extra ? `<div class="sv-extra">${P.extra}</div>` : ''}</div>`;
    V.className = 'show' + (P ? ' picking' : '');
    V.innerHTML = res + head + `<div class="sv-row">${wins}</div>`;
    $('#svClose').onclick = () => { SC.sfx('click'); if (P) P.onClose(); else { S.squadView = false; SC.renderAll(); } };
    if (P && P.bind) P.bind(V);
    SC.$$('[data-pickunit]', V).forEach((c) => (c.onclick = (e) => { if (e.target.closest('[data-pickitem]')) return; const i = +c.dataset.pickunit; P.onUnit({ zone: 'board', i }, m.board[i]); }));
    SC.$$('[data-pickitem]', V).forEach((c) => (c.onclick = (e) => { e.stopPropagation(); const [i, j] = c.dataset.pickitem.split(':').map(Number); P.onItem({ zone: 'board', i }, j); }));
    SC.$$('[data-selunit]', V).forEach((c) => (c.onclick = () => { SC.sfx('click'); SC.selectUnit(c.dataset.selunit); }));
  };
})();
