/* Reusable UI pieces: values, stats, effect chips, the one card layout, chest, badges. */
(function () {
  const C = SC.C;
  SC.RAR = (r) => AB.RARITIES[r | 0] || AB.RARITIES[0];
  SC.baseRarity = (v) => Math.max(0, Math.min(4, Math.floor(5 * (v.round - 1) / v.total))); // item tier of the current round
  SC.leagueBadge = (l, champ) => champ ? '<span class="badge CH">CHAMP</span>' : l != null ? `<span class="badge L${l}">${C.LEAGUE_NAMES[l]}</span>` : '';

  // Values: gold is the only thing shown in gold colour.
  SC.gold = (n, cls) => `<span class="val v-gold ${cls || ''}">${SC.icon('coin')}<b>${n}</b></span>`;
  SC.score = (n, cls) => `<span class="val v-score ${cls || ''}">${SC.icon('score')}<b>${n}</b></span>`;
  SC.rating = (n, cls) => `<span class="val v-rating ${cls || ''}">${SC.icon('rating')}<b>${n}</b></span>`;

  /* Every stat and effect: symbol + colour + format. Text is always drawn in the stat's colour.
     pct: value is a fraction shown as %, label: short word after the number. */
  const FX = {
    hp:            { icon: 'hp', color: '#ff7070' },
    atk:           { icon: 'atk', color: '#ffb067' },
    arm:           { icon: 'arm', color: '#8fbcff' },
    agi:           { icon: 'agi', color: '#79e38f' },
    crit:          { icon: 'crit', color: '#e59cff', int: true },     // chance, shown as a whole number (12 = 12%)
    critDmg:       { icon: 'critdmg', color: '#c77dff', int: true },  // extra damage of a critical hit, whole number
    hpPct:         { icon: 'hp', color: '#ff7070', pct: true },
    atkPct:        { icon: 'atk', color: '#ffb067', pct: true },
    agiPct:        { icon: 'agi', color: '#79e38f', pct: true },
    lifesteal:     { icon: 'leech', color: '#ff6f8f', pct: true, label: 'lifesteal' },
    burnOnHit:     { icon: 'burn', color: '#ff8a3d', pct: true, label: 'burn' },
    poisonOnHit:   { icon: 'poison', color: '#a3e635', pct: true, label: 'poison' },
    thorns:        { icon: 'thorns', color: '#c8e06a', pct: true, label: 'thorns' },
    armorPen:      { icon: 'pen', color: '#d6e0ea', label: 'pierce' },
    startShield:   { icon: 'shield', color: '#9fd3ff', pct: true, label: 'shield' },
    goldPerBattle: { icon: 'coin', color: '#ffcf33', label: 'per fight' },
    regen:         { icon: 'regen', color: '#7dff8a', pct: true, label: 'heal per 3s' },
    abilityPct:    { icon: 'up', color: '#ffe680', pct: true, label: 'ability' },
    dodge:         { icon: 'fx_dodge', color: '#d8e6ff', pct: true, label: 'dodge' },
    potion:        { icon: 'i_potion', color: '#ff7070', pct: true, label: 'potion' },
    revive:        { icon: 'fx_revive', color: '#ffb36b', pct: true, label: 'revive' },
    execute:       { icon: 'fx_execute', color: '#ffb067', pct: true, label: 'execute' },
    quick:         { icon: 'fx_quick', color: '#ffe066', pct: true, label: 'quick start' },
    haste:         { icon: 'fx_haste', color: '#ffe680', pct: true, label: 'ability haste' },
  };
  SC.FX = FX;
  // What each mechanic does (item tooltips explain every effect they carry).
  SC.EXPLAIN = {
    critDmg: 'Critical damage: a critical hit deals this many percent extra damage.',
    lifesteal: 'Heals the carrier for this share of the damage it deals.',
    burnOnHit: 'Attacks set the target on fire: it takes this share of the attack as damage every second for 3s. A new burn refreshes it.',
    poisonOnHit: 'Attacks poison the target: this share of the attack as damage every second for 5s. Up to 5 poisons stack.',
    thorns: 'Reflects this share of the damage taken back to the attacker, ignoring armor.',
    armorPen: 'Ignores this much of the target\'s armor.',
    startShield: 'Starts every fight with a shield worth this share of max HP. Shields absorb damage first.',
    goldPerBattle: 'Extra gold after every fight.',
    regen: 'Heals every unit on the field by this share of its max HP every 3s.',
    abilityPct: 'Abilities heal, shield and hit harder.',
    dodge: 'Chance to avoid a normal attack completely.',
    potion: 'Once per fight, when HP drops below 40%, heals this share of max HP.',
    revive: 'Once per fight, comes back to life with this share of max HP.',
    execute: 'Deals this much extra damage to targets below 30% HP.',
    quick: 'Starts the fight with this much of its first attack already charged.',
    haste: 'Abilities trigger this much more often.',
    crit: 'Critical chance: the chance in percent to land a critical hit.',
    arm: 'Armor: each point cuts the damage taken by 1% (at most 75%).',
    agi: 'Agility sets the attack speed: 100 agility is one attack per second.',
  };
  SC.explainFx = (fx) => Object.keys(fx || {}).filter((k) => SC.EXPLAIN[k]).map((k) => `<div class="expl"><span style="color:${FX[k].color}">${SC.icon(FX[k].icon)}</span> ${SC.EXPLAIN[k]}</div>`).join('');
  const num = (k, v) => { const d = FX[k]; if (d.int) return Math.round(v * 100); const x = d.pct ? Math.round(v * 1000) / 10 : Math.round(v * 10) / 10; return x + (d.pct ? '%' : ''); };
  // One chip: icon + "+value label", all in the stat colour.
  SC.chip = (k, v, plus) => { const d = FX[k]; if (!d || !v) return ''; return `<span class="fx" style="color:${d.color}">${SC.icon(d.icon)}<b>${plus === false ? '' : '+'}${num(k, v)}</b>${d.label ? `<i>${d.label}</i>` : ''}</span>`; };
  SC.chips = (fx, m) => Object.keys(fx || {}).map((k) => SC.chip(k, fx[k] * (m || 1))).join('');

  // Item effects: "per" for the carrier, "aura" (banners) for the squad or one row, plus its ability.
  SC.itemFx = (it, noAbil) => {
    const d = AB.ITEMS[it.id];
    if (d.aura) return `<div class="fxs"><span class="aura-l">${d.row === 'front' ? 'Front row' : d.row === 'back' ? 'Back row' : 'All units'}</span>${SC.chips(d.aura)}</div>`;
    return `<div class="fxs">${SC.chips(d.per)}</div>` + (noAbil ? '' : (d.abil || []).map((a) => `<div class="ds ab">${a.desc}</div>`).join(''));
  };
  // Set name with one dot per set piece; lit dots = pieces the unit already carries (u optional).
  // withThis: also mark the piece this card would add, but only when the unit already started the set.
  SC.setDots = (setId, u, withThis) => {
    const have = u ? new Set(u.items.filter((it) => AB.ITEMS[it.id].set === setId).map((it) => it.id)).size : 0;
    if (!have) withThis = false;
    return `<span class="setn">${AB.SETS[setId].name}<span class="dots">${[...Array(AB.SETS[setId].size).keys()].map((k) => `<i class="${k < have ? 'on' : k < have + (withThis ? 1 : 0) ? 'new' : ''}"></i>`).join('')}</span></span>`;
  };

  // Base stats: 3 per row (critical damage right after critical chance).
  SC.STAT_KEYS = ['hp', 'atk', 'arm', 'agi', 'crit', 'critDmg'];
  SC.stats = (s, keys) => `<div class="stats">${(keys || SC.STAT_KEYS).map((k) => `<span class="st" style="color:${FX[k].color}" title="${AB.STATS[k].name}">${SC.icon(FX[k].icon)}<b>${num(k, s[k])}</b></span>`).join('')}</div>`;
  // Extra effects of a unit spec (lifesteal, burn, …) as chips.
  // HP bar: thick, with a tick every 100 base HP so tougher units show more segments.
  // Level badge (optional) sits left of the bar.
  SC.hpBar = (pct, maxHp, lvl) => `<div class="hpw">${lvl ? `<span class="lv">${lvl}</span>` : ''}<div class="hp${maxHp > 100 ? ' tk' : ''}" style="--tk:${maxHp ? (10000 / maxHp).toFixed(2) : 100}%"><i style="width:${pct == null ? 100 : pct}%"></i><s></s></div></div>`;
  // Set and synergy bonuses as one line each.
  SC.bonusLine = (name, have, of, fx, on) => `<div class="bonus ${on ? 'on' : ''}"><span class="bn">${name} <b class="num">${have}/${of}</b></span><span class="fxs">${fx ? SC.chips(fx) : ''}</span></div>`;
  SC.specExtras = (s) => ['lifesteal', 'burnOnHit', 'poisonOnHit', 'thorns', 'armorPen', 'startShield', 'dodge', 'potion', 'revive', 'execute', 'quick', 'haste', 'goldPerBattle'].map((k) => SC.chip(k, s[k], false)).join('');

  // Loot chest in a rarity colour.
  SC.chest = (color) => `<svg class="chest" viewBox="0 0 11 9" shape-rendering="crispEdges"><rect x="0" y="2" width="11" height="7" fill="#1a0f06"/><rect x="1" y="3" width="9" height="5" fill="${color}"/><rect x="1" y="1" width="9" height="2" fill="${color}"/><rect x="0" y="0" width="11" height="1" fill="#1a0f06"/><rect x="0" y="0" width="1" height="3" fill="#1a0f06"/><rect x="10" y="0" width="1" height="3" fill="#1a0f06"/><rect x="1" y="4" width="9" height="1" fill="#1a0f06" opacity=".55"/><rect x="5" y="4" width="1" height="2" fill="#ffe9a0"/><rect x="1" y="1" width="9" height="1" fill="#fff" opacity=".3"/></svg>`;

  // Red square close button (use for every close).
  SC.xbtn = (id) => `<button class="xbtn" id="${id}" title="Close">${SC.icon('x')}</button>`;

  /* THE card. Used by shop, rewards, events, level-up choices. One layout everywhere:
       price (top left, in front, optional) · art · name · body · badge below the bottom frame
     o = { art, name, body, badge, color, price, poor, sold, attrs, cls } */
  SC.card = (o) => `<div class="card ${o.cls || ''} ${o.sold ? 'sold' : ''} ${o.poor ? 'poor' : ''}" style="--rc:${o.color || '#8a7a99'}" ${o.attrs || ''}>
      ${o.price != null ? `<div class="price">${SC.gold(o.price)}</div>` : ''}${o.corner || ''}
      <div class="art">${o.art}</div>
      <div class="nm">${o.name}</div>
      <div class="body">${o.body || ''}</div>
      <div class="badge-b">${o.badge}</div>
    </div>`;

  const KIND = { evolve: '#4fbf6a', special: '#b48cff', event: '#d04f6a', perk: '#b07a45', unit: '#c98a3a' }; // perk brown = also the perk colour in unit windows (css --perk)
  SC.KIND = KIND;
  // Stats of a unit type at its level without items (cards, tooltips).
  SC.baseSpec = (type) => AB.unitSpec({ type, lvl: AB.UNITS[type].lvl, items: [], perks: [] }, null);
  SC.abilList = (type) => AB.baseDef(type).abilities.map((a) => `<div class="ds ab">${a.desc}</div>`).join('');
  // Perk: passive power-up for one unit, no item slot, no set.
  SC.perkCard = (o, extra) => { const d = AB.PERKS[o.id]; return Object.assign({ art: SC.icon(d.icon, 'big'), name: d.name, body: `<div class="fxs">${SC.chips(d.per)}</div><div class="ds set perk-note">Permanent · uses no item slot</div>`, badge: 'Perk', color: KIND.perk }, extra); };
  // Item kind line: "Weapon · Warrior set".
  SC.itemKind = (d) => (AB.SLOTS[d.slot] || 'Item') + (d.set ? ' · ' + AB.SETS[d.set].name : '');
  // Item card: effects, ability, set name with dots (u = the unit it would go to) pinned to the bottom.
  SC.itemCard = (it, extra, u) => {
    const d = AB.ITEMS[it.id], R = SC.RAR(d.r);
    const compact = extra && extra.compact; // shop cards: the ability as a short tag (full text in the tooltip)
    const ab = compact && d.abil ? `<div class="ds abt" style="color:${R.color}">+ ability</div>` : '';
    return Object.assign({ art: SC.icon(d.icon, 'big'), name: d.name, body: SC.itemFx(it, compact) + ab + (d.set ? `<div class="ds set">${SC.setDots(d.set, u, u && !AB.hasItem(u, it.id))}</div>` : ''), badge: R.name + (d.banner ? ' banner' : ''), color: R.color }, extra);
  };
  // Evolve offer: one of your units and the unit it becomes.
  // A level-up (Lv6+, same type) shows the better gear of the next level.
  SC.evolveCard = (o, extra) => {
    const to = AB.UNITS[o.to], lvl = o.to === o.type ? o.lvl + 1 : to.lvl, up = o.to === o.type;
    const body = up ? `<div class="ds">Lv${o.lvl} → Lv${lvl}</div><div class="ds tags" style="color:${AB.GEAR[lvl].color}">${AB.GEAR[lvl].name} gear</div>` : `<div class="ds">${AB.UNITS[o.type].name} → Lv${lvl}</div><div class="ds tags">${to.tags}</div>`;
    return Object.assign({ art: SC.sprite(o.to, '', lvl), name: to.name, body, badge: (up ? 'Level up · Lv' : 'Evolve · Lv') + lvl, color: KIND.evolve }, extra);
  };
  SC.specialCard = (o, extra) => { const d = AB.SPECIALS[o.kind]; return Object.assign({ art: SC.icon(d.icon, 'big'), name: d.name, body: `<div class="ds">${d.desc}</div>`, badge: 'Perk', color: KIND.perk }, extra); };
  SC.offerCard = (o, extra, u) => o.kind === 'evolve' ? SC.evolveCard(o, extra) : o.kind === 'item' ? SC.itemCard(o, extra, u) : o.kind === 'perk' ? SC.perkCard(o, extra) : SC.specialCard(o, extra);
  SC.eventCard = (c, extra, u) => {
    if (c.id === 'sacrifice') return Object.assign({ art: SC.icon('e_altar', 'big'), name: 'Sacrifice', body: `<div class="ds">Reborn one level higher, plus</div><div class="ds">${SC.icon(AB.ITEMS[c.item.id].icon)} <span style="color:${SC.RAR(AB.ITEMS[c.item.id].r).color}">${AB.ITEMS[c.item.id].name}</span></div>`, badge: 'Pick a unit', color: KIND.event }, extra);
    if (c.id === 'mystery') return Object.assign({ art: SC.icon('e_mystery', 'big'), name: 'Mystery item', body: '<div class="ds">A random item. Its rarity can be lower or higher.</div>', badge: 'Gamble', color: KIND.special }, extra);
    if (c.id === 'trade') return Object.assign({ art: SC.icon('e_merchant', 'big'), name: 'Trade', body: '<div class="ds">Pick one of your items below: it becomes a random item one rarity higher.</div>', badge: 'Pick an item', color: KIND.event }, extra);
    return SC.itemCard(c.item, Object.assign({ badge: 'Take' }, extra), u);
  };
})();
