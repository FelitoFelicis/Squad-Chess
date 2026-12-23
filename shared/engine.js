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
  // 2x2 squad: local index l = pos % 4, column = floor(l / 2) (0 front, 1 back), lane = l % 2.
  // Summons that find no free pad stand off-grid (pos >= 1000) in front.
  const BOARD = 4;
  const colOf = (pos) => (pos >= 1000 ? 0 : Math.floor((pos % BOARD) / 2));
  const isFront = (pos) => colOf(pos) === 0;
  AB.isFront = isFront; AB.colOf = colOf;
  AB.BOARD = BOARD;

  function baseDef(type) { return AB.UNITS[type] || AB.MONSTERS[type] || AB.TOKENS[type]; }
  AB.baseDef = baseDef;

  function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  AB.hashStr = hashStr;
  AB.lineOf = (type) => (AB.UNITS[type] && AB.UNITS[type].line) || null;
  // Unit tree: the units this one can evolve into (next level).
  // Lv6 forms level up in place up to MAX_LEVEL (to === their own type).
  AB.upgradeOptions = (u) => {
    const d = AB.UNITS[u.type]; if (!d) return [];
    if (d.next.length) return d.next.slice();
    return u.lvl < C.MAX_LEVEL ? [u.type] : [];
  };
  // Damage taken after armor: each point of armor cuts 1% (linear), at most 75%.
  AB.armorCut = (arm) => Math.max(0, Math.min(0.75, arm * 0.01));
  // Item set bonus of one unit: { setId: { n, fx } } for sets with 2+ different pieces.
  function unitSets(unit) {
    const have = {};
    for (const it of unit.items || []) { const d = AB.ITEMS[it.id]; if (d && d.set) (have[d.set] = have[d.set] || new Set()).add(it.id); }
    const out = {};
    for (const k in have) { const n = Math.min(AB.SETS[k].size, have[k].size); if (n >= 2) out[k] = { n, fx: AB.SETS[k][n] }; }
    return out;
  }
  AB.unitSets = unitSets;
  // Squad synergies: units of each base line on the field. { line: { n, tier (0|2|4), fx } }
  function squadSynergy(p) {
    const cnt = {};
    if (p && p.board) for (const u of p.board) { const l = u && AB.lineOf(u.type); if (l) cnt[l] = (cnt[l] || 0) + 1; }
    const out = {};
    for (const l in cnt) { const n = cnt[l], tier = n >= 4 ? 4 : n >= 2 ? 2 : 0; out[l] = { n, tier, fx: tier ? AB.SYNERGIES[l][tier] : null }; }
    return out;
  }
  AB.squadSynergy = squadSynergy;
  // Items a unit can carry: level slots + Satchels. Each item at most once per unit.
  AB.itemCap = (u) => C.ITEM_SLOTS_BASE + C.ITEM_SLOTS_PER_LVL * (u.lvl - 1) + (u.bonusSlots || 0); // Lv1 3, Lv2 5, ... Lv10 21
  AB.hasItem = (u, id) => u.items.some((o) => o.id === id);
  AB.isFull = (u) => u.items.length >= AB.itemCap(u);
  // A unit can take an item it doesn't carry yet. With all slots used, the new item replaces one of its items.
  AB.canEquip = (u, it) => !AB.hasItem(u, it.id);
  // Banner auras of every item carried by a unit on the field: { all, front, back } effect sums.
  function squadAura(p) {
    const A = { all: {}, front: {}, back: {} };
    if (!p || !p.board) return A;
    for (const u of p.board) if (u) for (const it of u.items || []) {
      const d = AB.ITEMS[it.id]; if (!d || !d.aura) continue;
      const T = A[d.row || 'all'];
      for (const k in d.aura) T[k] = (T[k] || 0) + d.aura[k];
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
      startShield: 0, goldPerBattle: 0,
      dodge: 0, potion: 0, revive: 0, execute: 0, quick: 0, haste: 0,
      abilities: (b.abilities || []).slice(), abilityMult: 1 + 0.25 * L,
    };
    let hpM = 1, atkM = 1, agiM = 1;
    const add = (fx, m) => {
      for (const k in fx) {
        const v = fx[k] * (m || 1);
        if (k === 'hpPct') hpM += v; else if (k === 'atkPct') atkM += v; else if (k === 'agiPct') agiM += v;
        else if (k === 'abilityPct') s.abilityMult += v;
        else if (k !== 'regen') s[k] = (s[k] || 0) + v;
      }
    };
    if (b.fx) add(b.fx);
    for (const it of unit.items || []) { const d = AB.ITEMS[it.id]; if (!d) continue; if (d.per) add(d.per); if (d.abil) s.abilities.push(...d.abil); }
    for (const id of unit.perks || []) { const d = AB.PERKS[id]; if (d) add(d.per, 1); }
    const sets = unitSets(unit); for (const k in sets) add(sets[k].fx);
    if (pos != null && pos < 1000 && AB.lineOf(unit.type)) { const syn = squadSynergy(player)[AB.lineOf(unit.type)]; if (syn && syn.fx) add(syn.fx); }
    const A = squadAura(player);
    add(A.all);
    if (pos != null && pos < 1000) add(isFront(pos) ? A.front : A.back);
    s.hp *= hpM; s.atk *= atkM; s.agi *= agiM;
    for (const k in AB.FX_CAP) s[k] = Math.min(s[k] || 0, AB.FX_CAP[k]);
    const speed = 1 - s.haste; // ability haste
    if (speed < 1) s.abilities = s.abilities.map((a) => Object.assign({}, a, a.n ? { n: Math.max(1, Math.round(a.n * speed)) } : {}, a.every ? { every: a.every * speed } : {}));
    s.hp = Math.round(s.hp); s.atk = Math.round(s.atk * 10) / 10; s.arm = Math.round(s.arm); s.agi = Math.round(s.agi);
    return s;
  }
  AB.unitSpec = unitSpec;

  function specPower(list) {
    let dps = 0, ehp = 0;
    for (const s of list) {
      const abil = Math.min(1.6, 0.3 * s.abilities.length) * s.abilityMult; // abilities, summons and buffs add a lot
      dps += s.atk * s.agi / 100 * (1 + s.crit * s.critDmg) * (1 + abil + s.burnOnHit + s.poisonOnHit + s.lifesteal);
      ehp += (s.hp * (1 + s.startShield)) / (1 - AB.armorCut(s.arm)) * (1 + s.thorns);
    }
    return Math.sqrt(dps * ehp);
  }
  AB.specPower = specPower;

  function boardUnits(p) { return p.board.map((u, i) => u && { u, pos: i }).filter(Boolean); }
  function playerPower(p) { return specPower(boardUnits(p).map(({ u, pos }) => unitSpec(u, p, pos))); }
  AB.playerPower = playerPower;

  // Expected power of an average player at round r (keeps neutrals from being farmed by weak teams)
  const OPEN = () => C.BOSS_ROUND; // opening rounds scale purely to the player's own power
  function curvePower(r) { return 380 * Math.pow(1 + Math.max(0, r - OPEN()) / 8, 1.15); }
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
      const base = c.pos - (c.pos % BOARD), l = c.pos % BOARD, col = Math.floor(l / 2), lane = l % 2;
      const ps = [base + col * 2 + (1 - lane), base + (1 - col) * 2 + lane];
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
    // Abilities with an event trigger (kill, crit, dodge, lowHp, allyDeath).
    const on = (c, trig, ctx) => { for (const a of c.abilities) if (a.trigger === trig && c.alive) fire(a, c, ctx || {}); };
    // After damage that didn't kill: potion, then the once-below-50% trigger.
    function hurt(c) {
      drink(c);
      if (!c.lowDone && c.alive && c.hp < c.maxHp * 0.5) { c.lowDone = true; on(c, 'lowHp'); }
    }
    function kill(c, by) {
      if (!c.alive || c.hp > 0) return;
      if (c.revive && !c.revived) { // Phoenix Feather: come back once
        c.revived = true; c.hp = 0; c.dots = []; ev({ e: 'item', g: c.id, k: 'revive' }); heal(c, c, c.maxHp * c.revive); return;
      }
      c.alive = false; c.hp = 0;
      ev({ e: 'death', g: c.id });
      c.abilities.forEach((a) => { if (a.trigger === 'death') fire(a, c, {}); });
      for (const al of alliesOf(c)) on(al, 'allyDeath');
      if (by && by.alive && by.side !== c.side) on(by, 'kill');
    }
    function deal(src, tg, raw, o) {
      if (!tg || !tg.alive) return 0;
      o = o || {};
      if (o.kind === 'atk' && tg.dodge && rng() < tg.dodge) { ev({ e: 'miss', s: src.id, g: tg.id }); on(tg, 'dodge', { attacker: src }); return 0; }
      let dmg = raw;
      let crit = false;
      if (src.execute && tg.hp < tg.maxHp * 0.3) dmg *= 1 + src.execute;
      if (o.canCrit && rng() < stat(src, 'crit')) { crit = true; dmg *= 1 + src.critDmg; }
      if (!o.trueDmg) dmg *= 1 - AB.armorCut(Math.max(0, stat(tg, 'arm') - (src.armorPen || 0)));
      dmg *= sdMult();
      dmg = Math.max(1, dmg);
      absorb(tg, dmg);
      ev({ e: 'dmg', k: o.kind || 'atk', s: src.id, g: tg.id, d: Math.round(dmg), c: crit ? 1 : 0, hp: Math.max(0, Math.round(tg.hp)), sh: Math.round(tg.shield) });
      if (src.lifesteal && src.alive && o.kind !== 'reflect') heal(src, src, dmg * src.lifesteal, true);
      if (tg.thorns && o.kind !== 'reflect' && src.alive) deal(tg, src, dmg * tg.thorns, { kind: 'reflect', trueDmg: true });
      if (tg.hp <= 0) kill(tg, src);
      else hurt(tg);
      if (crit && o.kind === 'atk' && src.alive) on(src, 'crit', { target: tg });
      if (!tg.alive) return dmg;
      if (!o.noTrigger && o.kind !== 'reflect') {
        tg.hits++;
        tg.abilities.forEach((a) => { if (a.trigger === 'hitN' && tg.hits % a.n === 0) fire(a, tg, { attacker: src }); });
      }
      return dmg;
    }
    function heal(src, tg, amt, quiet) {
      if (!tg.alive) return;
      for (const b of tg.buffs) if (b.stat === 'heal' && b.until > t) amt *= Math.max(0, 1 + b.pct); // Hex curse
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
        const grp = c.pos < 1000 ? c.pos - (c.pos % BOARD) : 0;
        let pos = [0, 1, 2, 3].map((x) => x + grp).find((p) => !used.has(p));
        if (pos == null) pos = 1000 + all.length;
        const spec = Object.assign({}, tk, { type: e.token, lvl: c.lvl, hp: tk.hp * f, atk: tk.atk * f, arm: tk.arm + c.lvl, agi: tk.agi, crit: tk.crit, critDmg: C.CRIT_BONUS, lifesteal: 0, burnOnHit: 0, poisonOnHit: tk.poisonOnHit || 0, thorns: 0, armorPen: 0, startShield: 0, abilities: [], abilityMult: 1 });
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
            if (c.hp <= 0) kill(c, d.src); else hurt(c);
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
    // opts: size, seed, humans, rounds (game length 30/60/90; qualifying/league/final rounds follow from it),
    // timer (seconds per round, 0 = off; see RoundClock).
    constructor(opts) {
      this.size = opts.size;
      this.timer = C.TIMERS.includes(+opts.timer) ? +opts.timer : 0;
      this.deadline = 0; // set by RoundClock while a round timer runs
      this.seed = opts.seed || Math.floor(Math.random() * 1e9);
      this.rng = rngFrom(this.seed);
      const sp = AB.lengthSplit(opts.rounds);
      this.Q = sp.Q; this.L = sp.L; this.F = sp.F;
      this.total = sp.total;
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
    // Every squad starts with BOARD peasants and an item pick.
    addPlayer(id, name, human) {
      const p = {
        id, name, human, bot: !human, skill: 0.45 + this.rng() * 0.9,
        gold: C.START_GOLD, score: 0, phasePts: 0,
        board: Array.from({ length: BOARD }, () => this.newUnit(C.START_UNIT)),
        shop: null, pendingReward: null, pendingEvent: null, notice: null, difficulty: 1, champion: null, ready: false,
        league: null, champ: false, wins: 0, losses: 0, history: [], last: null, match: null, spare: C.SPARE_START,
      };
      p.pendingReward = this.genReward(p, 0);
      this.players.push(p);
      return p;
    }
    newUnit(type) { return { uid: 'u' + this.uidc++, type, lvl: AB.UNITS[type].lvl, items: [], perks: [] }; }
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
    // Item tier of round r: rises from Common to Legendary over the game.
    baseRarity(r) { return Math.max(0, Math.min(4, Math.floor(5 * (r - 1) / this.total))); }
    // Rarity of one shop offer: around the tier, sometimes one lower or higher.
    rollRarity(r) { let x = this.baseRarity(r); const q = this.rng(); if (q < 0.22) x++; else if (q < 0.5) x--; return Math.max(0, Math.min(4, x)); }
    itemsOf(r) { return Object.keys(AB.ITEMS).filter((id) => AB.ITEMS[id].r === r); }
    // One item id from a pool; banners are BANNER_WEIGHT times as likely as other items.
    pickItem(pool) {
      const w = pool.map((id) => (AB.ITEMS[id].banner ? C.BANNER_WEIGHT : 1));
      let x = this.rng() * w.reduce((a, b) => a + b, 0), j = 0;
      while (j < pool.length - 1 && (x -= w[j]) > 0) j++;
      return pool[j];
    }
    randomItem(r) { r = Math.max(0, Math.min(4, r)); return { id: this.pickItem(this.itemsOf(r)) }; }
    evolveCost(u) { return C.EVOLVE_COST[u.lvl] || 99; } // u: a unit or { lvl }
    /* Shop: SHOP_UNITS evolve offers, SHOP_ITEM_BANDS item offers and SHOP_PERKS perks.
       An evolve offer is a unit type of yours at one level + what it becomes (Lv6+: the next level of the same
       type); any of your units of that type and level can take it. Items come in price bands around the round's
       tier: cheap (one rarity lower), mid (the tier), expensive (one higher). Never an item twice, banners rarer. */
    genShop(p) {
      const r = this.round, rng = this.rng, units = [], items = [], perks = [];
      const kinds = new Map();
      for (const u of this.allUnits(p)) for (const to of AB.upgradeOptions(u)) kinds.set(u.type + '|' + u.lvl + '|' + to, { type: u.type, lvl: u.lvl, to });
      for (const k of rng.shuffle([...kinds.values()]).slice(0, C.SHOP_UNITS)) units.push({ kind: 'evolve', type: k.type, lvl: k.lvl, to: k.to, cost: this.evolveCost(k) });
      const perkIds = rng.shuffle(Object.keys(AB.PERKS));
      for (let i = 0; i < C.SHOP_PERKS; i++) {
        if (rng() < C.SHOP_POUCH_CHANCE && !perks.some((o) => o.kind === 'pouch')) perks.push({ kind: 'pouch', cost: C.POUCH_COST });
        else { const id = perkIds.pop(); perks.push({ kind: 'perk', id, cost: AB.PERKS[id].cost }); }
      }
      const mid = Math.max(1, Math.min(3, this.baseRarity(r))), taken = new Set();
      C.SHOP_ITEM_BANDS.forEach((n, band) => {
        for (let i = 0; i < n; i++) {
          const pool = this.itemsOf(mid - 1 + band).filter((id) => !taken.has(id));
          if (!pool.length) continue;
          const id = this.pickItem(pool);
          taken.add(id);
          items.push({ kind: 'item', id, r: AB.ITEMS[id].r, cost: AB.ITEMS[id].cost, band });
        }
      });
      items.sort((a, b) => a.cost - b.cost);
      perks.sort((a, b) => a.cost - b.cost);
      return { units, items, perks };
    }
    // Units of yours that can take an evolve offer.
    evolvers(p, o) { return this.allUnits(p).filter((u) => u.type === o.type && u.lvl === o.lvl); }
    // Loot after a fight: 3 different items of one rarity and the same price (so equal value), or gold instead.
    // Uses the biggest price group of that rarity, which leaves out banners (they cost more).
    genReward(p, rarity) {
      const groups = new Map();
      for (const id of this.itemsOf(rarity)) { const c = AB.ITEMS[id].cost; groups.set(c, (groups.get(c) || []).concat(id)); }
      const same = [...groups.values()].sort((a, b) => b.length - a.length)[0];
      const r = this.round, ids = this.rng.shuffle(same).slice(0, 3);
      return { options: ids.map((id) => ({ kind: 'item', id, r: rarity })), rarity, gold: 3 + rarity * 4 + Math.floor(r / 8) };
    }
    // Global event with one or two offers; every offer needs a pick (a unit, or an equipped item for trades).
    genEvent(p) {
      const rng = this.rng, r = this.round, units = this.allUnits(p);
      const kinds = ['treasure'].concat(units.some((u) => u.items.some((it) => AB.ITEMS[it.id].r < 4)) ? ['merchant'] : [], units.some((u) => u.lvl < C.MAX_LEVEL) ? ['altar'] : []);
      const kind = rng.pick(kinds), rar = this.rollRarity(r);
      let choices;
      if (kind === 'altar') choices = [{ id: 'sacrifice', need: 'unit', item: this.randomItem(rar) }];
      else if (kind === 'merchant') choices = [{ id: 'trade', need: 'item' }];
      else choices = [{ id: 'take', need: 'unit', item: this.randomItem(rar) }, { id: 'mystery', need: 'unit' }];
      return { kind, choices };
    }

    // ---- helpers for player state ----
    findUnit(p, uid) { const i = p.board.findIndex((u) => u && u.uid === uid); return i >= 0 ? { zone: 'board', i, u: p.board[i] } : null; }
    allUnits(p) { return p.board.filter(Boolean); }
    // Strongest field unit that can still take this item (bots).
    // Bots: a free slot on the strongest unit, else replace the lowest-rarity item that is worse than it.
    fitLoc(p, it) {
      const us = boardUnits(p).filter(({ u }) => AB.canEquip(u, it)).map((x) => ({ ...x, pw: specPower([unitSpec(x.u, p, x.pos)]) })).sort((a, b) => b.pw - a.pw);
      const free = us.find(({ u }) => !AB.isFull(u));
      if (free) return { zone: 'board', i: free.pos };
      const r = AB.ITEMS[it.id].r;
      for (const { u, pos } of us) {
        let j = -1; u.items.forEach((o, k) => { if (AB.ITEMS[o.id].r < r && (j < 0 || AB.ITEMS[o.id].r < AB.ITEMS[u.items[j].id].r)) j = k; });
        if (j >= 0) return { zone: 'board', i: pos, replace: j };
      }
      return null;
    }
    bestUnit(p) { let best = null, bp = -1; for (const { u, pos } of boardUnits(p)) { const pw = specPower([unitSpec(u, p, pos)]); if (pw > bp) { bp = pw; best = u.uid; } } return best; }
    get(p, loc) { if (!loc || !p[loc.zone]) return undefined; return p[loc.zone][loc.i]; }
    // replace = index of the item the new one destroys (only when all item slots are used).
    equip(u, item, replace) {
      if (AB.hasItem(u, item.id)) return 'already carries it';
      if (!AB.isFull(u)) { u.items.push({ id: item.id }); return null; }
      if (!u.items[replace]) return 'FULL';
      u.items[replace] = { id: item.id }; return null;
    }
    evolve(u, to) {
      if (!AB.upgradeOptions(u).includes(to)) return 'cannot evolve into that';
      if (to === u.type) u.lvl++; else { u.type = to; u.lvl = AB.UNITS[to].lvl; }
      return null;
    }

    // ---- actions (validated) ----
    act(pid, a) {
      const p = this.byId.get(pid);
      if (!p || this.ended || !a) return 'invalid';
      try { return this['a_' + a.type] ? this['a_' + a.type](p, a) || null : 'unknown action'; }
      catch (e) { return 'error: ' + e.message; }
    }
    // Swap two field positions.
    a_move(p, a) {
      if (!a.from || !a.to || a.from.zone !== 'board' || a.to.zone !== 'board') return 'invalid';
      const src = this.get(p, a.from), dst = this.get(p, a.to);
      if (!src || dst === undefined) return 'nothing to move';
      p.board[a.to.i] = src; p.board[a.from.i] = dst || null;
    }
    // Shop purchase: a.list 'units' | 'items' | 'perks', a.idx, a.to = the unit that gets the item / perk.
    a_buy(p, a) {
      const list = p.shop[a.list === 'units' || a.list === 'perks' ? a.list : 'items'], o = list && list[a.idx];
      if (!o || o.sold) return 'not available';
      if (p.gold < o.cost) return 'not enough gold';
      const err = this.applyOffer(p, o, a.to, a.replace);
      if (err) return err;
      p.gold -= o.cost; o.sold = true;
      if (o.kind === 'evolve') for (const x of p.shop.units) if (!x.sold && !this.evolvers(p, x).length) x.sold = true; // no unit left for it
    }
    applyOffer(p, o, to, replace) {
      const tu = to && this.get(p, to);
      if (o.kind === 'evolve') {
        const list = this.evolvers(p, o);
        if (!list.length) return 'no unit for that evolve';
        const u = list.length === 1 ? list[0] : list.find((x) => x === tu);
        if (!u) return 'choose the unit that evolves';
        return this.evolve(u, o.to);
      }
      if (!tu) return 'choose a unit';
      if (o.kind === 'item') return this.equip(tu, o, replace);
      if (o.kind === 'pouch') { tu.bonusSlots = (tu.bonusSlots || 0) + 1; return null; }
      if (o.kind === 'perk') { (tu.perks = tu.perks || []).push(o.id); return null; }
      return 'invalid';
    }
    a_reroll(p) { if (p.gold < C.REROLL_COST) return 'not enough gold'; p.gold -= C.REROLL_COST; p.shop = this.genShop(p); }
    // Loot pick: a.idx = item (a.to = the unit that gets it); idx -1 = take the gold.
    a_pickReward(p, a) {
      const R = p.pendingReward; if (!R) return 'no reward';
      const o = R.options[a.idx];
      if (o) {
        const tu = a.to && this.get(p, a.to);
        if (!tu) return 'choose a unit';
        const err = this.equip(tu, o, a.replace); if (err) return err;
      } else p.gold += R.gold;
      p.pendingReward = null;
    }
    // Event choice: a.choice (-1 = skip), a.to = picked unit, a.item = index of the picked item on that unit (trades).
    a_event(p, a) {
      const E = p.pendingEvent; if (!E) return 'no event';
      const c = E.choices[a.choice];
      if (!c) { p.pendingEvent = null; return; }
      if (c.id === 'mystery' && a.reveal) { // roll the mystery item first, the player then picks its unit
        E.choices = [{ id: 'take', need: 'unit', item: this.randomItem(this.rollRarity(this.round) + this.rng.int(3) - 1), revealed: true }]; E.revealed = true; return;
      }
      const tu = a.to && this.get(p, a.to);
      if (!tu) return 'choose a unit';
      if (c.id === 'sacrifice') {
        const opts = AB.upgradeOptions(tu);
        if (!opts.length) return 'that unit is at max level';
        this.evolve(tu, this.rng.pick(opts));
        if (!AB.canEquip(tu, c.item) || this.equip(tu, c.item, a.replace)) p.gold += AB.ITEMS[c.item.id].cost; // no room: its value in gold
        this.say(p, 'The altar calls a Lv' + tu.lvl + ' ' + AB.UNITS[tu.type].name + '.');
      } else if (c.id === 'trade') {
        const it = tu.items[a.item];
        if (!it) return 'choose an item';
        const r = AB.ITEMS[it.id].r; if (r >= 4) return 'that item is already Legendary';
        const pool = this.itemsOf(r + 1).filter((id) => !AB.hasItem(tu, id));
        if (!pool.length) return 'nothing better for that unit';
        tu.items.splice(a.item, 1, { id: this.rng.pick(pool) });
        this.say(p, 'Traded for ' + AB.ITEMS[tu.items[a.item].id].name + '.');
      } else {
        const err = this.equip(tu, c.item, a.replace); if (err) return err;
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
      const over = this.deadline ? (Date.now() - this.deadline) / 1000 : 0; // past the round timer: spare time is used
      if (over > 0) p.spare = Math.max(0, p.spare - over);
      p.ready = true; this.fightNow(p);
    }

    allHumansReady() { return this.humans().every((p) => p.ready || p.away); }

    // ---- bots ----
    botPick(p) {
      const R = p.pendingReward; if (!R) return;
      const idx = this.rng.int(R.options.length), to = this.fitLoc(p, R.options[idx]);
      if (!to || this.a_pickReward(p, { idx, to, replace: to.replace })) this.a_pickReward(p, { idx: -1 });
    }
    botPrep(p) {
      const rng = this.rng, sk = p.skill;
      this.botPick(p);
      if (p.pendingEvent) this.botEvent(p);
      const buy = (list, idx, to) => !this.a_buy(p, { list, idx, to });
      let rerolls = 0;
      for (let guard = 0; guard < 30 && this.round > 0; guard++) {
        const sh = p.shop;
        // evolve: lowest-level unit first (skilled bots keep the line they already lean on)
        const evo = sh.units.map((o, i) => ({ o, i })).filter(({ o }) => !o.sold && o.cost <= p.gold && this.evolvers(p, o).length).sort((a, b) => a.o.lvl - b.o.lvl);
        if (evo.length && rng() < 0.5 + sk * 0.4) { const f = this.findUnit(p, this.evolvers(p, evo[0].o)[0].uid); if (buy('units', evo[0].i, { zone: 'board', i: f.i })) continue; }
        const ii = sh.items.map((o, i) => ({ o, i })).filter(({ o }) => !o.sold && o.cost <= p.gold - 1).sort((a, b) => b.o.cost - a.o.cost);
        let done = false;
        for (const { o, i } of ii) { const to = this.fitLoc(p, o); if (to && !this.a_buy(p, { list: 'items', idx: i, to, replace: to.replace })) { done = true; break; } }
        if (done) continue;
        const pi = sh.perks.findIndex((o) => !o.sold && o.cost <= p.gold - 2);
        if (pi >= 0 && rng() < sk * 0.7) { const b = this.findUnit(p, this.bestUnit(p)); if (buy('perks', pi, { zone: 'board', i: b.i })) continue; }
        if (p.gold >= 8 && rerolls < 2) { rerolls++; this.a_reroll(p); continue; }
        break;
      }
      if (sk > 0.55) { // melee and tough units to the front row
        const us = p.board.filter(Boolean);
        const tough = (u) => { const s = unitSpec(u, p); return (s.role === 'melee' ? 1e6 : 0) + s.hp * (1 + s.arm / 50); };
        us.sort((a, b) => tough(b) - tough(a));
        p.board = [us[0], us[1], us[2], us[3]].map((u) => u || null);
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
      const c0 = E.choices[0], at = (x) => ({ zone: 'board', i: x.pos });
      if (E.kind === 'treasure') { const to = this.fitLoc(p, c0.item); if (to && !this.a_event(p, { choice: 0, to, replace: to.replace })) return; }
      if (E.kind === 'altar') { const w = units.find((x) => x.u.lvl < C.MAX_LEVEL); if (w && !this.a_event(p, { choice: 0, to: at(w), replace: 0 })) return; }
      if (E.kind === 'merchant') {
        for (const x of units) { const j = x.u.items.findIndex((it) => AB.ITEMS[it.id].r < 4); if (j >= 0 && !this.a_event(p, { choice: 0, to: at(x), item: j })) return; }
      }
      p.pendingEvent = null;
    }

    // ---- resolve ----
    sideFor(p, opts) {
      opts = opts || {};
      const off = opts.offset || 0, owner = opts.owner || 0;
      let us = boardUnits(p);
      if (opts.single) { const id = p.champion || this.bestUnit(p), c = us.find((x) => x.u.uid === id) || us[0]; us = c ? [{ u: c.u, pos: 0 }] : []; }
      return us.map(({ u, pos }) => ({ spec: unitSpec(u, p, pos), pos: pos + off, owner }));
    }
    monsterTypes(p, d) {
      const r = this.round, rng = rngFrom(this.seed ^ (r * 7919) ^ (this.players.indexOf(p) * 104729) ^ (d * 31337));
      const boss = this.typeOf(r) === 'boss';
      const pool = Object.keys(AB.MONSTERS).filter((k) => AB.MONSTERS[k].minRound <= r).sort((a, b) => AB.MONSTERS[a].minRound - AB.MONSTERS[b].minRound); // newest last
      const count = Math.min(BOARD, (r <= 3 ? Math.max(1, Math.min(3, r)) : 2 + Math.floor(r / 20)) + (d >= 2 ? 1 : 0));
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
      const order = melee.concat(ranged); const posList = [0, 1, 2, 3];
      return order.map((spec, i) => ({ spec, pos: posList[i], owner: 0 }));
    }
    regenOf(p) { return squadAura(p).all.regen || 0; }

    // Results of p's match for everyone in it: Map id -> result. Each player fights with the squads as they are now.
    matchResults(p, seed) {
      const P = C.PTS, out = new Map(), m = p.match;
      const anyHuman = (ids) => ids.some((id) => this.byId.get(id).human);
      if (isNeutralType(m.type)) {
        const d = p.difficulty, boss = m.type === 'boss';
        const res = simulate(side(this.sideFor(p), { regen: this.regenOf(p) }), side(this.monsterSide(p, d)), seed, p.human);
        const won = res.winner === 0, DF = C.DIFFICULTIES[d];
        out.set(p.id, { won, pts: won ? Math.round(P.neutral[d] * (boss ? 1.5 : 1)) : 0, rb: won ? DF.rarity + (boss ? 1 : 0) : -1, neutralGold: (won ? DF.win : DF.lose) * (boss ? 2 : 1), noReward: !won, res, sideIdx: 0, title: DF.name + (boss ? ' boss fight' : ' neutrals'), names: [[p.name], [boss ? 'Ogre Warlord' : 'Neutral monsters']] });
      } else if (m.type === 'team' && m.allies.length) {
        const ally = this.byId.get(m.allies[0]); const [o1, o2] = m.opp.map((id) => this.byId.get(id));
        const A = side(this.sideFor(p, { owner: 0 }).concat(this.sideFor(ally, { offset: BOARD, owner: 1 })), { regen: this.regenOf(p) });
        const B = side(this.sideFor(o1, { owner: 0 }).concat(this.sideFor(o2, { offset: BOARD, owner: 1 })), { regen: this.regenOf(o1) });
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
      const r = this.round;
      p.fought = true;
      p.phasePts += x.pts; p.score += x.pts;
      x.won ? p.wins++ : p.losses++;
      const unitGold = this.allUnits(p).reduce((a, u) => a + unitSpec(u, p).goldPerBattle, 0);
      const interest = Math.min(C.INTEREST_MAX, Math.floor(p.gold / C.INTEREST_PER));
      const gain = Math.round(C.ROUND_GOLD + interest + unitGold + (x.won ? C.WIN_GOLD : 0) + (x.neutralGold || 0));
      p.gold += gain;
      const rarity = Math.max(0, Math.min(4, this.baseRarity(r) + x.rb));
      p.pendingReward = x.noReward && r > 3 ? null : this.genReward(p, rarity); // early rounds always give loot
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
      this.applyResult(p, this.matchResults(p, this.seedFor(1000 + this.players.indexOf(p))).get(p.id));
    }
    // End of round: everyone who has not fought yet fights, then the round advances.
    resolve() {
      const r = this.round;
      for (const p of this.players) {
        if (!p.fought) {
          if (p.pendingReward && !(p.pendingReward.round >= r)) this.a_pickReward(p, { idx: -1 });
          if (!(p.pendingEvent && p.pendingEvent.round >= r)) p.pendingEvent = null;
        }
      }
      let k = 0;
      for (const p of this.players) {
        if (p.fought) continue;
        for (const [id, x] of this.matchResults(p, this.seedFor(k++))) { const q = this.byId.get(id); if (!q.fought) this.applyResult(q, x); }
      }
      if (this.timer) for (const p of this.humans()) p.spare = Math.min(C.SPARE_MAX, p.spare + C.SPARE_GAIN);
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
        round: this.round, total: this.total, timer: this.timer, Q: this.Q, L: this.L, F: this.F, phase: this.phase, size: this.size, ended: this.ended,
        event: this.event || null,
        me: { id: p.id, name: p.name, power: Math.round(playerPower(p)), gold: p.gold, score: p.score, pts: p.phasePts, board: p.board,
          spare: p.spare, shop: p.shop, pendingReward: p.pendingReward, pendingEvent: p.pendingEvent, notice: p.notice, difficulty: p.difficulty, champion: p.champion, ready: p.ready, fought: !!p.fought, league: p.league, champ: p.champ, wins: p.wins, losses: p.losses, history: p.history, place: myIdx + 1 },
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

  /* Round timer with spare time, run by whoever hosts the tournament. T.timer = seconds per round (0 = off).
     When the round time is up, every human who has not fought yet uses their own spare time; once that is gone
     too they fight as they are. hooks.force(p): ready p (fight now) and show it. hooks.check(): end the round
     if everyone has fought. Call start() whenever a round begins. */
  class RoundClock {
    constructor(T, hooks) { this.T = T; this.hooks = hooks; }
    get deadline() { return this.T.deadline; }
    start() {
      this.stop();
      if (!this.T.timer || this.T.ended) return;
      this.T.deadline = Date.now() + this.T.timer * 1000;
      this.arm(this.T.timer * 1000);
    }
    stop() { clearTimeout(this.t); this.T.deadline = 0; }
    arm(ms) { clearTimeout(this.t); this.t = setTimeout(() => this.tick(), Math.max(50, ms)); }
    tick() {
      const over = (Date.now() - this.T.deadline) / 1000;
      let next = Infinity;
      for (const p of this.T.humans()) {
        if (p.ready || p.away) continue;
        if (p.spare <= over) this.hooks.force(p); else next = Math.min(next, p.spare - over);
      }
      if (next < Infinity) this.arm(next * 1000 + 30);
      this.hooks.check();
    }
  }
  AB.RoundClock = RoundClock;

  if (typeof module !== 'undefined' && module.exports) module.exports = AB;
})(typeof window !== 'undefined' ? window : globalThis);
