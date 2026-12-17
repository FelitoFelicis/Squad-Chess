// Battle simulation, tournament logic and bot AI. Runs in the browser (singleplayer) and in Node (server).
(function (root) {
  const AB = root.AB || (root.AB = {});
  if (typeof module !== 'undefined' && module.exports && !AB.CONFIG) require('./data.js');
  const C = AB.CONFIG;

  // ---------- RNG ----------
  function rngFrom(seed) {
    let a = (seed >>> 0) || 1;
    const f = function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.int = (n) => Math.floor(f() * n);
    f.pick = (arr) => arr[Math.floor(f() * arr.length)];
    f.shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
    return f;
  }
  AB.rngFrom = rngFrom;

  // ---------- Unit stats ----------
  // 3x3 squad: local index l = pos % 9, column = floor(l / 3) (0 front, 1 middle, 2 back), lane = l % 3.
  const colOf = (pos) => (pos >= 1000 ? 1 : Math.floor((pos % 9) / 3));
  const isFront = (pos) => pos < 1000 && colOf(pos) === 0;
  AB.isFront = isFront; AB.colOf = colOf;
  AB.BOARD = 9;

  function baseDef(type) { return AB.UNITS[type] || AB.MONSTERS[type] || AB.TOKENS[type]; }
  AB.baseDef = baseDef;

  const RM = (r) => (AB.RARITIES[r | 0] || AB.RARITIES[0]).mult;
  AB.RM = RM;
  function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  AB.hashStr = hashStr;
  const MASTERY_BY_ID = {};
  for (const L in AB.MASTERIES) for (const m of AB.MASTERIES[L]) MASTERY_BY_ID[m.id] = m;
  AB.upgradeDef = (id) => AB.TRAITS[id] || MASTERY_BY_ID[id] || null;
  AB.lineOf = (type) => (AB.UNITS[type] ? AB.UNITS[type].base : type);
  // Unit tree: 2 branches at every level. Lv2 = the base's 2 classes, Lv3/Lv4 = the class's 2 traits (AB.TREES), Lv5/Lv6 = 2 masteries.
  AB.upgradeOptions = function (u, L) {
    const b = AB.UNITS[u.type]; if (!b) return [];
    if (L === 2) {
      if (b.tier !== 1) return [];
      return b.classes.map((id) => { const c = AB.UNITS[id]; return { kind: 'class', id, name: c.name, desc: c.abilities.map((a) => a.desc).join(' ') }; });
    }
    if (L === 3 || L === 4) {
      const tree = AB.TREES[u.type] || AB.TREES.DEFAULT;
      return tree[L].filter((k) => !(u.traits || []).includes(k)).map((id) => Object.assign({ kind: 'trait', id }, AB.TRAITS[id]));
    }
    return (AB.MASTERIES[L] || []).map((m) => Object.assign({ kind: 'mastery' }, m));
  };
  // Item set bonus of one unit: { setId: { n, fx } } for sets with 2+ different pieces.
  function unitSets(unit) {
    const have = {};
    for (const it of unit.items || []) { const d = AB.ITEMS[it.id]; if (d && d.set) (have[d.set] = have[d.set] || new Set()).add(it.id); }
    const out = {};
    for (const k in have) { const n = Math.min(3, have[k].size); if (n >= 2) out[k] = { n, fx: AB.SETS[k][n] }; }
    return out;
  }
  AB.unitSets = unitSets;
  // Squad synergies: units of each base line on the field. { line: { n, tier (0|2|4), fx } }
  function squadSynergy(p) {
    const cnt = {};
    if (p && p.board) for (const u of p.board) if (u && AB.UNITS[u.type]) { const l = AB.lineOf(u.type); cnt[l] = (cnt[l] || 0) + 1; }
    const out = {};
    for (const l in cnt) { const n = cnt[l], tier = n >= 4 ? 4 : n >= 2 ? 2 : 0; out[l] = { n, tier, fx: tier ? AB.SYNERGIES[l][tier] : null }; }
    return out;
  }
  AB.squadSynergy = squadSynergy;
  // Items a unit can carry: its level + Satchel slots.
  AB.itemCap = (u) => C.ITEM_SLOTS_BASE + C.ITEM_SLOTS_PER_LVL * (u.lvl - 1) + (u.bonusSlots || 0); // Lv1 3, Lv2 5, ...
  AB.canEquip = (u, it) => u.items.length < AB.itemCap(u) || u.items.some((o) => o.id === it.id && (o.r | 0) === (it.r | 0) && o.lvl + (it.lvl || 1) <= C.ITEM_MAX_LEVEL);
  // Gold for selling a unit (making room, Soul Contract).
  AB.sellValue = (u) => Math.max(1, Math.floor(3 * (u.copies || Math.pow(2, u.lvl - 1)) * C.SELL_REFUND));
  // Banner auras of every item carried by a unit on the field: { all, front, back } effect sums.
  function squadAura(p) {
    const A = { all: {}, front: {}, back: {} };
    if (!p || !p.board) return A;
    for (const u of p.board) if (u) for (const it of u.items || []) {
      const d = AB.ITEMS[it.id]; if (!d || !d.aura) continue;
      const m = it.lvl * RM(it.r), T = A[d.row || 'all'];
      for (const k in d.aura) T[k] = (T[k] || 0) + d.aura[k] * m;
    }
    return A;
  }
  AB.squadAura = squadAura;

  // Full combat spec of a unit for a given player (traits, items, squad banners). pos optional (row banners).
  function unitSpec(unit, player, pos) {
    const b = baseDef(unit.type);
    const L = unit.lvl - 1, f = 1 + 0.55 * L;
    const s = {
      type: unit.type, uid: unit.uid, name: b.name, lvl: unit.lvl, role: b.role,
      targeting: b.targeting || null, taunt: !!b.taunt, aura: b.aura || null,
      hp: b.hp * f, atk: b.atk * f, arm: b.arm + 2 * L, agi: b.agi + 4 * L, crit: b.crit + 0.02 * L,
      critDmg: b.critDmg != null ? b.critDmg : C.CRIT_BONUS,
      lifesteal: 0, burnOnHit: 0, poisonOnHit: b.poisonOnHit || 0, thorns: 0, armorPen: b.armorPen || 0,
      startShield: 0, goldPerBattle: (b.goldPerBattle || 0) * unit.lvl,
      dodge: 0, potion: 0, revive: 0, execute: 0, quick: 0, haste: 0,
      abilities: b.abilities || [], abilityMult: 1 + 0.25 * L,
    };
    let hpM = 1, atkM = 1, agiM = 1, ascend = false;
    const add = (fx, m) => {
      for (const k in fx) {
        const v = fx[k] * (m || 1);
        if (k === 'hpPct') hpM += v; else if (k === 'atkPct') atkM += v; else if (k === 'agiPct') agiM += v;
        else if (k === 'abilityPct') s.abilityMult += v; else if (k === 'ascend') ascend = true;
        else if (k !== 'regen') s[k] = (s[k] || 0) + v;
      }
    };
    for (const id of unit.traits || []) { const d = AB.upgradeDef(id); if (d) add(d.fx); }
    for (const it of unit.items || []) { const d = AB.ITEMS[it.id]; if (d && d.per) add(d.per, it.lvl * RM(it.r)); }
    for (const id of unit.perks || []) { const d = AB.PERKS[id]; if (d) add(d.per, 1); }
    const sets = unitSets(unit); for (const k in sets) add(sets[k].fx);
    if (pos != null && pos < 1000 && AB.UNITS[unit.type]) { const syn = squadSynergy(player)[AB.lineOf(unit.type)]; if (syn && syn.fx) add(syn.fx); }
    const A = squadAura(player);
    add(A.all);
    if (pos != null && pos < 1000) add(isFront(pos) ? A.front : colOf(pos) === 2 ? A.back : {});
    s.hp *= hpM; s.atk *= atkM; s.agi *= agiM;
    for (const k in AB.FX_CAP) s[k] = Math.min(s[k] || 0, AB.FX_CAP[k]);
    const speed = (1 - s.haste) * (ascend ? 0.72 : 1); // ability haste and the Ascension mastery
    if (speed < 1) s.abilities = s.abilities.map((a) => Object.assign({}, a, a.n ? { n: Math.max(1, Math.round(a.n * speed)) } : {}, a.every ? { every: a.every * speed } : {}));
    s.hp = Math.round(s.hp); s.atk = Math.round(s.atk * 10) / 10; s.arm = Math.round(s.arm); s.agi = Math.round(s.agi);
    return s;
  }
  AB.unitSpec = unitSpec;

  function specPower(list) {
    let dps = 0, ehp = 0;
    for (const s of list) {
      const abil = (s.abilities.length ? 0.35 : 0) * s.abilityMult;
      dps += s.atk * s.agi / 100 * (1 + s.crit * s.critDmg) * (1 + abil + s.burnOnHit + s.poisonOnHit + s.lifesteal);
      ehp += (s.hp * (1 + s.startShield)) * (1 + s.arm / 50) * (1 + s.thorns);
    }
    return Math.sqrt(dps * ehp);
  }
  AB.specPower = specPower;

  function boardUnits(p) { return p.board.map((u, i) => u && { u, pos: i }).filter(Boolean); }
  function playerPower(p) { return specPower(boardUnits(p).map(({ u, pos }) => unitSpec(u, p, pos))); }
  AB.playerPower = playerPower;

  // Expected power of an average player at round r (keeps neutrals from being farmed by weak teams)
  const OPEN = () => C.BOSS_ROUND; // opening rounds scale purely to the player's own power
  function curvePower(r) { return 75 * Math.pow(1 + Math.max(0, r - OPEN()) / 6, 1.15); }
  AB.curvePower = curvePower;
  function neutralTarget(r, myPower, d, boss) {
    const base = r <= OPEN() ? Math.max(10, myPower) : Math.max(curvePower(r) * 0.8, myPower);
    return base * C.DIFFICULTIES[d].mult * (boss ? 1.1 : 1);
  }
  AB.neutralTarget = neutralTarget;

  // ---------- Battle ----------
  function side(specsWithPos, opts) { return { units: specsWithPos, regen: (opts && opts.regen) || 0, owners: (opts && opts.owners) || null }; }
  AB.side = side;

  function simulate(A, B, seed, wantLog) {
    const rng = rngFrom(seed);
    const DT = C.BATTLE_DT;
    const all = [];
    const log = wantLog ? [] : null;
    let t = 0, nextId = 1;
    const sides = [A, B];
    const ev = (o) => { if (log) { o.t = Math.round(t * 100) / 100; log.push(o); } };

    function add(sideIdx, spec, pos, owner, token) {
      const c = Object.assign({}, spec, {
        id: nextId++, side: sideIdx, pos, owner: owner || 0, token: !!token, maxHp: spec.hp, hp: spec.hp, shield: 0,
        gauge: rng() * 40, attacks: 0, hits: 0, alive: true, buffs: [], dots: [], dotClock: 0,
        timers: (spec.abilities || []).map((a) => (a.trigger === 'timer' ? (a.first || a.every) : 0)),
      });
      all.push(c);
      return c;
    }
    const snapshot = (c) => ({ id: c.id, type: c.type, side: c.side, pos: c.pos, name: c.name, lvl: c.lvl, maxHp: Math.round(c.maxHp), hp: Math.round(c.hp), sh: Math.round(c.shield), owner: c.owner, token: c.token });

    sides.forEach((S, si) => S.units.forEach((x) => add(si, x.spec, x.pos, x.owner)));
    const alive = (si) => all.filter((c) => c.alive && c.side === si);
    const enemiesOf = (c) => alive(1 - c.side);
    const alliesOf = (c) => alive(c.side);

    function stat(c, k) {
      let m = 1;
      for (const b of c.buffs) if (b.stat === k && b.until > t) m += b.pct;
      m = Math.max(0.3, m);
      return c[k] * m;
    }
    function neighbours(c) {
      if (c.pos >= 1000) return [];
      const base = c.pos - (c.pos % 9), l = c.pos % 9, col = Math.floor(l / 3), lane = l % 3;
      const ps = [];
      if (lane > 0) ps.push(base + col * 3 + lane - 1);
      if (lane < 2) ps.push(base + col * 3 + lane + 1);
      if (col > 0) ps.push(base + (col - 1) * 3 + lane);
      if (col < 2) ps.push(base + (col + 1) * 3 + lane);
      return alive(c.side).filter((o) => ps.includes(o.pos));
    }
    function pickTarget(c, mode) {
      const es = enemiesOf(c); if (!es.length) return null;
      mode = mode || c.targeting || (c.role === 'melee' ? 'melee' : 'ranged');
      if (mode === 'weakest') return es.reduce((a, b) => (b.hp + b.shield < a.hp + a.shield ? b : a));
      if (mode === 'backmost') { const mx = Math.max(...es.map((e) => colOf(e.pos))); return rng.pick(es.filter((e) => colOf(e.pos) === mx)); }
      if (mode === 'melee') {
        const taunt = es.filter((e) => e.taunt);
        if (taunt.length && rng() < 0.5) return rng.pick(taunt);
        const mn = Math.min(...es.map((e) => colOf(e.pos))); const front = es.filter((e) => colOf(e.pos) === mn);
        if (rng() < 0.75) return rng.pick(front);
        return rng.pick(es);
      }
      if (mode === 'ranged') {
        const mn = Math.min(...es.map((e) => colOf(e.pos))); const front = es.filter((e) => colOf(e.pos) === mn);
        if (rng() < 0.4) return rng.pick(front);
        return rng.pick(es);
      }
      return rng.pick(es);
    }
    const sdMult = () => (t > C.SUDDEN_DEATH ? 1 + (t - C.SUDDEN_DEATH) * 0.15 : 1);

    function absorb(tg, dmg) {
      if (tg.shield > 0) { const a = Math.min(tg.shield, dmg); tg.shield -= a; dmg -= a; }
      tg.hp -= dmg;
    }
    // Healing Potion: once, when HP drops below 40%.
    function drink(c) {
      if (c.potion && !c.potionUsed && c.alive && c.hp < c.maxHp * 0.4) { c.potionUsed = true; ev({ e: 'item', g: c.id, k: 'potion' }); heal(c, c, c.maxHp * c.potion); }
    }
    function kill(c) {
      if (!c.alive || c.hp > 0) return;
      if (c.revive && !c.revived) { // Phoenix Feather: come back once
        c.revived = true; c.hp = 0; c.dots = []; ev({ e: 'item', g: c.id, k: 'revive' }); heal(c, c, c.maxHp * c.revive); return;
      }
      c.alive = false; c.hp = 0;
      ev({ e: 'death', g: c.id });
      c.abilities.forEach((a) => { if (a.trigger === 'death') fire(a, c, {}); });
    }
    function deal(src, tg, raw, o) {
      if (!tg || !tg.alive) return 0;
      o = o || {};
      if (o.kind === 'atk' && tg.dodge && rng() < tg.dodge) { ev({ e: 'miss', s: src.id, g: tg.id }); return 0; }
      let dmg = raw;
      let crit = false;
      if (src.execute && tg.hp < tg.maxHp * 0.3) dmg *= 1 + src.execute;
      if (o.canCrit && rng() < stat(src, 'crit')) { crit = true; dmg *= 1 + src.critDmg; }
      if (!o.trueDmg) { const arm = Math.max(0, stat(tg, 'arm') - (src.armorPen || 0)); dmg = dmg * 50 / (50 + arm); }
      dmg *= sdMult();
      dmg = Math.max(1, dmg);
      absorb(tg, dmg);
      ev({ e: 'dmg', k: o.kind || 'atk', s: src.id, g: tg.id, d: Math.round(dmg), c: crit ? 1 : 0, hp: Math.max(0, Math.round(tg.hp)), sh: Math.round(tg.shield) });
      if (src.lifesteal && src.alive && o.kind !== 'reflect') heal(src, src, dmg * src.lifesteal, true);
      if (tg.thorns && o.kind !== 'reflect' && src.alive) deal(tg, src, dmg * tg.thorns, { kind: 'reflect', trueDmg: true });
      if (tg.hp <= 0) kill(tg);
      else drink(tg);
      if (!tg.alive) return dmg;
      if (!o.noTrigger && o.kind !== 'reflect') {
        tg.hits++;
        tg.abilities.forEach((a) => { if (a.trigger === 'hitN' && tg.hits % a.n === 0) fire(a, tg, { attacker: src }); });
      }
      return dmg;
    }
    function heal(src, tg, amt, quiet) {
      if (!tg.alive) return;
      const before = tg.hp;
      tg.hp = Math.min(tg.maxHp, tg.hp + amt);
      const v = Math.round(tg.hp - before);
      if (v > 0 && (!quiet || v >= 3)) ev({ e: 'heal', s: src.id, g: tg.id, v, hp: Math.round(tg.hp) });
    }
    function addDot(src, tg, kind, dps) {
      if (!tg || !tg.alive || dps <= 0) return;
      if (kind === 'burn') {
        const ex = tg.dots.find((d) => d.kind === 'burn');
        if (ex) { ex.dps = Math.max(ex.dps, dps); ex.until = t + 3; return; }
        tg.dots.push({ kind, dps, until: t + 3, src });
      } else {
        const ps = tg.dots.filter((d) => d.kind === 'poison');
        if (ps.length >= 5) { ps[0].until = t + 5; ps[0].dps = Math.max(ps[0].dps, dps); return; }
        tg.dots.push({ kind, dps, until: t + 5, src });
      }
    }
    function targetsFor(c, mode, ctx) {
      const es = enemiesOf(c);
      switch (mode) {
        case 'current': { const x = ctx.target && ctx.target.alive ? ctx.target : pickTarget(c); return x ? [x] : []; }
        case 'attacker': return ctx.attacker && ctx.attacker.alive ? [ctx.attacker] : [];
        case 'random3': return rng.shuffle(es.slice()).slice(0, 3);
        case 'allEnemies': return es;
        case 'frontRow': { const mn = Math.min(...es.map((e) => colOf(e.pos))); return es.filter((e) => colOf(e.pos) === mn); }
        default: { const x = pickTarget(c, mode); return x ? [x] : []; }
      }
    }
    function fire(a, c, ctx) {
      const e = a.effect, m = c.abilityMult;
      if (e.type !== 'summon') ev({ e: 'abil', s: c.id, n: e.type });
      if (e.type === 'dmg') {
        const raw = stat(c, 'atk') * e.mult * m + (e.armMult ? stat(c, 'arm') * e.armMult : 0);
        const tgs = targetsFor(c, e.target, ctx);
        for (const tg of tgs) {
          deal(c, tg, raw, { kind: 'abil', canCrit: true, noTrigger: a.trigger === 'hitN' });
          if (e.burn) addDot(c, tg, 'burn', stat(c, 'atk') * e.burn * m);
          if (e.poison) addDot(c, tg, 'poison', stat(c, 'atk') * e.poison * m);
          if (e.splash) for (const nb of neighbours(tg)) deal(c, nb, raw * e.splash, { kind: 'splash' });
        }
        if (e.bounce && tgs[0]) {
          let last = tgs[0], amt = raw;
          const hitSet = new Set([last.id]);
          for (let i = 0; i < e.bounce; i++) {
            const pool = enemiesOf(c).filter((x) => !hitSet.has(x.id));
            if (!pool.length) break;
            const nx = rng.pick(pool); amt *= 0.8; hitSet.add(nx.id);
            ev({ e: 'bounce', s: last.id, g: nx.id });
            deal(c, nx, amt, { kind: 'bounce' }); last = nx;
          }
        }
      } else if (e.type === 'heal') {
        const al = alliesOf(c);
        let tgs = [];
        if (e.target === 'self') tgs = [c];
        else if (e.target === 'allAllies') tgs = al;
        else if (al.length) tgs = [al.reduce((x, y) => (y.hp / y.maxHp < x.hp / x.maxHp ? y : x))];
        for (const tg of tgs) heal(c, tg, stat(c, 'atk') * (e.mult || 0) * m + tg.maxHp * (e.hpPct || 0) * m);
      } else if (e.type === 'shield') {
        const al = alliesOf(c);
        const tgs = e.target === 'self' ? [c] : e.target === 'allAllies' ? al : al.length ? [al.reduce((x, y) => (y.hp < x.hp ? y : x))] : [];
        for (const tg of tgs) {
          const v = ((e.flat || 0) + stat(c, 'arm') * (e.armMult || 0)) * m + tg.maxHp * (e.hpPct || 0) * m;
          tg.shield += v; ev({ e: 'shield', g: tg.id, v: Math.round(v), sh: Math.round(tg.shield) });
        }
      } else if (e.type === 'buff') {
        const tgs = e.target === 'self' ? [c] : alliesOf(c);
        for (const tg of tgs) { tg.buffs.push({ stat: e.stat, pct: e.pct * m, until: t + e.dur }); ev({ e: 'buff', g: tg.id, stat: e.stat, p: Math.round(e.pct * m * 100) }); }
      } else if (e.type === 'debuff') {
        for (const tg of targetsFor(c, e.target, ctx)) { tg.buffs.push({ stat: e.stat, pct: -e.pct * Math.min(m, 2), until: t + e.dur }); ev({ e: 'buff', g: tg.id, stat: e.stat, p: -Math.round(e.pct * Math.min(m, 2) * 100) }); }
      } else if (e.type === 'summon') {
        if (alliesOf(c).filter((x) => x.token).length >= 4) return;
        const tk = AB.TOKENS[e.token];
        const f = 1 + 0.55 * (c.lvl - 1);
        const used = new Set(alliesOf(c).map((x) => x.pos));
        const grp = c.pos < 1000 ? c.pos - (c.pos % 9) : 0;
        let pos = [1, 0, 2, 4, 3, 5, 7, 6, 8].map((x) => x + grp).find((p) => !used.has(p));
        if (pos == null) pos = 1000 + all.length;
        const spec = Object.assign({}, tk, { type: e.token, lvl: c.lvl, hp: tk.hp * f, atk: tk.atk * f, arm: tk.arm + c.lvl, agi: tk.agi, crit: tk.crit, critDmg: C.CRIT_BONUS, lifesteal: 0, burnOnHit: 0, poisonOnHit: 0, thorns: 0, armorPen: 0, startShield: 0, abilities: [], abilityMult: 1 });
        const u = add(c.side, spec, pos, c.owner, true);
        ev({ e: 'summon', s: c.id, u: snapshot(u) });
      }
    }
    function attack(c) {
      const tg = pickTarget(c); if (!tg) return;
      deal(c, tg, stat(c, 'atk'), { kind: 'atk', canCrit: true });
      if (c.burnOnHit) addDot(c, tg, 'burn', stat(c, 'atk') * c.burnOnHit);
      if (c.poisonOnHit) addDot(c, tg, 'poison', stat(c, 'atk') * c.poisonOnHit);
      c.attacks++;
      for (const a of c.abilities) if (a.trigger === 'attackN' && c.attacks % a.n === 0 && c.alive) fire(a, c, { target: tg });
    }

    // Battle start: auras, shields, start abilities
    for (const c of all.slice()) if (c.aura) for (const al of all.filter((x) => x.side === c.side)) al.buffs.push({ stat: c.aura.stat, pct: c.aura.pct * c.abilityMult, until: 1e9 });
    for (const c of all) { if (c.startShield) c.shield += c.maxHp * c.startShield; if (c.quick) c.gauge += 100 * c.quick; }
    const init = all.map(snapshot);
    for (const c of all.slice()) c.abilities.forEach((a) => { if (a.trigger === 'start') fire(a, c, {}); });

    let regenClock = 0;
    while (t < C.BATTLE_MAX) {
      if (!alive(0).length || !alive(1).length) break;
      t += DT;
      for (const c of all.slice()) {
        if (!c.alive) continue;
        // damage over time, once per second
        c.dotClock += DT;
        if (c.dotClock >= 1) {
          c.dotClock -= 1;
          c.dots = c.dots.filter((d) => d.until > t);
          for (const d of c.dots) {
            if (!c.alive) break;
            const dmg = d.dps * sdMult();
            absorb(c, dmg);
            ev({ e: 'dmg', k: d.kind, g: c.id, d: Math.round(dmg), hp: Math.max(0, Math.round(c.hp)), sh: Math.round(c.shield) });
            if (c.hp <= 0) kill(c); else drink(c);
          }
          if (!c.alive) continue;
        }
        c.abilities.forEach((a, i) => {
          if (a.trigger === 'timer' && t >= c.timers[i] && c.alive) { c.timers[i] += a.every; fire(a, c, {}); }
        });
        if (!c.alive) continue;
        c.gauge += stat(c, 'agi') * DT;
        if (c.gauge >= 100) { c.gauge -= 100; attack(c); }
      }
      regenClock += DT;
      if (regenClock >= 3) {
        regenClock -= 3;
        sides.forEach((S, si) => { if (S.regen) for (const c of alive(si)) heal(c, c, c.maxHp * S.regen, true); });
      }
    }
    const frac = (si) => {
      const us = all.filter((c) => c.side === si && !c.token);
      const mx = us.reduce((a, c) => a + c.maxHp, 0) || 1;
      return us.reduce((a, c) => a + Math.max(0, c.hp), 0) / mx;
    };
    const a0 = alive(0).length, a1 = alive(1).length;
    let winner;
    if (a0 && !a1) winner = 0; else if (a1 && !a0) winner = 1;
    else { const f0 = frac(0), f1 = frac(1); winner = f0 > f1 ? 0 : f1 > f0 ? 1 : -1; }
    return { winner, dur: Math.round(t * 10) / 10, init, log, hpFrac: [frac(0), frac(1)] };
  }
  AB.simulate = simulate;

  // ---------- Tournament ----------
  const BOT_NAMES = ['Grim', 'Vex', 'Nova', 'Brakk', 'Lyra', 'Moss', 'Quill', 'Rune', 'Sable', 'Thorn', 'Ivy', 'Kato', 'Zed', 'Oona', 'Pike', 'Rook', 'Sly', 'Tarn', 'Umbra', 'Wren', 'Ash', 'Bix', 'Cinder', 'Dax', 'Echo', 'Fizz', 'Gale', 'Hex', 'Jinx', 'Kip'];
  const BOT_SUFFIX = ['bot', 'tron', 'ix', 'o', 'us', 'a', 'ling', 'the Bold', 'the Wise', 'Jr'];

  const isNeutralType = (t) => t === 'neutral' || t === 'boss';
  AB.isNeutralType = isNeutralType;

  class Tournament {
    constructor(opts) {
      this.size = opts.size;
      this.seed = opts.seed || Math.floor(Math.random() * 1e9);
      this.rng = rngFrom(this.seed);
      this.Q = opts.qualRounds || C.QUAL_ROUNDS;
      this.L = opts.leagueRounds != null ? opts.leagueRounds : C.LEAGUE_ROUNDS;
      this.F = opts.finalRounds != null ? opts.finalRounds : C.FINAL_ROUNDS;
      this.total = this.Q + this.L + this.F;
      this.round = 0;
      this.uidc = 1;
      this.ended = false;
      this.players = [];
      (opts.humans || []).slice(0, C.MAX_HUMANS).forEach((h) => this.addPlayer(h.id, h.name, true));
      let i = 0;
      while (this.players.length < this.size) {
        const nm = BOT_NAMES[i % BOT_NAMES.length] + ' ' + BOT_SUFFIX[Math.floor(i / BOT_NAMES.length) % BOT_SUFFIX.length] + (i >= BOT_NAMES.length * BOT_SUFFIX.length ? ' ' + Math.floor(i / 300) : '');
        this.addPlayer('bot' + i, nm, false);
        i++;
      }
      this.byId = new Map(this.players.map((p) => [p.id, p]));
    }
    addPlayer(id, name, human) {
      const p = {
        id, name, human, bot: !human, skill: 0.45 + this.rng() * 0.9,
        gold: C.START_GOLD, score: 0, phasePts: 0, slots: C.START_SLOTS,
        board: Array(9).fill(null),
        shop: null, pendingReward: null, pendingEvent: null, notice: null, difficulty: 1, champion: null, ready: false,
        league: null, champ: false, wins: 0, losses: 0, history: [], last: null, match: null,
      };
      // Opening: the squad starts empty, first unit is picked from a reward dialogue.
      p.pendingReward = this.genReward(p, 0, 'units');
      this.players.push(p);
      return p;
    }
    newUnit(type, lvl) {
      lvl = lvl || 1;
      const u = { uid: 'u' + this.uidc++, type, lvl, copies: Math.pow(2, lvl - 1), items: [], traits: [], perks: [], pend: [] };
      for (let L = 2; L <= lvl; L++) u.pend.push(L);
      return u;
    }
    // A ready-made unit of a basic line at lvl: its class and traits are rolled now, so offers show what you get.
    rollUnit(base, lvl) {
      const u = this.newUnit(base, 1);
      for (let L = 2; L <= lvl; L++) { u.lvl = L; const opts = AB.upgradeOptions(u, L); if (opts.length) this.applyChoice(u, this.rng.pick(opts)); }
      return { kind: 'unit', type: u.type, lvl: u.lvl, traits: u.traits };
    }
    unitFromOffer(o) {
      const u = this.newUnit(o.type, o.lvl);
      if (o.traits) { u.traits = o.traits.slice(); u.pend = []; }
      return u;
    }
    phaseOf(r) { return r <= this.Q ? 'qual' : r <= this.Q + this.L ? 'league' : 'final'; }
    typeOf(r) {
      const B = C.BOSS_ROUND;
      if (r < B) return 'neutral';
      if (r === B || (C.BOSS_EVERY && (r - B) % C.BOSS_EVERY === 0)) return 'boss';
      if (r % 2 === 1) return 'neutral';
      return ['pvp', 'team', 'pvp', 'single'][Math.floor((r - B - 2) / 2) % 4];
    }
    humans() { return this.players.filter((p) => p.human); }

    start() { this.nextRound(); }

    nextRound() {
      this.round++;
      const r = this.round, type = this.typeOf(r);
      this.phase = this.phaseOf(r);
      for (const p of this.players) {
        p.ready = false; p.fought = false;
        p.match = { type, opp: [], allies: [] };
        p.shop = this.genShop(p);
        p.champion = null; // single duels: the player picks a fighter each time
      }
      if (!isNeutralType(type)) {
        for (const g of this.groups()) this.pairGroup(g, type);
      }
      for (const p of this.players) if (p.bot) this.botPrep(p);
    }
    groups() {
      const ps = this.players;
      if (this.phase === 'qual') return [ps.slice()];
      if (this.phase === 'league') return [0, 1, 2, 3].map((l) => ps.filter((p) => p.league === l));
      return [ps.filter((p) => p.champ)].concat([0, 1, 2, 3].map((l) => ps.filter((p) => !p.champ && p.league === l))).filter((g) => g.length);
    }
    pairGroup(g, type) {
      const rng = this.rng;
      g.forEach((p) => (p._k = p.phasePts + p.score * 0.001 + rng() * 0.5));
      g.sort((a, b) => b._k - a._k);
      for (let i = 0; i + 1 < g.length; i += 2) if (rng() < 0.3 && i + 2 < g.length) [g[i + 1], g[i + 2]] = [g[i + 2], g[i + 1]];
      let i = 0;
      if (type === 'team') {
        for (; i + 3 < g.length; i += 4) {
          const [a, b, c, d] = g.slice(i, i + 4);
          for (const [x, ally, o1, o2] of [[a, d, b, c], [d, a, b, c], [b, c, a, d], [c, b, a, d]]) { x.match.allies = [ally.id]; x.match.opp = [o1.id, o2.id]; }
          a.match.teamKey = b.match.teamKey = c.match.teamKey = d.match.teamKey = a.id + '|' + b.id;
        }
      }
      for (; i + 1 < g.length; i += 2) {
        const a = g[i], b = g[i + 1];
        if (type === 'team') { a.match.type = b.match.type = 'pvp'; }
        a.match.opp = [b.id]; b.match.opp = [a.id];
      }
      if (i < g.length) {
        const p = g[i]; const ghost = g[rng.int(Math.max(1, g.length - 1))];
        if (p.match.type === 'team') p.match.type = 'pvp';
        p.match.opp = [ghost.id === p.id ? g[0].id : ghost.id]; p.match.ghost = true;
      }
    }

    // ---- shop & rewards ----
    baseRarity(r) { return Math.min(5, Math.floor(r / C.RARITY_ROUND_STEP)); }
    rollRarity(r) { let x = this.baseRarity(r); const q = this.rng(); if (q < 0.2) x++; else if (q < 0.4) x--; return Math.max(0, Math.min(7, x)); }
    unitCost(type, lvl) { return 3 * Math.pow(2, (lvl || 1) - 1); }
    itemCost(id, r) { return Math.round(AB.ITEMS[id].cost * (1 + 0.5 * r)); }
    evolveCost(u) { return Math.max(2, C.EVOLVE_COST_PER_LEVEL * u.lvl); }
    randomItem(r) { return { id: this.rng.pick(Object.keys(AB.ITEMS)), lvl: 1, r: Math.max(0, Math.min(7, r)) }; }
    // Shop: SHOP_UNITS unit slots (evolves of owned units first, then new units), SHOP_ITEMS item slots
    // (items sorted by price, +1 slot, Soul Contract). Never two of the same offer. Banners are rarer.
    genShop(p) {
      const r = this.round, rng = this.rng, units = [], items = [];
      const evolvable = rng.shuffle(this.allUnits(p).filter((u) => u.lvl < C.MAX_LEVEL && !(u.pend && u.pend.length)));
      const bases = rng.shuffle(AB.BASES.slice());
      for (let i = 0; i < C.SHOP_UNITS; i++) {
        if (evolvable.length && rng() < C.SHOP_EVOLVE_CHANCE) {
          const u = evolvable.pop(), opts = AB.upgradeOptions(u, u.lvl + 1);
          if (opts.length) {
            const o = rng.pick(opts);
            units.push({ kind: 'evolve', uid: u.uid, type: u.type, lvl: u.lvl, up: { kind: o.kind, id: o.id }, cost: this.evolveCost(u) });
            continue;
          }
        }
        const type = bases.pop(), lvl = r > 24 && rng() < Math.min(0.35, (r - 24) / 80) ? 2 : 1;
        units.push(Object.assign(this.rollUnit(type, lvl), { cost: this.unitCost(type, lvl) }));
      }
      units.sort((a, b) => (a.kind === 'evolve' ? 0 : 1) - (b.kind === 'evolve' ? 0 : 1));
      const pool = Object.keys(AB.ITEMS).map((id) => ({ id, w: AB.ITEMS[id].banner ? C.SHOP_BANNER_WEIGHT : 1 }));
      // perk places (0..SHOP_PERKS_MAX): Unit Slot first if it rolls, then Satchel, then perks (no duplicates)
      const perks = [], perkIds = rng.shuffle(Object.keys(AB.PERKS)), hasUnits = this.allUnits(p).length > 0;
      const np = rng.int(C.SHOP_PERKS_MAX + 1);
      if (np && p.slots < C.MAX_SLOTS && rng() < C.SHOP_SLOT_CHANCE) perks.push({ kind: 'slot', cost: C.SLOT_COST[p.slots + 1] });
      if (perks.length < np && hasUnits && rng() < C.SHOP_POUCH_CHANCE) perks.push({ kind: 'pouch', cost: C.POUCH_COST });
      while (perks.length < np && hasUnits) { const id = perkIds.pop(); perks.push({ kind: 'perk', id, cost: AB.PERKS[id].cost }); }
      const contract = this.allUnits(p).length >= 2 && rng() < C.SHOP_CONTRACT_CHANCE;
      const n = C.SHOP_ITEMS - perks.length - contract;
      for (let i = 0; i < n && pool.length; i++) {
        let x = rng() * pool.reduce((a, q) => a + q.w, 0), j = 0;
        while (j < pool.length - 1 && (x -= pool[j].w) > 0) j++;
        const id = pool.splice(j, 1)[0].id, rr = this.rollRarity(r);
        items.push({ kind: 'item', id, lvl: 1, r: rr, cost: this.itemCost(id, rr) });
      }
      if (contract) items.push({ kind: 'contract', cost: C.CONTRACT_COST });
      items.sort((a, b) => a.cost - b.cost);
      perks.sort((a, b) => a.cost - b.cost);
      return { units, items, perks };
    }
    // One rarity for the whole dialogue. mode: 'units' (opening, forced), 'gear' (items), or mixed.
    genReward(p, rarity, mode) {
      const r = this.round, rng = this.rng, opts = [];
      const kinds = mode === 'units' ? ['unit', 'unit', 'unit'] : mode === 'gear' ? ['item', 'item', 'item'] : rng.shuffle(['unit', 'item', rng() < 0.5 ? 'unit' : 'item']);
      const bases = rng.shuffle(AB.BASES.slice()), itemsLeft = rng.shuffle(Object.keys(AB.ITEMS));
      for (const k of kinds) {
        if (k === 'unit') opts.push(this.rollUnit(bases.pop(), mode === 'units' ? 1 : 1 + (rarity >= 3 ? 1 : 0) + (rarity >= 6 ? 1 : 0)));
        else opts.push({ kind: 'item', id: itemsLeft.pop(), lvl: 1, r: rarity });
      }
      return { options: opts, rarity, forced: mode === 'units', gold: mode === 'units' ? 0 : 3 + rarity * 3 + Math.floor(r / 8) };
    }
    // Global event with one or two offers; every offer needs a pick (a unit, or an equipped item for trades).
    genEvent(p) {
      const rng = this.rng, r = this.round, units = this.allUnits(p);
      if (!units.length) return null;
      const kinds = ['altar', 'treasure'].concat(units.some((u) => u.items.length) ? ['merchant'] : []);
      const kind = rng.pick(kinds), rar = this.rollRarity(r);
      let choices;
      if (kind === 'altar') choices = [{ id: 'sacrifice', need: 'unit', unit: this.rollUnit(rng.pick(AB.BASES), Math.min(C.MAX_LEVEL, 2 + Math.floor(r / 24))), item: this.randomItem(rar + 1) }];
      else if (kind === 'merchant') choices = [{ id: 'trade', need: 'item', item: this.randomItem(rar + 1) }];
      else choices = [{ id: 'take', need: 'unit', item: this.randomItem(rar) }, { id: 'mystery', need: 'unit' }];
      return { kind, choices };
    }

    // ---- helpers for player state ----
    findUnit(p, uid) { const i = p.board.findIndex((u) => u && u.uid === uid); return i >= 0 ? { zone: 'board', i, u: p.board[i] } : null; }
    allUnits(p) { return p.board.filter(Boolean); }
    // Strongest field unit that can still take this item (bots).
    fitLoc(p, it) {
      const us = boardUnits(p).filter(({ u }) => AB.canEquip(u, it)).map((x) => ({ ...x, pw: specPower([unitSpec(x.u, p, x.pos)]) })).sort((a, b) => b.pw - a.pw);
      return us[0] ? { zone: 'board', i: us[0].pos } : null;
    }
    bestUnit(p) { let best = null, bp = -1; for (const { u, pos } of boardUnits(p)) { const pw = specPower([unitSpec(u, p, pos)]); if (pw > bp) { bp = pw; best = u.uid; } } return best; }
    boardCount(p) { return p.board.filter(Boolean).length; }
    get(p, loc) { if (!loc || !p[loc.zone]) return undefined; return p[loc.zone][loc.i]; }
    canMerge(a, b) { return a && b && AB.lineOf(a.type) === AB.lineOf(b.type) && a.lvl < C.MAX_LEVEL && b.lvl < C.MAX_LEVEL; }
    // Place a new unit. to = a board slot (empty, or a unit of the same line to merge into).
    // Without to: a free slot, else merge into a unit of the same line. sell = unit to sell first when the field is full.
    // Returns null or an error ('FULL' when the player has to sell a unit to make room).
    placeNew(p, u, to, sell) {
      if (sell) {
        const su = this.get(p, sell);
        if (!su || sell.zone !== 'board') return 'invalid';
        this.removeUnit(p, sell); p.gold += this.sellValue(su);
        p.board[sell.i] = u; return null;
      }
      if (to && to.zone === 'board') {
        const dst = this.get(p, to);
        if (dst === undefined) return 'invalid';
        if (dst && this.canMerge(dst, u)) { this.merge(dst, u); return null; }
        if (!dst && this.boardCount(p) < p.slots) { p.board[to.i] = u; return null; }
      }
      if (this.boardCount(p) < p.slots) {
        const pref = AB.baseDef(u.type).role === 'melee' ? [1, 0, 2, 4, 3, 5, 7, 6, 8] : [7, 6, 8, 4, 3, 5, 1, 0, 2];
        const i = pref.find((x) => !p.board[x]); if (i != null) { p.board[i] = u; return null; }
      }
      return 'FULL'; // the player chooses: merge into a unit of the same line (to) or sell one (sell)
    }
    // Where would a new unit of this type go without a target? 'slot' | 'merge' | 'FULL'
    // Merging: copies add up, level = 1 + log2(copies). Units of the same base line merge; the higher one keeps its path.
    merge(dst, src) {
      let from = dst.lvl;
      if (src.lvl > dst.lvl) { dst.type = src.type; dst.traits = (src.traits || []).slice(); dst.pend = (src.pend || []).slice(); from = src.lvl; }
      dst.copies = (dst.copies || Math.pow(2, dst.lvl - 1)) + (src.copies || Math.pow(2, src.lvl - 1));
      dst.lvl = Math.min(C.MAX_LEVEL, Math.max(dst.lvl, src.lvl, 1 + Math.floor(Math.log2(dst.copies))));
      dst.pend = dst.pend || []; dst.traits = dst.traits || [];
      for (let L = from + 1; L <= dst.lvl; L++) dst.pend.push(L);
      dst.bonusSlots = (dst.bonusSlots || 0) + (src.bonusSlots || 0);
      dst.perks = (dst.perks || []).concat(src.perks || []);
      dst.items.push(...src.items); this.compactItems(dst);
    }
    compactItems(u) {
      const out = [];
      for (const it of u.items) {
        const ex = out.find((o) => o.id === it.id && (o.r | 0) === (it.r | 0) && o.lvl + it.lvl <= C.ITEM_MAX_LEVEL);
        if (ex) ex.lvl += it.lvl; else out.push({ id: it.id, lvl: it.lvl, r: it.r | 0 });
      }
      u.items = out;
    }
    equip(u, item) { if (!AB.canEquip(u, item)) return 'no free item slot'; u.items.push({ id: item.id, lvl: item.lvl || 1, r: item.r | 0 }); this.compactItems(u); return null; }
    applyUpgrade(u, idx) {
      const L = u.pend && u.pend[0]; if (!L) return 'nothing to upgrade';
      const opts = AB.upgradeOptions(u, L);
      u.pend.shift();
      if (!opts.length) return;
      const o = opts[Math.max(0, Math.min(opts.length - 1, idx | 0))];
      this.applyChoice(u, o);
    }
    autoUpgrades(p, random) { for (const u of this.allUnits(p)) while (u.pend && u.pend.length) this.applyUpgrade(u, random ? this.rng.int(3) : 0); }

    // ---- actions (validated) ----
    act(pid, a) {
      const p = this.byId.get(pid);
      if (!p || this.ended || !a) return 'invalid';
      try { return this['a_' + a.type] ? this['a_' + a.type](p, a) || null : 'unknown action'; }
      catch (e) { return 'error: ' + e.message; }
    }
    a_move(p, a) {
      const src = this.get(p, a.from), dst = this.get(p, a.to);
      if (!src || dst === undefined) return 'nothing to move';
      if (a.from.zone === a.to.zone && a.from.i === a.to.i) return;
      if (this.canMerge(dst, src)) {
        this.merge(dst, src); p[a.from.zone][a.from.i] = null;
        if (p.champion === src.uid) p.champion = dst.uid;
        return;
      }
      if (a.from.zone !== 'board' || a.to.zone !== 'board') return 'invalid';
      p[a.to.zone][a.to.i] = src; p[a.from.zone][a.from.i] = dst || null;
    }
    a_upgrade(p, a) { const f = this.findUnit(p, a.uid); if (!f) return 'invalid'; return this.applyUpgrade(f.u, a.idx); }
    // Shop purchase: a.list 'units' | 'items' | 'perks', a.idx, a.to = target (unit slot, or the unit that gets the item / signs the contract).
    a_buy(p, a) {
      const list = p.shop[a.list === 'units' || a.list === 'perks' ? a.list : 'items'], o = list && list[a.idx];
      if (!o || o.sold) return 'not available';
      if (p.gold < o.cost) return 'not enough gold';
      const err = this.applyOffer(p, o, a.to, a.sell);
      if (err) return err;
      p.gold -= o.cost; o.sold = true;
    }
    applyOffer(p, o, to, sell) {
      if (o.kind === 'unit') return this.placeNew(p, this.unitFromOffer(o), to, sell);
      if (o.kind === 'evolve') {
        const f = this.findUnit(p, o.uid);
        if (!f || f.u.lvl !== o.lvl || (f.u.pend && f.u.pend.length)) return 'that unit changed';
        const err = this.evolveUnit(f.u); if (err) return err;
        f.u.pend.pop(); this.applyChoice(f.u, o.up); return null;
      }
      if (o.kind === 'slot') { if (p.slots >= C.MAX_SLOTS) return 'all unit slots unlocked'; p.slots++; return null; }
      const tu = to && this.get(p, to);
      if (!tu) return 'choose a unit';
      if (o.kind === 'item') return this.equip(tu, o);
      if (o.kind === 'pouch') { tu.bonusSlots = (tu.bonusSlots || 0) + 1; return null; }
      if (o.kind === 'perk') { (tu.perks = tu.perks || []).push(o.id); return null; }
      if (o.kind === 'contract') {
        if (this.allUnits(p).length < 2) return 'keep at least one unit';
        this.removeUnit(p, to); p.gold += this.sellValue(tu); return null;
      }
      return 'invalid';
    }
    sellValue(u) { return AB.sellValue(u); }
    applyChoice(u, o) { if (o.kind === 'class') u.type = o.id; else u.traits.push(o.id); }
    removeUnit(p, loc) { const u = this.get(p, loc); p[loc.zone][loc.i] = null; if (u && p.champion === u.uid) p.champion = null; }
    evolveUnit(u) {
      if (u.lvl >= C.MAX_LEVEL) return 'already max level';
      u.lvl++; u.copies = Math.max(u.copies || 1, Math.pow(2, u.lvl - 1));
      (u.pend = u.pend || []).push(u.lvl);
      return null;
    }
    itemUpCost(it) { return Math.round(C.ITEM_UPGRADE_COST * it.lvl * (1 + 0.3 * (it.r | 0))); }
    a_upgradeItem(p, a) {
      const u = this.get(p, a.from), it = u && u.items[a.item];
      if (!it) return 'invalid';
      if (it.lvl >= C.ITEM_MAX_LEVEL) return 'item at max level';
      const cost = this.itemUpCost(it);
      if (p.gold < cost) return 'not enough gold';
      p.gold -= cost; it.lvl++;
    }
    a_reroll(p) { if (p.gold < C.REROLL_COST) return 'not enough gold'; p.gold -= C.REROLL_COST; p.shop = this.genShop(p); }
    // Reward pick. Items need a.to (the unit that gets it); idx -1 = take the gold.
    a_pickReward(p, a) {
      const R = p.pendingReward; if (!R) return 'no reward';
      let o = R.options[a.idx];
      if (!o && R.forced) o = R.options[0];
      if (o && o.kind === 'item') {
        const tu = a.to && this.get(p, a.to);
        if (!tu) return 'choose a unit';
        const err = this.equip(tu, o); if (err) return err;
        p.pendingReward = null; return;
      }
      p.pendingReward = null;
      if (!o) { p.gold += R.gold; return; }
      const err = this.placeNew(p, this.unitFromOffer(o), a.to, a.sell);
      if (err === 'FULL') { p.pendingReward = R; return 'FULL'; }
      if (err) p.gold += R.gold || 3;
    }
    // Event choice: a.choice (-1 = skip), a.to = picked unit, a.item = index of the picked item on that unit (trades).
    a_event(p, a) {
      const E = p.pendingEvent; if (!E) return 'no event';
      const c = E.choices[a.choice];
      if (!c) { p.pendingEvent = null; return; }
      if (c.id === 'mystery' && a.reveal) { // roll the mystery item first, the player then picks its unit
        const it = this.randomItem(this.rollRarity(this.round) + this.rng.int(4) - 1);
        E.choices = [{ id: 'take', need: 'unit', item: it, revealed: true }]; E.revealed = true; return;
      }
      const tu = a.to && this.get(p, a.to);
      if (!tu) return 'choose a unit';
      if (c.id === 'sacrifice') {
        const nu = this.unitFromOffer(c.unit); this.equip(nu, c.item);
        this.removeUnit(p, a.to); p[a.to.zone][a.to.i] = nu;
        this.say(p, 'The altar calls a Lv' + nu.lvl + ' ' + AB.UNITS[nu.type].name + '.');
      } else if (c.id === 'trade') {
        if (!tu.items[a.item]) return 'choose an item';
        tu.items.splice(a.item, 1); this.equip(tu, c.item);
      } else if (c.id === 'take' || c.id === 'mystery') {
        const it = c.item || this.randomItem(this.rollRarity(this.round) + this.rng.int(4) - 1);
        const err = this.equip(tu, it); if (err) return err;
      }
      p.pendingEvent = null;
    }
    say(p, text) { p.notice = { n: ((p.notice && p.notice.n) || 0) + 1, text }; }
    a_difficulty(p, a) { if (a.d >= 0 && a.d < 4) p.difficulty = a.d; }
    a_champion(p, a) { if (this.findUnit(p, a.uid)) p.champion = a.uid; }
    // Ready = fight now. After the fight the player stays in the shop until the round ends.
    a_ready(p, a) {
      if (p.fought) return;
      if (a.v === false) { p.ready = false; return; }
      p.ready = true; this.fightNow(p);
    }

    allHumansReady() { return this.humans().every((p) => p.ready || p.away); }

    // ---- bots ----
    botPrep(p) {
      const rng = this.rng, sk = p.skill;
      if (p.pendingReward) {
        const R = p.pendingReward; let best = R.forced ? 0 : -1, bs = R.forced ? -1 : 1 + rng() * (1.5 - sk);
        const lines = new Set(this.allUnits(p).map((u) => AB.lineOf(u.type)));
        R.options.forEach((o, i) => { const s = (o.kind === 'unit' ? 2.2 + o.lvl * 0.6 - (R.forced && lines.has(o.type) ? 2 : 0) : 2.2) + (o.r || 0) * 0.3 + rng() * 1.2; if (s > bs) { bs = s; best = i; } });
        const ob = R.options[best], to = ob && ob.kind === 'item' ? this.fitLoc(p, ob) : undefined;
        if (ob && ob.kind === 'item' && !to) best = -1;
        if (ob && ob.kind === 'unit' && this.boardCount(p) >= p.slots) best = -1;
        if (this.a_pickReward(p, { idx: best, to })) this.a_pickReward(p, { idx: -1 });
      }
      if (p.pendingEvent) this.botEvent(p);
      this.autoUpgrades(p, true);
      const linesOwned = () => new Set(this.allUnits(p).map((u) => AB.lineOf(u.type)));
      const buy = (list, idx, to) => !this.a_buy(p, { list, idx, to });
      const bestLoc = () => { const b = this.findUnit(p, this.bestUnit(p) || p.board.find(Boolean).uid); return { zone: b.zone, i: b.i }; };
      let rerolls = 0;
      for (let guard = 0; guard < 30 && this.round > 0; guard++) {
        const sh = p.shop, full = this.boardCount(p) >= p.slots;
        const si = sh.perks.findIndex((o) => !o.sold && o.kind === 'slot' && o.cost + 1 <= p.gold);
        if (si >= 0 && full && this.round > 4 && buy('perks', si)) continue;
        const ei = sh.units.findIndex((o) => !o.sold && o.kind === 'evolve' && o.cost <= p.gold - 1);
        if (ei >= 0 && rng() < sk && buy('units', ei)) { this.autoUpgrades(p, true); continue; }
        const owned = linesOwned();
        let ui = sh.units.findIndex((o) => !o.sold && o.kind === 'unit' && o.cost <= p.gold && owned.has(AB.lineOf(o.type)) && sk > 0.6);
        if (ui < 0 && !full) ui = sh.units.findIndex((o) => !o.sold && o.kind === 'unit' && o.cost <= p.gold);
        if (ui >= 0) {
          const o = sh.units[ui]; let to;
          const i = p.board.findIndex((u) => u && AB.lineOf(u.type) === AB.lineOf(o.type) && u.lvl < C.MAX_LEVEL); if (i >= 0) to = { zone: 'board', i };
          if (!to && full) continue;
          if (buy('units', ui, to)) { this.autoUpgrades(p, true); continue; }
        }
        const ii = sh.items.findIndex((o) => !o.sold && o.kind === 'item' && o.cost <= p.gold - 1);
        const fit = ii >= 0 && this.fitLoc(p, sh.items[ii]);
        if (fit && buy('items', ii, fit)) continue;
        const pi = sh.perks.findIndex((o) => !o.sold && (o.kind === 'pouch' || o.kind === 'perk') && o.cost <= p.gold - 2);
        if (pi >= 0 && rng() < sk * 0.7 && this.boardCount(p) && buy('perks', pi, bestLoc())) continue;
        if (p.gold >= 8 && rerolls < 2) { rerolls++; this.a_reroll(p); continue; }
        break;
      }
      if (sk > 0.55) {
        const us = p.board.filter(Boolean);
        us.sort((a, b) => { const sa = unitSpec(a, p), sb = unitSpec(b, p); const fa = (sa.role === 'melee' ? 1e6 : 0) + sa.hp * (1 + sa.arm / 50), fb = (sb.role === 'melee' ? 1e6 : 0) + sb.hp * (1 + sb.arm / 50); return fb - fa; });
        const melee = us.filter((u) => AB.baseDef(u.type).role === 'melee').length;
        const order = []; const front = [1, 0, 2, 4, 3, 5], back = [7, 6, 8, 4, 3, 5];
        us.forEach((u, i) => order.push(i < Math.max(1, Math.min(3, melee)) ? front.shift() : back.length ? back.shift() : front.shift()));
        p.board = Array(9).fill(null); const used = new Set(); order.forEach((o, i) => { let x = o; if (used.has(x)) x = [0, 1, 2, 3, 4, 5, 6, 7, 8].find((y) => !used.has(y)); used.add(x); order[i] = x; }); us.forEach((u, i) => (p.board[order[i]] = u));
      }
      p.champion = this.bestUnit(p);
      if (p.match && isNeutralType(p.match.type)) {
        const my = playerPower(p), r = this.round;
        const edge = r <= C.BOSS_ROUND ? 1.2 : my / Math.max(1, curvePower(r) * 0.8);
        let d = 1;
        if (edge < 0.8) d = 0; else if (sk > 1.0 && edge > 1.6 && rng() < 0.35) d = 3; else if (sk > 0.75 && rng() < sk - 0.45) d = 2; else if (rng() < 0.15) d = 0;
        p.difficulty = d;
      }
      p.ready = true;
    }

    botEvent(p) {
      const E = p.pendingEvent, units = boardUnits(p).map((x) => ({ ...x, pw: specPower([unitSpec(x.u, p)]) })).sort((a, b) => a.pw - b.pw);
      const best = units[units.length - 1], weak = units[0];
      if (!best) { p.pendingEvent = null; return; }
      const c0 = E.choices[0];
      if (E.kind === 'treasure') { const to = this.fitLoc(p, c0.item); if (to && !this.a_event(p, { choice: 0, to })) return; p.pendingEvent = null; return; }
      if (E.kind === 'altar' && weak.u.lvl < c0.unit.lvl && units.length > 1) return this.a_event(p, { choice: 0, to: { zone: 'board', i: weak.pos } });
      if (E.kind === 'merchant') {
        for (const x of units) { const j = x.u.items.findIndex((it) => (it.r | 0) < c0.item.r); if (j >= 0) return this.a_event(p, { choice: 0, to: { zone: 'board', i: x.pos }, item: j }); }
      }
      p.pendingEvent = null;
    }

    // ---- resolve ----
    sideFor(p, opts) {
      opts = opts || {};
      const off = opts.offset || 0, owner = opts.owner || 0;
      let us = boardUnits(p);
      if (opts.single) { const id = p.champion || this.bestUnit(p), c = us.find((x) => x.u.uid === id) || us[0]; us = c ? [{ u: c.u, pos: 1 }] : []; }
      return us.map(({ u, pos }) => ({ spec: unitSpec(u, p, pos), pos: pos + off, owner }));
    }
    monsterTypes(p, d) {
      const r = this.round, rng = rngFrom(this.seed ^ (r * 7919) ^ (this.players.indexOf(p) * 104729) ^ (d * 31337));
      const boss = this.typeOf(r) === 'boss';
      const pool = Object.keys(AB.MONSTERS).filter((k) => AB.MONSTERS[k].minRound <= r);
      const count = Math.min(6, (r <= 3 ? Math.max(1, Math.min(3, r)) : 2 + Math.floor(r / 10)) + (d >= 2 ? 1 : 0) + (boss ? 0 : 0));
      const types = [];
      if (boss) types.push('ogre');
      while (types.length < count) types.push(types.length === 0 && r >= 12 ? pool[pool.length - 1 - rng.int(Math.min(3, pool.length))] : pool[rng.int(pool.length)]);
      return types;
    }
    monsterSide(p, d) {
      const r = this.round, boss = this.typeOf(r) === 'boss';
      const specs = this.monsterTypes(p, d).map((type) => {
        const m = AB.MONSTERS[type];
        return Object.assign({}, m, { type, lvl: 1, critDmg: C.CRIT_BONUS, lifesteal: 0, burnOnHit: 0, poisonOnHit: m.poisonOnHit || 0, thorns: 0, armorPen: 0, startShield: 0, goldPerBattle: 0, abilities: m.abilities || [], abilityMult: 1 + r / 40 });
      });
      const target = neutralTarget(r, playerPower(p), d, boss);
      const s = target / Math.max(1, specPower(specs));
      specs.forEach((x) => { x.hp = Math.max(1, Math.round(x.hp * s)); x.atk = Math.max(0.5, Math.round(x.atk * s * 10) / 10); x.lvl = Math.max(1, Math.min(6, Math.round(Math.log2(s + 1)))); });
      const melee = specs.filter((x) => x.role === 'melee'), ranged = specs.filter((x) => x.role !== 'melee');
      const order = melee.concat(ranged); const posList = melee.length >= ranged.length ? [1, 0, 2, 4, 3, 5, 7, 6, 8] : [1, 0, 2, 7, 6, 8, 4, 3, 5];
      return order.map((spec, i) => ({ spec, pos: posList[i], owner: 0 }));
    }
    regenOf(p) { return squadAura(p).all.regen || 0; }
    rewardMode(r) { return r < 3 ? 'units' : r === 3 ? 'gear' : 'mixed'; }

    // Results of p's match for everyone in it: Map id -> result. Each player fights with the squads as they are now.
    matchResults(p, seed) {
      const P = C.PTS, out = new Map(), m = p.match;
      const anyHuman = (ids) => ids.some((id) => this.byId.get(id).human);
      if (isNeutralType(m.type)) {
        const d = p.difficulty, boss = m.type === 'boss';
        const res = simulate(side(this.sideFor(p), { regen: this.regenOf(p) }), side(this.monsterSide(p, d)), seed, p.human);
        const won = res.winner === 0, DF = C.DIFFICULTIES[d];
        out.set(p.id, { won, pts: won ? Math.round(P.neutral[d] * (boss ? 1.5 : 1)) : 0, rb: won ? DF.rarity + (boss ? 2 : 0) : -1, neutralGold: (won ? DF.win : DF.lose) * (boss ? 2 : 1), noReward: !won, res, sideIdx: 0, title: DF.name + (boss ? ' boss fight' : ' neutrals'), names: [[p.name], [boss ? 'Ogre Warlord' : 'Neutral monsters']] });
      } else if (m.type === 'team' && m.allies.length) {
        const ally = this.byId.get(m.allies[0]); const [o1, o2] = m.opp.map((id) => this.byId.get(id));
        const A = side(this.sideFor(p, { owner: 0 }).concat(this.sideFor(ally, { offset: 9, owner: 1 })), { regen: this.regenOf(p) });
        const B = side(this.sideFor(o1, { owner: 0 }).concat(this.sideFor(o2, { offset: 9, owner: 1 })), { regen: this.regenOf(o1) });
        const res = simulate(A, B, seed, anyHuman([p.id, ally.id, o1.id, o2.id]));
        const names = [[p.name, ally.name], [o1.name, o2.name]];
        for (const [x, si] of [[p, 0], [ally, 0], [o1, 1], [o2, 1]]) {
          const won = res.winner === si;
          out.set(x.id, { won, pts: won ? P.team : P.teamLoss, rb: won ? 1 : -1, res, sideIdx: si, title: 'Team duel', names: si === 0 ? names : [names[1], names[0]] });
        }
      } else {
        const o = this.byId.get(m.opp[0]), single = m.type === 'single';
        const res = simulate(side(this.sideFor(p, { single }), { regen: this.regenOf(p) }), side(this.sideFor(o, { single }), { regen: this.regenOf(o) }), seed, p.human || (!m.ghost && o.human));
        const won = res.winner === 0, win = single ? P.single : P.pvp, loss = single ? P.singleLoss : P.pvpLoss;
        out.set(p.id, { won, pts: won ? win : loss, rb: won ? 1 : -1, res, sideIdx: 0, title: (single ? 'Single duel' : 'PvP duel') + (m.ghost ? ' (vs ghost)' : ''), names: [[p.name], [o.name + (m.ghost ? ' (ghost)' : '')]] });
        if (!m.ghost) out.set(o.id, { won: res.winner === 1, pts: res.winner === 1 ? win : loss, rb: res.winner === 1 ? 1 : -1, res, sideIdx: 1, title: single ? 'Single duel' : 'PvP duel', names: [[o.name], [p.name]] });
      }
      return out;
    }
    // Score, gold, reward and replay of one fought match. Rewards and events made now carry the round.
    applyResult(p, x) {
      const r = this.round, mode = this.rewardMode(r);
      p.fought = true;
      p.phasePts += x.pts; p.score += x.pts;
      x.won ? p.wins++ : p.losses++;
      const unitGold = this.allUnits(p).reduce((a, u) => a + unitSpec(u, p).goldPerBattle, 0);
      const interest = Math.min(C.INTEREST_MAX, Math.floor(p.gold / C.INTEREST_PER));
      const gain = Math.round(C.ROUND_GOLD + interest + unitGold + (x.won ? C.WIN_GOLD : 0) + (x.neutralGold || 0));
      p.gold += gain;
      const rarity = Math.max(0, Math.min(7, this.baseRarity(r) + x.rb));
      p.pendingReward = mode === 'units' ? this.genReward(p, 0, mode) : x.noReward && mode !== 'gear' ? null : this.genReward(p, rarity, mode);
      if (p.pendingReward) p.pendingReward.round = r;
      if (r >= C.EVENT_FIRST && (r - C.EVENT_FIRST) % C.EVENT_EVERY === 0) { p.pendingEvent = this.genEvent(p); if (p.pendingEvent) p.pendingEvent.round = r; }
      p.history.push({ r, type: p.match.type, won: x.won, pts: x.pts });
      if (p.history.length > 12) p.history.shift();
      p.last = { round: r, type: p.match.type, title: x.title, won: x.won, pts: x.pts, gold: gain, rarity: p.pendingReward ? p.pendingReward.rarity : null, difficulty: isNeutralType(p.match.type) ? p.difficulty : null, names: x.names };
      if (p.human) p.last.replay = { init: x.res.init, log: x.res.log, winner: x.res.winner, me: x.sideIdx, dur: x.res.dur };
    }
    seedFor(k) { return (this.seed ^ (this.round * 2654435761)) + k; }
    // A human fights as soon as they are ready, then waits in the shop until everyone has fought.
    fightNow(p) {
      if (p.fought) return;
      if (p.pendingReward) this.a_pickReward(p, { idx: -1 });
      p.pendingEvent = null;
      this.autoUpgrades(p, false);
      this.applyResult(p, this.matchResults(p, this.seedFor(1000 + this.players.indexOf(p))).get(p.id));
    }
    // End of round: everyone who has not fought yet fights, then the round advances.
    resolve() {
      const r = this.round;
      for (const p of this.players) {
        if (!p.fought) {
          if (p.pendingReward && !(p.pendingReward.round >= r)) this.a_pickReward(p, { idx: -1 });
          if (!(p.pendingEvent && p.pendingEvent.round >= r)) p.pendingEvent = null;
          this.autoUpgrades(p, p.bot);
        }
      }
      let k = 0;
      for (const p of this.players) {
        if (p.fought) continue;
        for (const [id, x] of this.matchResults(p, this.seedFor(k++))) { const q = this.byId.get(id); if (!q.fought) this.applyResult(q, x); }
      }
      if (r === this.Q) this.formLeagues();
      if (r === this.Q + this.L) this.formChampionship();
      if (r >= this.total) { this.ended = true; this.final = this.standings(); return; }
      this.nextRound();
    }
    formLeagues() {
      const sorted = this.players.slice().sort((a, b) => b.score - a.score);
      const per = Math.ceil(sorted.length / C.LEAGUE_COUNT);
      this.leagues = true;
      sorted.forEach((p, i) => { p.league = Math.min(C.LEAGUE_COUNT - 1, Math.floor(i / per)); p.qualRank = i + 1; p.phasePts = 0; });
      this.event = 'Leagues formed! Top ' + per + ' → ' + C.LEAGUE_NAMES[0] + '.';
    }
    champSlots() {
      const total = Math.max(4, Math.round(this.size * C.CHAMP_FRACTION));
      const slots = C.CHAMP_SHARE.map((s) => Math.round(total * s));
      slots[0] += total - slots.reduce((a, b) => a + b, 0);
      return slots;
    }
    formChampionship() {
      const slots = this.champSlots();
      this.champs = true;
      for (let l = 0; l < C.LEAGUE_COUNT; l++) {
        const g = this.players.filter((p) => p.league === l).sort((a, b) => b.phasePts - a.phasePts || b.score - a.score);
        g.forEach((p, i) => { p.champ = i < slots[l]; p.leagueRank = i + 1; });
      }
      for (const p of this.players) p.phasePts = 0;
      this.event = 'Championship begins: ' + slots.join('/') + ' players qualified from each league.';
    }
    standings() {
      const ps = this.players.slice();
      if (!this.leagues) ps.sort((a, b) => b.score - a.score);
      else if (!this.champs) ps.sort((a, b) => a.league - b.league || b.phasePts - a.phasePts || b.score - a.score);
      else ps.sort((a, b) => (b.champ - a.champ) || (a.champ ? 0 : a.league - b.league) || b.phasePts - a.phasePts || b.score - a.score);
      return ps.map((p, i) => ({ id: p.id, name: p.name, human: p.human, place: i + 1, score: p.score, pts: p.phasePts, league: p.league, champ: p.champ, w: p.wins, l: p.losses }));
    }

    // ---- view sent to a client ----
    view(pid) {
      const p = this.byId.get(pid);
      const st = this.standings();
      const myIdx = st.findIndex((x) => x.id === pid);
      const near = st.slice(Math.max(0, myIdx - 3), myIdx + 4);
      const m = p.match || {};
      const placeOf = new Map(st.map((x) => [x.id, x.place]));
      const brief = (q) => q && { name: q.name, human: q.human, score: q.score, place: placeOf.get(q.id), power: Math.round(playerPower(q)), champion: q.champion, units: boardUnits(q).map(({ u, pos }) => ({ lvl: u.lvl, pos, type: u.type, uid: u.uid })) };
      const v = {
        round: this.round, total: this.total, Q: this.Q, L: this.L, F: this.F, phase: this.phase, size: this.size, ended: this.ended,
        event: this.event || null,
        me: { id: p.id, name: p.name, power: Math.round(playerPower(p)), gold: p.gold, score: p.score, pts: p.phasePts, slots: p.slots, board: p.board,
          shop: p.shop, pendingReward: p.pendingReward, pendingEvent: p.pendingEvent, notice: p.notice, difficulty: p.difficulty, champion: p.champion, ready: p.ready, fought: !!p.fought, league: p.league, champ: p.champ, wins: p.wins, losses: p.losses, history: p.history, place: myIdx + 1 },
        match: { type: m.type, ghost: !!m.ghost, opp: (m.opp || []).map((id) => brief(this.byId.get(id))), allies: (m.allies || []).map((id) => brief(this.byId.get(id))) },
        preview: isNeutralType(m.type) ? [0, 1, 2, 3].map((d) => this.monsterTypes(p, d)) : null,
        nextTypes: [1, 2, 3].map((d) => this.round + d <= this.total ? this.typeOf(this.round + d) : null),
        last: p.last,
        top: st.slice(0, 24), near, champSlots: this.champSlots(),
        rivals: st.filter((x) => x.human && x.id !== pid).slice(0, 9).map((x) => Object.assign({ fought: !!this.byId.get(x.id).fought }, x)), // other humans, pinned on the leaderboard
        humansReady: this.humans().filter((h) => h.ready).length, humans: this.humans().length,
      };
      if (this.ended) v.final = this.final;
      return v;
    }
  }
  AB.Tournament = Tournament;

  if (typeof module !== 'undefined' && module.exports) module.exports = AB;
})(typeof window !== 'undefined' ? window : globalThis);
