/* Battle replay: the squads fight right where they stand on the arena. */
(function () {
  const { $, S, esc } = SC;
  // Projectile sprite of ranged units and monsters. Melee attacks lunge and slash instead.
  const MPROJ = { demon: 'fx_fire', lich: 'fx_skull', wraith: 'fx_skull', spider: 'fx_poison', hydra: 'fx_poison', ogre: 'fx_hit', orc: 'fx_hit', troll: 'fx_hit' };
  const projOf = (type) => (AB.UNITS[type] && AB.UNITS[type].proj) || MPROJ[type] || 'fx_arcane';
  let raf = null;

  SC.closeBattle = () => {
    if (!S.battle) return;
    cancelAnimationFrame(raf);
    S.battle = null;
    $('#bResult').classList.remove('show');
    $('#stage').classList.remove('fighting');
    SC.renderSpeed();
    if (S.view.ended) return SC.renderEnd();
    SC.renderAll();
    SC.showNotice();
    if (S.view.event && S.view.event !== S.lastEvent) { S.lastEvent = S.view.event; SC.toast(S.view.event); }
  };

  SC.playBattle = (last) => {
    const R = last.replay, stage = $('#stage');
    S.target = null;
    const B = S.battle = { done: false };
    $('#detail').classList.remove('show'); $('#bResult').classList.remove('show');
    stage.classList.add('fighting');
    const units = new Map(), boxes = { me: $('#board'), opp: $('#oppBoard') };
    const left = (sd) => sd === R.me;

    for (const sd of [0, 1]) {
      const box = left(sd) ? boxes.me : boxes.opp, list = R.init.filter((u) => u.side === sd);
      const groups = [...new Set(list.map((u) => (u.pos >= 1000 ? 0 : Math.floor(u.pos / AB.BOARD))))].sort();
      if (!groups.length) groups.push(0);
      (left(sd) ? $('#sqMeHead') : $('#sqOppHead')).innerHTML = (left(sd) ? last.names[0] : last.names[1]).map((n) => SC.plate(null, n)).join('');
      // team duels: the two squads of a side stand above each other
      box.className = 'grid' + (groups.length > 1 ? ' teams' : '');
      const cells = (g) => (left(sd) ? SC.ROWS_L(g) : SC.ROWS_R(g)).flat().map((pos) => `<div class="slot bu ${SC.isFrontPos(pos) ? 'front' : ''}" data-pos="${sd}:${pos}"></div>`).join('');
      box.innerHTML = groups.length > 1 ? groups.map((g) => `<div class="grid sub">${cells(g)}</div>`).join('') : cells(groups[0]);
      const appear = !left(sd) && last.difficulty != null;
      list.forEach((u) => { const cell = box.querySelector(`[data-pos="${sd}:${u.pos}"]`); if (cell) fillUnit(cell, u, appear); });
    }
    function fillUnit(cell, u, appear) {
      cell.className = 'slot bu' + (u.token || appear ? ' appear' : '') + (SC.isFrontPos(u.pos) ? ' front' : '');
      cell.innerHTML = `<div class="in">${SC.sprite(u.type, '', u.lvl)}</div>${SC.hpBar(100, u.maxHp, u.token ? 0 : u.lvl)}<div class="status"></div>`;
      cell.title = u.name;
      units.set(u.id, { u: Object.assign({}, u), el: cell });
      setBar(u.id);
    }
    function setBar(id) {
      const x = units.get(id); if (!x) return;
      x.el.querySelector('.hp i').style.width = Math.max(0, x.u.hp / x.u.maxHp * 100) + '%';
      x.el.querySelector('.hp s').style.width = Math.min(100, (x.u.sh || 0) / x.u.maxHp * 100) + '%';
      x.el.classList.toggle('shielded', (x.u.sh || 0) > 0 && x.u.hp > 0);
    }
    function float(id, txt, cls) {
      const x = units.get(id); if (!x) return;
      const f = SC.el('div', 'float ' + cls, txt); f.style.marginLeft = (-18 + Math.random() * 36) + 'px';
      x.el.appendChild(f); setTimeout(() => f.remove(), 1200);
    }
    function flash(id, cls, ms) { const x = units.get(id); if (!x) return; x.el.classList.add(cls); setTimeout(() => x.el.classList.remove(cls), ms || 160); }
    const center = (id) => { const x = units.get(id); if (!x) return null; const r = x.el.getBoundingClientRect(), s = stage.getBoundingClientRect(); return [r.left - s.left + r.width / 2, r.top - s.top + r.height * 0.45]; };
    // One-shot effect sprite on a unit (hit burst, slash, heal, buff…).
    function burst(id, icon, cls) {
      const x = units.get(id); if (!x) return;
      const f = SC.el('img', 'fxs1 ' + (cls || '')); f.src = SC.iconUrl(icon); f.draggable = false;
      x.el.appendChild(f); setTimeout(() => f.remove(), 520);
    }
    // Shield gained: a ring bursts out of the unit.
    function ring(id) { const x = units.get(id); if (!x) return; const r = SC.el('div', 'shring'); x.el.appendChild(r); setTimeout(() => r.remove(), 480); }
    // Burning / poisoned marker, refreshed by every damage tick.
    const statusT = new Map();
    function status(id, kind) {
      const x = units.get(id); if (!x) return;
      x.el.classList.add(kind);
      const k = id + kind; clearTimeout(statusT.get(k));
      statusT.set(k, setTimeout(() => x.el.classList.remove(kind), 1300 / S.speed + 400));
    }
    function shoot(sId, gId, kind) {
      const a = center(sId), b = center(gId); if (!a || !b || sId === gId) return;
      const type = units.get(sId).u.type;
      const icon = kind === 'heal' ? 'fx_holy' : kind === 'bounce' ? 'fx_bolt' : projOf(type);
      const p = SC.el('img', 'proj ' + icon); p.src = SC.iconUrl(icon); p.draggable = false; stage.appendChild(p);
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, arc = icon === 'fx_arrow' ? -22 : -8;
      const rot = icon === 'fx_holy' || icon === 'fx_poison' || icon === 'fx_skull' ? 0 : ang; // round sprites stay upright
      const dur = Math.max(90, 320 / S.speed);
      p.animate([
        { transform: `translate(${a[0]}px,${a[1]}px) rotate(${rot}deg) scale(.7)` },
        { transform: `translate(${(a[0] + b[0]) / 2}px,${(a[1] + b[1]) / 2 + arc}px) rotate(${rot}deg) scale(1)` },
        { transform: `translate(${b[0]}px,${b[1]}px) rotate(${rot}deg) scale(1)` }], { duration: dur, easing: 'linear' }).onfinish = () => p.remove();
    }
    const ranged = (id) => { const x = units.get(id); return x && (AB.baseDef(x.u.type) || {}).role !== 'melee'; };
    function apply(e, fx) {
      const x = units.get(e.g);
      switch (e.e) {
        case 'dmg':
          if (x) { x.u.hp = e.hp; x.u.sh = e.sh; setBar(e.g); }
          if (!fx) break;
          if (e.s && units.get(e.s)) {
            const L = left(units.get(e.s).u.side);
            if ((e.k === 'atk' && ranged(e.s)) || e.k === 'abil') { shoot(e.s, e.g, e.k); flash(e.s, L ? 'recoilR' : 'recoilL', 180); }
            else if (e.k === 'atk') { flash(e.s, L ? 'lungeR' : 'lungeL', 160); burst(e.g, 'fx_slash', L ? '' : 'flip'); }
          }
          if (e.k === 'burn' || e.k === 'poison') status(e.g, e.k === 'burn' ? 'burning' : 'poisoned');
          else burst(e.g, 'fx_hit', e.c ? 'big' : 'small');
          float(e.g, '-' + e.d, e.c ? 'crit' : e.k === 'burn' ? 'burn' : e.k === 'poison' ? 'poison' : 'dmg');
          SC.sfxT(e.c ? 'crit' : 'hit'); flash(e.g, 'hit', 110);
          break;
        case 'bounce': if (fx) shoot(e.s, e.g, 'bounce'); break;
        case 'heal': if (x) { x.u.hp = e.hp; setBar(e.g); } if (fx) { if (e.s !== e.g) shoot(e.s, e.g, 'heal'); burst(e.g, 'fx_heal', 'rise'); float(e.g, '+' + e.v, 'heal'); SC.sfxT('heal'); } break;
        case 'shield': if (x) { x.u.sh = e.sh; setBar(e.g); } if (fx) { ring(e.g); float(e.g, '+' + e.v, 'sh'); } break;
        case 'buff':
          if (fx) {
            burst(e.g, e.p > 0 ? (e.stat === 'atk' ? 'fx_rage' : 'fx_buff') : 'fx_bubbles', e.p > 0 ? 'aura' : 'rise');
            if (e.p < 0 && AB.CURSES[e.stat]) { burst(e.g, AB.CURSES[e.stat].icon, 'rise'); float(e.g, AB.CURSES[e.stat].name, 'curse'); }
            else float(e.g, (e.p > 0 ? '+' : '-') + Math.abs(e.p) + '% ' + (AB.STATS[e.stat] ? AB.STATS[e.stat].name : e.stat), e.p > 0 ? 'buf' : 'debuf');
          }
          break;
        case 'abil': if (fx) { flash(e.s, 'cast', 300); burst(e.s, 'fx_buff', 'aura'); } break;
        case 'miss': if (fx) { if (e.s && units.get(e.s) && ranged(e.s)) shoot(e.s, e.g, 'atk'); burst(e.g, 'fx_dodge', 'rise'); float(e.g, 'MISS', 'miss'); } break;
        case 'item':
          if (e.k === 'revive' && x) { x.el.classList.remove('dead'); }
          if (fx) { burst(e.g, e.k === 'revive' ? 'fx_revive' : 'i_potion', 'pop'); float(e.g, e.k === 'revive' ? 'REVIVE' : 'POTION', 'heal'); }
          break;
        case 'death': if (x) { x.el.classList.add('dead'); x.u.hp = 0; setBar(e.g); } if (fx) SC.sfx('death'); break;
        case 'summon': {
          const u = e.u, box = left(u.side) ? boxes.me : boxes.opp;
          let cell = box.querySelector(`[data-pos="${u.side}:${u.pos}"]`);
          if (!cell || cell.querySelector('.in')) { cell = SC.el('div', 'slot bu'); cell.style.display = 'none'; box.appendChild(cell); }
          fillUnit(cell, u, true);
          break;
        }
      }
    }
    const log = R.log || []; let idx = 0, t = 0, prev = performance.now();
    B.finish = () => {
      cancelAnimationFrame(raf);
      while (idx < log.length) apply(log[idx++], false);
      SC.$$('.proj', stage).forEach((p) => p.remove());
      B.done = true;
      const won = last.won, neutral = last.difficulty != null;
      SC.sfx(won ? 'win' : 'lose');
      let sub = neutral ? `+${SC.gold(last.gold)}` : `+${SC.score(last.pts)} +${SC.gold(last.gold)}`;
      if (neutral && won) sub += ` ${SC.chest(last.rarity != null ? SC.RAR(last.rarity).color : '#c98a3a')}`;
      $('#bResult').innerHTML = `<div class="ban ${won ? 'win' : 'loss'}">${won ? 'VICTORY' : 'DEFEAT'}</div><div class="sub">${sub}</div>`;
      $('#bResult').classList.add('show');
      stage.classList.remove('fighting');
      SC.renderSpeed(); SC.renderAction(); SC.renderSquadView();
    };
    SC.renderSpeed(); SC.renderAction(); SC.renderSquadView();
    function frame(now) {
      const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
      t += dt * S.speed;
      while (idx < log.length && log[idx].t <= t) apply(log[idx++], true);
      if (idx >= log.length && t > (R.dur || 0) + 0.6) return B.finish();
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    if (SC.store.abAutoSkip === '1') B.finish();
  };
})();
