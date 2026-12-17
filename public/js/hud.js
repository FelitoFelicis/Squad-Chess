/* Top boxes, leaderboard, static duel HUD, action bar (difficulty / fight / skip / continue), speed bar. */
(function () {
  const { $, S, C, esc } = SC;
  const LN = C.LEAGUE_NAMES;

  function phaseLabel() {
    const v = S.view, m = v.me;
    if (v.phase === 'qual') return `Qualifying ${v.round}/${v.Q}`;
    if (v.phase === 'league') return `${LN[m.league]} league ${v.round - v.Q}/${v.L}`;
    return (m.champ ? 'Championship' : `${LN[m.league]} placement`) + ` ${v.round - v.Q - v.L}/${v.F}`;
  }

  // Tooltip of the round box: how the tournament goes on from here.
  SC.roundInfo = () => {
    const v = S.view, slots = v.champSlots.join(' / ');
    if (v.phase === 'qual') return `<b>Qualifying</b><div>${v.Q - v.round + 1} qualifying rounds left. Then 4 leagues form.</div><div class="muted">Championship slots per league: ${slots}.</div>`;
    if (v.phase === 'league') return `<b>League rounds</b><div>Top ${slots} of each league reach the Championship.</div>`;
    return v.me.champ ? `<b>Championship</b><div>Fight for places 1–${v.champSlots.reduce((a, b) => a + b, 0)}.</div>` : '<b>Placement rounds</b><div>Every point still counts.</div>';
  };

  SC.renderTop = () => {
    const v = S.view, m = v.me, qual = v.phase === 'qual';
    $('#roundBox').dataset.tip = 'round';
    $('#roundBox').innerHTML = `<div class="lbl">Round</div><div class="num big">${v.round}<small>/${v.total}</small></div><div class="sub">${phaseLabel()} ${qual ? '' : SC.leagueBadge(m.league, m.champ)}</div>`;
    $('#resBox').innerHTML =
      `<div class="res" title="Gold"><div class="lbl">Gold</div>${SC.gold(m.gold, 'lg')}</div>` +
      `<div class="res" title="${qual ? 'Score' : 'Phase points (total score)'}"><div class="lbl">Score</div>${SC.score(qual ? m.score : m.pts, 'lg')}${qual ? '' : `<small class="tot">${m.score} total</small>`}</div>` +
      `<div class="res" title="Combined strength of your squad"><div class="lbl">Squad rating</div>${SC.rating(m.power, 'lg')}</div>` +
      `<div class="res" title="Your place in the tournament"><div class="lbl">Placement</div><span class="val lg place"><b>#${m.place}</b><small class="of">/${v.size}</small></span></div>`;
  };

  // Static: always describes the round you are preparing.
  SC.renderHud = () => {
    const v = S.view, m = v.me, mt = v.match, rt = AB.ROUND_TYPES[mt.type], neutral = AB.isNeutralType(mt.type);
    const who = neutral ? '' : ' vs ' + mt.opp.map((o) => esc(o.name)).join(' & ');
    let sub = neutral ? (mt.type === 'boss' ? 'A boss and its minions. Gold and a loot chest.' : 'Monsters. Gold and a loot chest, no score.') : rt.desc;
    if (mt.type === 'single') sub = 'Pick one unit. It fights alone.';
    if (mt.allies.length) sub = 'Ally: ' + esc(mt.allies[0].name);
    const next = v.nextTypes.filter(Boolean).map((t) => `<span class="nt" title="${AB.ROUND_TYPES[t].name}">${SC.icon(AB.ROUND_TYPES[t].icon)}</span>`).join('');
    const wl = m.history.slice(-8).map((x) => `<i class="${x.won ? 'w' : 'l'}" title="Round ${x.r}"></i>`).join('');
    $('#duelBox').innerHTML = `<div class="head">${SC.icon(rt.icon)}<span>${rt.name}${who}</span></div><div class="sub ell">${sub}</div>` +
      `<div class="next">Next ${next}${S.deadline ? ' · <b id="timer" class="num"></b>' : ''}<span class="spacer"></span><span class="wl">${wl}</span></div>`;
  };

  SC.renderLeader = () => {
    const v = S.view, qual = v.phase === 'qual';
    const row = (x) => `<div class="lrow ${x.id === v.me.id ? 'me' : ''} ${x.human ? 'human' : ''} top${x.place}"><span class="pl num">#${x.place}</span><span class="nm">${esc(x.name)}</span><span>${qual ? '' : SC.leagueBadge(x.league, x.champ)}</span><span class="sc num">${qual ? x.score : x.pts}</span></div>`;
    // Top entries fill the box; you and up to 9 other human players are pinned to the bottom (by rank), then your wins and losses.
    const me = v.near.find((x) => x.id === v.me.id) || v.top.find((x) => x.id === v.me.id);
    const pinned = (me ? [me] : []).concat(v.rivals || []).sort((a, b) => a.place - b.place), pin = new Set(pinned.map((x) => x.id));
    $('#lead').innerHTML = `<h3>Leaderboard</h3><div class="lrows">${v.top.filter((x) => !pin.has(x.id)).map(row).join('')}</div>` +
      `<div class="lme">${pinned.map(row).join('')}<div class="lwl"><span>Wins <b class="num w">${v.me.wins}</b></span><span>Losses <b class="num l">${v.me.losses}</b></span></div></div>`;
  };

  // Lower centre of the arena. Shows only what is needed right now.
  SC.renderAction = () => {
    const bar = $('#actionBar'), B = S.battle, v = S.view;
    const set = (h) => { bar.innerHTML = h; };
    if (B) {
      if (!B.done) { set('<button class="fightbtn skip" id="aSkip">SKIP</button>'); $('#aSkip').onclick = () => B.finish(); }
      else if (v.me.pendingReward) set('');
      else { set('<button class="fightbtn cont" id="aCont">CONTINUE</button>'); $('#aCont').onclick = () => SC.closeBattle(); }
      return;
    }
    const m = v && v.me;
    if (!m || S.simulating || SC.picking()) return set('');
    if (m.fought) { // fought this round: shop freely until everyone is done
      if (S.conn && S.conn.local) return set('');
      return set(`<button class="fightbtn waiting" disabled>WAITING<small>${v.humansReady}/${v.humans} players done</small></button>`);
    }
    if (m.ready) {
      if (S.conn && S.conn.local) return set('');
      set(`<button class="fightbtn waiting" id="aWait">WAITING<small>${v.humansReady}/${v.humans} ready · tap to cancel</small></button>`);
      $('#aWait').onclick = () => SC.act({ type: 'ready', v: false });
      return;
    }
    if (!m.board.some(Boolean)) return set('');
    const mt = v.match;
    if (AB.isNeutralType(mt.type)) {
      const boss = mt.type === 'boss';
      set(C.DIFFICULTIES.map((d, i) => {
        const g = d.win * (boss ? 2 : 1), lg = d.lose * (boss ? 2 : 1);
        const rr = Math.min(7, SC.baseRarity(v.round) + d.rarity + (boss ? 2 : 0));
        const early = v.round < 3, col = early ? '#c98a3a' : SC.RAR(rr).color;
        const what = early ? 'new unit' : v.round === 3 ? SC.RAR(rr).name + ' gear' : SC.RAR(rr).name + ' loot';
        return `<button class="diffbtn d${i}" data-d="${i}" title="${d.name}: win ${g} gold + ${what}. Lose: ${lg} gold.">
          <span class="dn">${d.name}</span>
          <span class="rw">${SC.gold(g)}<span class="plus">+</span>${SC.chest(col)}</span>
          <span class="ls">lose ${SC.gold(lg)}</span></button>`;
      }).join(''));
      SC.$$('[data-d]', bar).forEach((b) => (b.onclick = () => { SC.sfx('ready'); SC.act({ type: 'difficulty', d: +b.dataset.d }); SC.act({ type: 'ready', v: true }); }));
    } else if (mt.type === 'single' && !(m.champion && m.board.some((u) => u && u.uid === m.champion))) {
      set('<div class="hintbar">Click a unit on your field: it fights the single duel alone.</div>');
    } else {
      set(`<button class="fightbtn" id="aFight">FIGHT<small>${AB.ROUND_TYPES[mt.type].name}</small></button>`);
      $('#aFight').onclick = () => { SC.sfx('ready'); SC.act({ type: 'ready', v: true }); };
    }
  };

  SC.renderSpeed = () => {
    const sb = $('#speedBar');
    if (!S.battle || S.battle.done) { sb.innerHTML = ''; return; }
    sb.innerHTML = [1, 2, 4].map((s) => `<button class="pbtn small ${S.speed === s ? 'go' : 'dim'}" data-speed="${s}">${s}×</button>`).join('');
    SC.$$('[data-speed]', sb).forEach((b) => (b.onclick = () => { S.speed = +b.dataset.speed; SC.store.abSpeed = S.speed; SC.renderSpeed(); }));
  };
})();
