/* End scene: podium, placement/score chart, searchable table. */
(function () {
  const { $, S, C, esc } = SC;
  const GC = ['#ff4f8b', '#3ee6d0', '#ffd23f', '#c8c8c8', '#c58b52'];
  SC.renderEnd = () => {
    SC.show('end');
    const v = S.view, F = v.final, me = F.find((x) => x.id === v.me.id);
    const group = (x) => (x.champ ? 0 : 1 + x.league);
    const GN = ['Championship', ...C.LEAGUE_NAMES.map((n) => n + ' league')];
    $('#endMe').innerHTML = `You finished <b class="num">#${me.place}</b> of ${F.length} with ${SC.score(me.score)} ${SC.leagueBadge(me.league, me.champ)}`;
    $('#podium').innerHTML = [1, 0, 2].map((i) => F[i] && `<div class="pod p${i + 1}" style="padding-bottom:${[46, 22, 10][i]}px"><div class="m num">${i + 1}</div><b>${esc(F[i].name)}</b>${SC.score(F[i].score)}</div>`).join('');
    drawChart(F, group, v.me.id);
    $('#endLegend').innerHTML = GN.map((n, i) => `<span><i style="background:${GC[i]}"></i>${n}</span>`).join('') + '<span><i style="background:#ffd54f;border-radius:50%"></i>You and other humans</span>';
    const table = (q) => {
      const rows = F.filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase()));
      return `<table class="lb"><tr class="muted"><td>Place</td><td>Player</td><td>Group</td><td>Wins</td><td style="text-align:right">Score</td></tr>` +
        rows.map((x) => `<tr class="${x.id === v.me.id ? 'me' : ''} ${x.human ? 'human' : ''}"><td class="num">#${x.place}</td><td>${esc(x.name)}</td><td>${SC.leagueBadge(x.league, x.champ)}</td><td class="num">${x.w}-${x.l}</td><td class="num" style="text-align:right">${x.score}</td></tr>`).join('') + '</table>';
    };
    $('#endTable').innerHTML = table('');
    $('#endFilter').oninput = (e) => ($('#endTable').innerHTML = table(e.target.value));
  };
  function drawChart(F, group, myId) {
    const cv = $('#endChart'), ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height, pl = 50, pr = 14, pt = 20, pb = 40;
    ctx.clearRect(0, 0, W, H);
    const maxS = Math.max(...F.map((x) => x.score)) || 1, bw = (W - pl - pr) / F.length;
    ctx.strokeStyle = '#2b2036'; ctx.fillStyle = '#b3a3c4'; ctx.font = '600 13px Rubik, system-ui';
    for (let k = 0; k <= 5; k++) { const y = pt + (H - pt - pb) * (1 - k / 5); ctx.beginPath(); ctx.moveTo(pl, y); ctx.lineTo(W - pr, y); ctx.stroke(); ctx.fillText(Math.round(maxS * k / 5), 6, y + 4); }
    F.forEach((x, i) => { const h = (H - pt - pb) * x.score / maxS; ctx.fillStyle = GC[group(x)]; ctx.fillRect(pl + i * bw, H - pb - h, Math.max(1, bw - (bw > 3 ? 1 : 0)), h); });
    let prevG = -1;
    F.forEach((x, i) => { const g = group(x); if (g !== prevG) { ctx.strokeStyle = '#ffffff55'; ctx.beginPath(); ctx.moveTo(pl + i * bw, pt); ctx.lineTo(pl + i * bw, H - pb); ctx.stroke(); prevG = g; } });
    ctx.font = '700 12px Rubik, system-ui'; ctx.textAlign = 'center';
    F.filter((x) => x.human).forEach((x, k) => {
      const i = x.place - 1, cx = pl + (i + 0.5) * bw, h = (H - pt - pb) * x.score / maxS;
      ctx.fillStyle = x.id === myId ? '#ffd54f' : '#9fd3ff';
      ctx.beginPath(); ctx.arc(cx, H - pb - h, 4, 0, 7); ctx.fill();
      ctx.fillText(x.name + ' #' + x.place, Math.min(W - 60, Math.max(60, cx)), Math.max(pt + 12, H - pb - h - 10 - (k % 3) * 14));
    });
    ctx.textAlign = 'left'; ctx.fillStyle = '#9097b0'; ctx.font = '12px Rubik, system-ui';
    ctx.fillText('placement →', W - 90, H - 12); ctx.fillText('1', pl, H - pb + 16); ctx.fillText(String(F.length), W - pr - 26, H - pb + 16);
  }
})();
