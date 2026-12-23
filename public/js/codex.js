/* Codex: tables of all items, units and neutral enemies, opened from How to play. Built from the game data. */
(function () {
  const { $, C } = SC;
  const abil = (list) => (list || []).map((a) => `<div class="cx-ab">${a.desc}</div>`).join('');
  const base = (s) => SC.stats({ hp: s.hp, atk: s.atk, arm: s.arm, agi: s.agi, crit: s.crit, critDmg: s.critDmg || C.CRIT_BONUS });
  const TABLES = {
    items: {
      title: 'Items', head: ['', 'Item', 'Rarity', 'Kind', 'Effects', 'Price'],
      rows: () => Object.keys(AB.ITEMS).sort((a, b) => AB.ITEMS[a].r - AB.ITEMS[b].r || AB.ITEMS[a].name.localeCompare(AB.ITEMS[b].name)).map((id) => {
        const d = AB.ITEMS[id], R = SC.RAR(d.r);
        return [SC.icon(d.icon), `<b style="color:${R.color}">${d.name}</b>`, `<span style="color:${R.color}">${R.name}</span>`,
          SC.itemKind(d), SC.itemFx({ id }) + (d.set ? `<div class="cx-set">${AB.SETS[d.set].name}</div>` : ''), SC.gold(d.cost)];
      }),
    },
    units: {
      title: 'Units', head: ['', 'Unit', 'Level', 'Type', 'Stats', 'Abilities'],
      rows: () => Object.keys(AB.UNITS).sort((a, b) => AB.UNITS[a].lvl - AB.UNITS[b].lvl || AB.UNITS[a].name.localeCompare(AB.UNITS[b].name)).map((id) => {
        const u = AB.UNITS[id];
        return [SC.sprite(id, '', u.lvl), `<b>${u.name}</b>${u.parent ? `<div class="cx-sub">from ${AB.UNITS[u.parent].name}</div>` : ''}`, `<b class="num">${u.lvl}</b>`, u.tags || u.role, base(u), abil(u.abilities)];
      }),
    },
    enemies: {
      title: 'Neutral enemies', head: ['', 'Enemy', 'From round', 'Type', 'Base stats', 'Abilities'],
      rows: () => Object.keys(AB.MONSTERS).sort((a, b) => AB.MONSTERS[a].minRound - AB.MONSTERS[b].minRound).map((id) => {
        const m = AB.MONSTERS[id];
        return [SC.sprite(id, '', 1), `<b>${m.name}</b>`, m.boss ? 'Boss rounds' : `<b class="num">${Math.max(1, m.minRound)}</b>`, m.role === 'melee' ? 'Melee' : 'Ranged',
          base(m) + `<div class="fxs">${SC.specExtras(Object.assign({}, m, { critDmg: 0 }))}</div>`, abil(m.abilities)];
      }),
    },
  };
  let tab = 'items';
  function render() {
    const T = TABLES[tab];
    $('#codexWin').innerHTML = `<div class="panel win codex">${SC.xbtn('cxClose')}
      <div class="cx-tabs">${Object.keys(TABLES).map((k) => `<button class="pbtn ${k === tab ? 'go' : ''}" data-cx="${k}">${TABLES[k].title}</button>`).join('')}</div>
      <div class="cx-scroll"><table class="cx"><thead><tr>${T.head.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
      <tbody>${T.rows().map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
    $('#cxClose').onclick = () => SC.openCodex(null);
    SC.$$('[data-cx]').forEach((b) => (b.onclick = () => { SC.sfx('click'); tab = b.dataset.cx; render(); }));
  }
  SC.openCodex = (which) => {
    SC.sfx('click');
    $('#codexWin').classList.toggle('show', !!which);
    if (which) { tab = which; render(); }
  };
  $('#codexWin').addEventListener('pointerdown', (e) => { if (e.target.id === 'codexWin') SC.openCodex(null); });
  SC.$$('[data-codex]').forEach((b) => (b.onclick = () => SC.openCodex(b.dataset.codex)));
})();
