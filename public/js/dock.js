/* Bottom dock: the shop. Evolves (your units), Items (sorted by price) and Perks (0-2) are bought for the
   selected unit: its name heads the items, items it can't take are greyed out, set dots show its set pieces.
   A side column holds Reroll and Squad (all unit info windows side by side).
   While a pick is open (loot, event) the dock shows its info line and offer cards instead of the shop,
   with Take gold / Skip in the side column; the units to choose are in the squad view above. */
(function () {
  const { $, S, C } = SC;
  function renderPick(P) {
    const D = $('#dock');
    D.className = 'picking';
    D.innerHTML = `<div class="shop-row"><section class="shop-sec pick"><h4>${P.title}</h4><div class="cards">${P.cards}</div></section></div>` +
      (P.extra ? `<div class="shop-side">${P.extra}</div>` : '');
    if (P.bind) P.bind(D);
  }
  SC.renderDock = () => {
    const P = !S.battle || S.battle.done ? SC.currentPick() : null;
    if (P && P.cards) return renderPick(P);
    $('#dock').className = '';
    const m = SC.me(), sh = m.shop, f = SC.selUnit(), u = f && f.u;
    const meta = (o, list, i) => {
      const no = (o.kind === 'item' && u && AB.hasItem(u, o.id)) || (o.kind === 'evolve' && !m.board.some((x) => x && x.type === o.type && x.lvl === o.lvl));
      return { compact: true, price: o.cost, poor: m.gold < o.cost, sold: o.sold, cls: no ? 'off' : '', attrs: `data-drag="shop${list}:${i}" data-tip="shop:${list}:${i}"` };
    };
    const forU = u ? `<span class="for">for ${SC.sprite(u.type, '', u.lvl)}<b>${AB.UNITS[u.type].name}</b> <span class="num">${u.items.length}/${AB.itemCap(u)}</span></span>` : '';
    $('#dock').innerHTML =
      '<div class="shop-row">' + // phones: one sideways-scrolling row of all offers
      `<section class="shop-sec"><h4>Evolve</h4><div class="cards">${sh.units.length ? sh.units.map((o, i) => SC.card(SC.offerCard(o, meta(o, 'u', i)))).join('') : '<span class="hint">All units are at max level.</span>'}</div></section>` +
      `<section class="shop-sec grow" style="--n:${sh.items.length}"><h4>Items ${forU}</h4><div class="cards">${sh.items.map((o, i) => SC.card(SC.offerCard(o, meta(o, 'i', i), u))).join('')}</div></section>` +
      ((sh.perks || []).length ? `<section class="shop-sec perks" style="--n:${sh.perks.length}"><h4>Perks</h4><div class="cards">${sh.perks.map((o, i) => SC.card(SC.offerCard(o, meta(o, 'p', i)))).join('')}</div></section>` : '') +
      '</div>' +
      `<div class="shop-side">
        <button id="btnReroll" class="pbtn" ${m.gold < C.REROLL_COST ? 'disabled' : ''}>${SC.icon('reroll')}<span>Reroll</span>${SC.gold(C.REROLL_COST)}</button>
        <button id="btnSquad" class="pbtn ${S.squadView ? 'go' : ''}">${SC.icon('ui_bag')}<span>Squad</span></button>
      </div>`;
    $('#btnReroll').onclick = () => { SC.sfx('buy'); SC.act({ type: 'reroll' }); };
    $('#btnSquad').onclick = () => { SC.sfx('click'); S.squadView = !S.squadView; SC.renderAll(); };
  };
})();
