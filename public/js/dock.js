/* Bottom dock: the shop. Units section (evolves first, then new units), Items section (sorted by price), Perks (0-2),
   and a side column with Reroll and Squad (all unit info windows side by side). */
(function () {
  const { $, S, C } = SC;
  SC.renderDock = () => {
    const m = SC.me(), sh = m.shop;
    const meta = (o, list, i) => ({ price: o.cost, poor: m.gold < o.cost, sold: o.sold, attrs: `data-drag="shop${list}:${i}" data-tip="shop:${list}:${i}" ${o.kind === 'unit' ? `data-type="${o.type}"` : ''}` });
    $('#dock').innerHTML =
      `<section class="shop-sec"><h4>Units</h4><div class="cards">${sh.units.map((o, i) => SC.card(SC.offerCard(o, meta(o, 'u', i), true))).join('')}</div></section>` +
      `<section class="shop-sec grow" style="--n:${sh.items.length}"><h4>Items</h4><div class="cards">${sh.items.map((o, i) => SC.card(SC.offerCard(o, meta(o, 'i', i)))).join('')}</div></section>` +
      ((sh.perks || []).length ? `<section class="shop-sec perks" style="--n:${sh.perks.length}"><h4>Perks</h4><div class="cards">${sh.perks.map((o, i) => SC.card(SC.offerCard(o, meta(o, 'p', i)))).join('')}</div></section>` : '') +
      `<div class="shop-side">
        <button id="btnReroll" class="pbtn" ${m.gold < C.REROLL_COST ? 'disabled' : ''}>${SC.icon('reroll')}<span>Reroll</span>${SC.gold(C.REROLL_COST)}</button>
        <button id="btnSquad" class="pbtn ${S.squadView ? 'go' : ''}">${SC.icon('ui_bag')}<span>Squad</span></button>
      </div>`;
    $('#btnReroll').onclick = () => { SC.sfx('buy'); SC.act({ type: 'reroll' }); };
    $('#btnSquad').onclick = () => { SC.sfx('click'); S.squadView = !S.squadView; S.selected = null; SC.renderAll(); };
  };
})();
