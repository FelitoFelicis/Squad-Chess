/* Icons. Two kinds, one call: SC.icon(name).
   - Pixel icons drawn from the maps below (stats, gold coin, UI glyphs). Edit a map to change an icon.
   - Sprite icons from assets/<name>.webp (items i_*, perks p_*, traits t_*, masteries m_*, rounds r_*, ui_*). */
(function () {
  const ART = window.AB_ART || 'assets/';
  SC.ART = ART;
  const K = '#120a06'; // outline
  // Each map: rows of chars, '.' = empty, other chars look up pal.
  const PIX = {
    coin: { pal: { k: K, Y: '#ffe66b', y: '#f7b917', o: '#b8650a', w: '#fffbd6' }, map: [
      '...kkkkk...',
      '..kYYYYyk..',
      '.kYwYYyyok.',
      'kYwYoooyyok',
      'kYYoYYyoyok',
      'kYYoYyyoyok',
      'kYYoyyyoyok',
      'kYyyooooyok',
      '.kyyyyyyok.',
      '..kooooko..',
      '...kkkkk...'] },
    hp: { pal: { k: K, R: '#ff4d4d', r: '#b81f2e', w: '#ffd0d0' }, map: [
      '.kkk...kkk.',
      'kRwRk.kRRrk',
      'kwRRRkRRRrk',
      'kRRRRRRRRrk',
      'kRRRRRRRRrk',
      '.kRRRRRRrk.',
      '..kRRRRrk..',
      '...kRRrk...',
      '....krk....',
      '.....k.....'] },
    atk: { pal: { k: K, W: '#ffb067', w: '#ffe2c2', G: '#e0702a', b: '#9a4a14' }, map: [
      '........kkk',
      '.......kwWk',
      '......kwWk.',
      '.....kwWk..',
      '.kk.kwWk...',
      '.kGkwWk....',
      '..kGWk.....',
      '..kbkGk....',
      '.kbk.kGk...',
      'kbk...kk...',
      'kk.........'] },
    arm: { pal: { k: K, B: '#7fb8ff', b: '#3d78c9', w: '#ffffff' }, map: [
      'kkkkkkkkkk',
      'kBBBBbbbbk',
      'kBwBBbbbbk',
      'kBBBBbbbbk',
      'kBBBBbbbbk',
      'kBBBBbbbbk',
      '.kBBBbbbk.',
      '.kBBBbbbk.',
      '..kBBbbk..',
      '...kBbk...',
      '....kk....'] },
    agi: { pal: { k: K, B: '#79e38f', b: '#3fa35a', W: '#d8ffe0', d: '#1f5a30' }, map: [
      '..kkkkkk...',
      '..kWWWWk...',
      '..kBBBbk...',
      '..kBBBbk...',
      '..kBBBbk...',
      '..kBBBbkkk.',
      '..kBBBBBBbk',
      '.kBBBBBBBBk',
      '.kbbbbbbbbk',
      '.kdddkkdddk',
      '.kkkk..kkkk'] },
    crit: { pal: { k: K, P: '#e38cff', p: '#a44fd1', w: '#ffffff' }, map: [
      '.....k.....',
      '....kPk....',
      '....kPk....',
      '...kPwPk...',
      '.kkPPwPpkk.',
      'kPPwwwwwPpk',
      '.kkPPwPpkk.',
      '...kPwpk...',
      '....kpk....',
      '....kpk....',
      '.....k.....'] },
    score: { pal: { k: K, C: '#7fe9ff', c: '#2aa7d6', w: '#ffffff' }, map: [
      '.....k.....',
      '....kCk....',
      '....kCk....',
      'kkkkCwCkkkk',
      'kCCCCwCCCck',
      '.kCCCCCCck.',
      '..kCCCCck..',
      '..kCCkCck..',
      '.kCck.kCck.',
      '.kkk...kkk.'] },
    rating: { pal: { k: K, O: '#ff9a5c', o: '#d4512a' }, map: [
      'kk.......kk',
      'kOk.....kOk',
      'kOOk...kOok',
      '.kOOk.kOok.',
      '..kOOkOok..',
      'k..kOOok..k',
      'kOk.kOk.kOk',
      'kOOk.k.kOok',
      '.kOOk.kOok.',
      '..kOOkOok..',
      '...kOOok...',
      '....kok....',
      '.....k.....'] },
    champ: { pal: { k: K, Y: '#fff1a8', y: '#e8c34a' }, map: [
      '....k....',
      '...kYk...',
      'kkkkYkkkk',
      'kYYYYYYyk',
      '.kYYYYyk.',
      '..kYYyk..',
      '.kYyk.kyk',
      '.kkk...kk'] },
    up: { pal: { k: K, G: '#7dff8a', g: '#2f9e54' }, map: [
      '....k....',
      '...kGk...',
      '..kGGgk..',
      '.kGGGGgk.',
      'kkkGGgkkk',
      '..kGGgk..',
      '..kGGgk..',
      '..kkkkk..'] },
    play: { pal: { k: K, W: '#ffffff', w: '#c9c9d6' }, map: [
      'kk......',
      'kWkk....',
      'kWWWkk..',
      'kWWWWWkk',
      'kWWWWwwk',
      'kWWwwkk.',
      'kwwkk...',
      'kkk.....'] },
    back: { pal: { k: K, W: '#ffffff', w: '#c9c9d6' }, map: [
      '...kk...',
      '..kWk...',
      '.kWWkkkk',
      'kWWWWWWk',
      'kwWWWWwk',
      '.kwwkkkk',
      '..kwk...',
      '...kk...'] },
    gear: { pal: { k: K, S: '#d4d8e0', s: '#8c94a4' }, map: [
      '...kkk...',
      '.kkkSkkk.',
      '.kSSSSsk.',
      'kkSSkkSskk',
      'kSSk..kssk',
      'kkSSkksskk',
      '.kSssssk.',
      '.kkkskkk.',
      '...kkk...'] },
    full: { pal: { k: K, W: '#ffffff' }, map: [
      'kkkk..kkkk',
      'kWWk..kWWk',
      'kWkk..kkWk',
      'kkk....kkk',
      '..........',
      '..........',
      'kkk....kkk',
      'kWkk..kkWk',
      'kWWk..kWWk',
      'kkkk..kkkk'] },
    sound: { pal: { k: K, W: '#ffffff', w: '#c9c9d6' }, map: [
      '....kk....',
      '...kWk..k.',
      'kkkWWk.kWk',
      'kWWWWk..kW',
      'kWWWWk.k.W',
      'kWWWWk.k.W',
      'kwwwWk..kW',
      'kkkwWk.kWk',
      '...kwk..k.',
      '....kk....'] },
    mute: { pal: { k: K, W: '#ffffff', w: '#c9c9d6', R: '#ff5a5a' }, map: [
      '....kk....',
      '...kWk....',
      'kkkWWk....',
      'kWWWWk.R.R',
      'kWWWWk..R.',
      'kWWWWk.R.R',
      'kwwwWk....',
      'kkkwWk....',
      '...kwk....',
      '....kk....'] },
    globe: { pal: { k: K, B: '#6fc3ff', G: '#6fe08a' }, map: [
      '..kkkkk..',
      '.kBGGBBk.',
      'kBGGGBBBk',
      'kBBGGBGGk',
      'kBBBBGGGk',
      'kBGBBBGBk',
      'kBGGBBBBk',
      '.kBGBBBk.',
      '..kkkkk..'] },
    book: { pal: { k: K, W: '#fff4d6', w: '#d9c79a', R: '#c0392b' }, map: [
      'kkkkk.kkkkk',
      'kWWWWkWWWWk',
      'kWwwWkWwwWk',
      'kWWWWkWWWWk',
      'kWwwWkWwwWk',
      'kWWWWkWWWWk',
      'kkkkkRkkkkk',
      '....kRk....'] },
    // effect symbols (item effects, detail panel)
    burn: { pal: { k: K, O: '#ff8a3d', Y: '#ffd23f', R: '#e0451f' }, map: [
      '....k....',
      '...kOk...',
      '..kOOk.k.',
      '.kOOYOkOk',
      '.kOYYOOOk',
      'kROYYYOOk',
      'kROYYYORk',
      '.kRRYRRk.',
      '..kkkkk..'] },
    poison: { pal: { k: K, G: '#a3e635', g: '#5a9a1a', w: '#eaffc0' }, map: [
      '....k....',
      '...kGk...',
      '..kGGgk..',
      '.kGwGGgk.',
      'kGwGGGGgk',
      'kGGGGGGgk',
      'kgGGGGggk',
      '.kgggggk.',
      '..kkkkk..'] },
    leech: { pal: { k: K, R: '#ff5a7a', r: '#b0203e', w: '#ffd0dc' }, map: [
      '....k....',
      '...kRk...',
      '..kRRrk..',
      '.kRwRRrk.',
      'kRwRRRRrk',
      'kRRRRRRrk',
      'krRRRRrrk',
      '.krrrrrk.',
      '..kkkkk..'] },
    thorns: { pal: { k: K, G: '#c8e06a', g: '#7a9a2a' }, map: [
      '.k...k...k.',
      'kGk.kGk.kGk',
      '.kGkGGGkGk.',
      '..kGGGGGk..',
      'kkGGgggGGkk',
      'kGGgkkkgGGk',
      'kkGGgggGGkk',
      '..kGGGGGk..',
      '.kGkGGGkGk.',
      'kGk.kGk.kGk',
      '.k...k...k.'] },
    pen: { pal: { k: K, S: '#e6edf5', s: '#8c99a8', b: '#9a6a3a' }, map: [
      '......kkkk',
      '.....kSSSk',
      '....kSSsk.',
      '...kSSsk..',
      '..kbSsk...',
      '.kbkkk....',
      'kbk.......',
      'kk........'] },
    shield: { pal: { k: K, B: '#9fd3ff', b: '#4f8fd0', w: '#ffffff' }, map: [
      '..kkkkk..',
      '.kBBBBBk.',
      'kBwBBBBbk',
      'kBwBBBBbk',
      'kBBBBBBbk',
      'kBBBBBbbk',
      '.kBBBbbk.',
      '..kkkkk..'] },
    regen: { pal: { k: K, G: '#7dff8a', g: '#2f9e54' }, map: [
      '...kkk...',
      '...kGk...',
      'kkkkGkkkk',
      'kGGGGGGgk',
      'kkkkGkkkk',
      '...kGk...',
      '...kgk...',
      '...kkk...'] },
    x: { pal: { k: K, W: '#ffffff' }, map: [
      'kk....kk',
      'kWk..kWk',
      '.kWkkWk.',
      '..kWWk..',
      '..kWWk..',
      '.kWkkWk.',
      'kWk..kWk',
      'kk....kk'] },
    reroll: { pal: { k: K, W: '#ffffff', B: '#9fd3ff' }, map: [
      '...kkkk.k.',
      '..kBBBBkBk',
      '.kBkkkkBBk',
      'kBk...kBBk',
      'kBk..kkkk.',
      '.kkkk..kBk',
      'kBBk...kBk',
      'kBBkkkkBk.',
      'kBkBBBBk..',
      '.k.kkkk...'] },
  };
  const cache = {};
  function pixUrl(name) {
    if (cache[name]) return cache[name];
    const P = PIX[name]; const h = P.map.length, w = Math.max(...P.map.map((r) => r.length));
    let rects = '';
    P.map.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const c = P.pal[row[x]]; if (c) rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${c}"/>`; } });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${rects}</svg>`;
    return (cache[name] = 'data:image/svg+xml,' + encodeURIComponent(svg));
  }
  SC.iconUrl = (name) => (PIX[name] ? pixUrl(name) : ART + name + '.webp');
  SC.icon = (name, cls) => name ? `<img class="ico ${cls || ''}" src="${SC.iconUrl(name)}" alt="" draggable="false">` : '';

  // Character sprites (units, tokens, monsters).
  const HAS_ART = new Set(Object.keys(AB.UNITS).concat(Object.keys(AB.TOKENS), Object.keys(AB.MONSTERS)));
  SC.HAS_ART = HAS_ART;
  // Classes grow with their level: Lv2 light gear (type_2), Lv3-4 more (type_3), Lv5+ full gear (type).
  const TIERED = new Set(AB.BASES.flatMap((b) => AB.UNITS[b].classes));
  const tierOf = (lvl) => (!lvl || lvl >= 5 ? '' : lvl <= 2 ? '_2' : '_3');
  SC.img = (type, lvl) => (HAS_ART.has(type) ? ART + type + (TIERED.has(type) ? tierOf(lvl) : '') + '.webp' : null);
  SC.sprite = (type, cls, lvl) => `<div class="spr ${cls || ''}" style="${SC.img(type, lvl) ? `background-image:url(${SC.img(type, lvl)})` : ''}"></div>`;
  SC.preload = () => {
    HAS_ART.forEach((t) => { const i = new Image(); i.src = SC.img(t); });
    TIERED.forEach((t) => [2, 3].forEach((l) => { const i = new Image(); i.src = SC.img(t, l); }));
    const ids = [].concat(Object.values(AB.ITEMS), Object.values(AB.SPECIALS), Object.values(AB.EVENTS), Object.values(AB.TRAITS), Object.values(AB.ROUND_TYPES), AB.MASTERIES[5], AB.MASTERIES[6]).map((d) => d.icon);
    ids.concat(['ui_shop', 'ui_bag', 'e_mystery', 'e_evolve']).forEach((n) => { const i = new Image(); i.src = SC.iconUrl(n); });
  };
})();
