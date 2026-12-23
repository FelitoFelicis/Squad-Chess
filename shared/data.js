// Game data & tuning. Every "N" from the design is an independent value in CONFIG.
(function (root) {
  const AB = root.AB || (root.AB = {});

  AB.CONFIG = {
    SIZES: [128, 256, 512, 1024],
    MAX_HUMANS: 24,
    LENGTHS: [30, 60, 90],      // game length setting: total rounds
    DEFAULT_LENGTH: 60,
    LEAGUE_COUNT: 4,
    LEAGUE_NAMES: ['Diamond', 'Gold', 'Silver', 'Bronze'],
    CHAMP_FRACTION: 1 / 8,      // share of all players that reach the championship
    CHAMP_SHARE: [0.5, 0.25, 0.15, 0.10], // championship slots per league (higher league = more slots)
    START_GOLD: 10,
    START_UNIT: 'peasant',      // every squad starts with BOARD peasants
    MAX_LEVEL: 10,              // Lv1-6 evolve through the tree, Lv7-10 level up the Lv6 form (better gear)
    TREE_LEVEL: 6,              // last level with a new unit type
    ROUND_GOLD: 5,
    INTEREST_PER: 10, INTEREST_MAX: 3,
    WIN_GOLD: 1,
    REROLL_COST: 1,
    EVOLVE_COST: [0, 5, 9, 14, 20, 28, 32, 36, 40, 44], // price by the unit's current level (Lv1 -> Lv2 costs 5)
    SHOP_UNITS: 2,              // evolve offers (a unit type of yours + what it becomes)
    SHOP_ITEM_BANDS: [3, 2, 1], // item offers: cheap (tier below), mid (tier), expensive (tier above)
    SHOP_PERKS: 2,              // perk offers (one may be a Satchel)
    BANNER_WEIGHT: 0.15,        // banners are this much rarer than other items (shop, events); loot has none
    SHOP_POUCH_CHANCE: 0.25,    // chance that a perk offer is a Satchel (+1 item slot for a unit)
    POUCH_COST: 10,
    ITEM_SLOTS_BASE: 3,         // item slots of a Lv1 unit
    ITEM_SLOTS_PER_LVL: 2,      // extra item slots per unit level (Lv2 5, Lv3 7, ...)
    EVENT_FIRST: 7, EVENT_EVERY: 5, // global events after these rounds
    CRIT_BONUS: 0.5,            // N% extra damage on a critical hit (base)
    PTS: { pvp: 12, pvpLoss: 2, team: 10, teamLoss: 2, single: 8, singleLoss: 1, neutral: [1, 2, 3, 4] },
    DIFFICULTIES: [
      // win / lose = gold for winning / losing the neutral duel (boss rounds pay double)
      { name: 'Easy', mult: 0.7, win: 6, lose: 5, rarity: 0, color: '#5fd35f' },
      { name: 'Normal', mult: 1.0, win: 8, lose: 4, rarity: 0, color: '#ffd23f' },
      { name: 'Hard', mult: 1.4, win: 10, lose: 3, rarity: 1, color: '#ff5a5a' },
      { name: 'Nightmare', mult: 2.1, win: 12, lose: 1, rarity: 2, color: '#b46cff' },
    ],

    BATTLE_DT: 0.1, BATTLE_MAX: 60, SUDDEN_DEATH: 40,
    TIMERS: [0, 30, 60, 120, 240], // round timer options in seconds (0 = off); includes watching the replay
    DEFAULT_TIMER: 60,          // multiplayer default (singleplayer: off)
    SPARE_START: 5, SPARE_GAIN: 3, SPARE_MAX: 60, // spare time (s) used once the round timer runs out
    QUEUE_WAIT: 20,             // seconds the queue waits before filling with bots
    BOSS_ROUND: 4, BOSS_EVERY: 16,  // first boss after the opening, then every N rounds
  };
  // Game length T -> qualifying / league / final rounds. Finals: 30 -> 6, 60 -> 9, 90 -> 12.
  AB.lengthSplit = function (T) {
    T = AB.CONFIG.LENGTHS.includes(+T) ? +T : AB.CONFIG.DEFAULT_LENGTH;
    const F = 3 + T / 10, Q = Math.round((T - F) / 2);
    return { total: T, Q, L: T - F - Q, F };
  };

  // Stat display: symbol + colour
  AB.STATS = {
    hp:   { sym: 'hp', name: 'Hitpoints', color: '#ff5c5c' },
    atk:  { sym: 'atk', name: 'Attack', color: '#ffa94d' },
    arm:  { sym: 'arm', name: 'Armor', color: '#8ab4f8' },
    agi:  { sym: 'agi', name: 'Agility', color: '#69db7c' },
    crit: { sym: 'crit', name: 'Critical', color: '#da77f2' },
    critDmg: { sym: 'critdmg', name: 'Critical damage', color: '#c77dff' },
  };

  // Item rarities. Every item has one fixed rarity; higher rarities are different items with extra abilities.
  AB.RARITIES = [
    { name: 'Common', color: '#c8c8c8', cost: 3 },
    { name: 'Uncommon', color: '#6ee36e', cost: 5 },
    { name: 'Rare', color: '#4fa3ff', cost: 8 },
    { name: 'Epic', color: '#b46cff', cost: 12 },
    { name: 'Legendary', color: '#ffd23f', cost: 17 },
  ];

  // ---------- Abilities ----------
  // trigger: attackN (every n attacks), hitN (every n times attacked), timer (every s seconds), start, death,
  //   kill (it killed an enemy), crit (it landed a critical hit), dodge (it dodged), lowHp (once below 50% HP), allyDeath.
  // effect: dmg | heal | shield | buff | debuff | summon. Descriptions are written from the data (AB.abilDesc).
  const T = (every) => ({ trigger: 'timer', every }), A = (n) => ({ trigger: 'attackN', n }), H = (n) => ({ trigger: 'hitN', n });
  const S = { trigger: 'start' }, D = { trigger: 'death' };
  const K = { trigger: 'kill' }, CR = { trigger: 'crit' }, DG = { trigger: 'dodge' }, LOW = { trigger: 'lowHp' }, AD = { trigger: 'allyDeath' };
  const ab = (trig, effect) => Object.assign({}, trig, { effect });
  const dmg = (target, mult, x) => Object.assign({ type: 'dmg', target, mult }, x);
  const heal = (target, mult, hpPct) => ({ type: 'heal', target, mult, hpPct: hpPct || 0 });
  const shield = (target, x) => Object.assign({ type: 'shield', target }, x);
  const buff = (stat, pct, dur, target) => ({ type: 'buff', stat, pct, dur, target: target || 'allAllies' });
  const debuff = (stat, pct, dur, target) => ({ type: 'debuff', stat, pct, dur, target: target || 'allEnemies' });
  // Curses: named debuffs (see AB.CURSES). heal = healing received.
  AB.CURSES = { atk: { name: 'Weakness', icon: 'c_weak' }, agi: { name: 'Slow', icon: 'c_slow' }, arm: { name: 'Armor Break', icon: 'c_break' }, heal: { name: 'Hex', icon: 'c_hex' } };
  const curse = (stat, pct, dur, target) => debuff(stat, pct, dur, target || 'current');
  const summon = (token) => ({ type: 'summon', token });
  AB.ABIL = { T, A, H, S, D, ab, dmg, heal, shield, buff, debuff, summon };

  // Stat profiles at Lv1. unitSpec scales them with the unit level.
  AB.PROFILES = {
    peasant: { role: 'melee', hp: 85, atk: 8, arm: 4, agi: 42, crit: 0.04 },
    tank:    { role: 'melee', hp: 150, atk: 9, arm: 15, agi: 38, crit: 0.04 },
    bruiser: { role: 'melee', hp: 128, atk: 12, arm: 8, agi: 46, crit: 0.08 },
    blade:   { role: 'melee', hp: 98, atk: 14, arm: 6, agi: 58, crit: 0.18, critDmg: 0.8 },
    ranged:  { role: 'ranged', hp: 78, atk: 13, arm: 4, agi: 54, crit: 0.12 },
    mage:    { role: 'ranged', hp: 72, atk: 12, arm: 3, agi: 46, crit: 0.06 },
    healer:  { role: 'ranged', hp: 80, atk: 9, arm: 5, agi: 46, crit: 0.04 },
  };

  /* Unit tree. [id, name, parent, profile, tags, extra, abilities]
     Lv1 Peasant -> 4 Lv2 bases -> 3 Lv3 classes each -> 2 Lv4 each -> 2 Lv5 each -> 1 Lv6 each.
     extra: taunt, targeting ('weakest' | 'backmost'), aura ({ stat, pct } for all allies), fx (passive effects).
     Lv6 units keep their Lv5 abilities and add one (inherit). Sprite: own file, Lv6 = the Lv5 sprite with a glow. */
  const TREE = [
    ['peasant', 'Peasant', null, 'peasant', 'Melee', {}, [ab(H(4), shield('self', { flat: 8, armMult: 1 }))]],
    // ---------------- Squire: melee tank ----------------
    ['squire', 'Squire', 'peasant', 'tank', 'Melee, Tank', { taunt: true }, [ab(H(3), shield('self', { flat: 10, armMult: 2 }))]],
    ['knight', 'Knight', 'squire', 'tank', 'Melee, Tank, Protection buffs', { taunt: true }, [ab(T(5), shield('allAllies', { flat: 8, armMult: 0.8 })), ab(H(4), dmg('attacker', 1.0, { armMult: 1 }))]],
    ['paladin', 'Paladin', 'knight', 'tank', 'Melee, Tank, Healer, Protection buffs', { taunt: true }, [ab(T(5), heal('allAllies', 0.8, 0.03)), ab(D, shield('allAllies', { hpPct: 0.25 }))]],
    ['templar', 'Templar', 'paladin', 'tank', 'Melee, Tank, Healer, Protection buffs', { taunt: true }, [ab(T(4), heal('allAllies', 1.0, 0.04)), ab(S, shield('allAllies', { hpPct: 0.15 }))]],
    ['grandtemplar', 'Grand Templar', 'templar', 'tank', 'Melee, Tank, Healer, Protection buffs', { taunt: true, inherit: true }, [ab(T(10), buff('arm', 0.4, 5))]],
    ['crusader', 'Crusader', 'paladin', 'tank', 'Melee, Tank, Healer, Holy damage', { taunt: true }, [ab(H(3), dmg('attacker', 1.2, { armMult: 1 })), ab(T(6), heal('allAllies', 0.8, 0.03))]],
    ['avenger', 'Holy Avenger', 'crusader', 'tank', 'Melee, Tank, Healer, Holy damage', { taunt: true, inherit: true }, [ab(A(4), dmg('allEnemies', 0.7))]],
    ['chevalier', 'Chevalier', 'knight', 'tank', 'Melee, Tank, Protection and offensive buffs', { taunt: true }, [ab(T(6), buff('atk', 0.2, 4)), ab(H(4), shield('allAllies', { flat: 6, armMult: 0.6 }))]],
    ['commander', 'Commander', 'chevalier', 'tank', 'Melee, Tank, Protection and offensive buffs', { taunt: true }, [ab(T(5), buff('atk', 0.25, 4)), ab(S, shield('allAllies', { hpPct: 0.12 }))]],
    ['marshal', 'Marshal', 'commander', 'tank', 'Melee, Tank, Protection and offensive buffs', { taunt: true, inherit: true }, [ab(T(9), buff('agi', 0.3, 4))]],
    ['dragoon', 'Dragoon', 'chevalier', 'bruiser', 'Melee, Tank, Dive, Offensive buffs', {}, [ab(S, dmg('backmost', 1.8)), ab(A(3), dmg('current', 1.3, { splash: 0.5 })), ab(T(7), buff('atk', 0.2, 4))]],
    ['dragonknight', 'Dragon Knight', 'dragoon', 'bruiser', 'Melee, Tank, Dive, Fire', { inherit: true }, [ab(T(6), dmg('frontRow', 1.0, { burn: 0.4 }))]],
    ['barbarian', 'Barbarian', 'squire', 'bruiser', 'Melee, Tank/Damage, Heals from damage', { fx: { lifesteal: 0.1 } }, [ab(A(3), dmg('current', 1.2, { splash: 0.5 }))]],
    ['berserker', 'Berserker', 'barbarian', 'bruiser', 'Melee, Tank/Damage, Stacking self buffs', { fx: { lifesteal: 0.08 } }, [ab(H(2), buff('atk', 0.08, 99, 'self')), ab(A(3), dmg('current', 1.2, { splash: 0.6 }))]],
    ['chieftain', 'Chieftain', 'berserker', 'bruiser', 'Melee, Tank/Damage, Stacking self buffs', { fx: { lifesteal: 0.1 } }, [ab(A(2), buff('atk', 0.07, 99, 'self')), ab(H(3), buff('agi', 0.06, 99, 'self'))]],
    ['warchief', 'Warchief', 'chieftain', 'bruiser', 'Melee, Tank/Damage, Stacking buffs, War cry', { fx: { lifesteal: 0.1 }, inherit: true }, [ab(T(8), buff('atk', 0.2, 4))]],
    ['bloodreaver', 'Bloodreaver', 'berserker', 'bruiser', 'Melee, Damage, Heavy life steal', { fx: { lifesteal: 0.18 } }, [ab(A(3), dmg('current', 1.5, { splash: 0.5 })), ab(H(2), buff('atk', 0.06, 99, 'self'))]],
    ['bloodking', 'Blood King', 'bloodreaver', 'bruiser', 'Melee, Damage, Heavy life steal', { fx: { lifesteal: 0.18 }, inherit: true }, [ab(T(6), dmg('allEnemies', 0.7))]],
    ['shaman', 'Shaman', 'barbarian', 'bruiser', 'Melee, Tank/Damage, Offensive buffs, Spells', { fx: { lifesteal: 0.06 } }, [ab(T(5), buff('atk', 0.2, 4)), ab(A(3), dmg('random', 1.2, { bounce: 2 }))]],
    ['stormshaman', 'Storm Shaman', 'shaman', 'bruiser', 'Melee, Tank/Damage, Lightning, Buffs', { fx: { lifesteal: 0.06 } }, [ab(A(3), dmg('random', 1.3, { bounce: 3 })), ab(T(6), buff('agi', 0.25, 4))]],
    ['thunderlord', 'Thunder Lord', 'stormshaman', 'bruiser', 'Melee, Tank/Damage, Lightning, Buffs', { fx: { lifesteal: 0.06 }, inherit: true }, [ab(T(8), dmg('allEnemies', 0.9))]],
    ['spiritwalker', 'Spirit Walker', 'shaman', 'bruiser', 'Melee, Tank/Damage, Spirits, Buffs, Heals', { fx: { lifesteal: 0.06 } }, [ab(T(5), buff('atk', 0.25, 5)), ab(T(6), heal('allAllies', 0.6, 0.03)), ab(S, summon('ghostwolf'))]],
    ['spiritking', 'Spirit King', 'spiritwalker', 'bruiser', 'Melee, Tank/Damage, Spirits, Buffs, Heals', { fx: { lifesteal: 0.06 }, inherit: true }, [ab(T(7), summon('ghostwolf'))]],
    ['rogue', 'Rogue', 'squire', 'blade', 'Melee, Damage', { fx: { dodge: 0.08 } }, [ab(A(3), dmg('current', 1.6))]],
    ['assassin', 'Assassin', 'rogue', 'blade', 'Melee, Damage, Dives the back row', { targeting: 'backmost', fx: { crit: 0.08 } }, [ab(S, dmg('backmost', 1.6)), ab(A(3), dmg('current', 1.5))]],
    ['shadowblade', 'Shadowblade', 'assassin', 'blade', 'Melee, Damage, Dive, Poison', { targeting: 'backmost', fx: { dodge: 0.1 } }, [ab(S, dmg('backmost', 2.0)), ab(A(3), dmg('current', 1.4, { poison: 0.4 }))]],
    ['shadowlord', 'Shadow Lord', 'shadowblade', 'blade', 'Melee, Damage, Dive, Poison', { targeting: 'backmost', fx: { dodge: 0.1 }, inherit: true }, [ab(A(5), dmg('weakest', 2.5))]],
    ['nightstalker', 'Nightstalker', 'assassin', 'blade', 'Melee, Damage, Finishes the weakest', { targeting: 'weakest', fx: { execute: 0.5 } }, [ab(A(4), dmg('weakest', 2.0))]],
    ['nightreaper', 'Night Reaper', 'nightstalker', 'blade', 'Melee, Damage, Finishes the weakest', { targeting: 'weakest', fx: { execute: 0.5 }, inherit: true }, [ab(T(7), dmg('weakest', 3.0))]],
    ['duelist', 'Duelist', 'rogue', 'blade', 'Melee, Damage, Dodge, Counter attacks', { fx: { dodge: 0.15 } }, [ab(H(2), dmg('attacker', 1.0))]],
    ['swordmaster', 'Swordmaster', 'duelist', 'blade', 'Melee, Damage, Dodge, Counter attacks', { fx: { dodge: 0.15, crit: 0.1 } }, [ab(H(2), dmg('attacker', 1.2)), ab(A(4), dmg('frontRow', 1.0))]],
    ['swordsaint', 'Sword Saint', 'swordmaster', 'blade', 'Melee, Damage, Dodge, Counter attacks', { fx: { dodge: 0.15, crit: 0.1 }, inherit: true }, [ab(A(6), dmg('allEnemies', 0.9))]],
    ['swashbuckler', 'Swashbuckler', 'duelist', 'blade', 'Melee, Damage, Fast, Dodge', { fx: { dodge: 0.2, quick: 0.5 } }, [ab(A(2), dmg('current', 0.9, { bounce: 1 })), ab(S, dmg('random', 1.5))]],
    ['corsairking', 'Corsair King', 'swashbuckler', 'blade', 'Melee, Damage, Fast, Dodge', { fx: { dodge: 0.2, quick: 0.5 }, inherit: true }, [ab(T(5), dmg('random3', 1.2))]],
    // ---------------- Archer: ranged, targeted attacks ----------------
    ['archer', 'Archer', 'peasant', 'ranged', 'Ranged, Targeted attacks', {}, [ab(A(3), dmg('weakest', 1.4))]],
    ['ranger', 'Ranger', 'archer', 'ranged', 'Ranged, Pets', {}, [ab(S, summon('hawk')), ab(A(5), summon('hawk'))]],
    ['beastmaster', 'Beastmaster', 'ranger', 'ranged', 'Ranged, Pets, Offensive buffs', {}, [ab(S, summon('packwolf')), ab(A(4), summon('packwolf')), ab(T(6), buff('atk', 0.2, 4))]],
    ['packleader', 'Packleader', 'beastmaster', 'ranged', 'Ranged, Pets, Offensive buffs', {}, [ab(S, summon('packwolf')), ab(T(5), summon('packwolf')), ab(T(6), buff('atk', 0.25, 4))]],
    ['alpha', 'Alpha', 'packleader', 'ranged', 'Ranged, Pets, Offensive buffs', { inherit: true }, [ab(T(8), buff('agi', 0.3, 4))]],
    ['falconer', 'Falconer', 'beastmaster', 'ranged', 'Ranged, Birds, Targeted attacks', {}, [ab(S, summon('hawk')), ab(A(3), summon('hawk')), ab(A(4), dmg('backmost', 1.6))]],
    ['skylord', 'Sky Lord', 'falconer', 'ranged', 'Ranged, Birds, Targeted attacks', { inherit: true }, [ab(T(6), dmg('random3', 1.2))]],
    ['warden', 'Warden', 'ranger', 'ranged', 'Ranged, Armored, Roots enemies', { fx: { hpPct: 0.2, arm: 5 } }, [ab(T(5), debuff('agi', 0.3, 3)), ab(A(4), dmg('current', 1.4))]],
    ['grovekeeper', 'Grove Keeper', 'warden', 'ranged', 'Ranged, Armored, Roots, Heals', { fx: { hpPct: 0.2, arm: 5 } }, [ab(T(5), heal('allAllies', 0.7, 0.03)), ab(T(6), debuff('agi', 0.3, 3))]],
    ['forestlord', 'Forest Lord', 'grovekeeper', 'ranged', 'Ranged, Armored, Roots, Heals', { fx: { hpPct: 0.2, arm: 5 }, inherit: true }, [ab(S, summon('treant'))]],
    ['thornwarden', 'Thornwarden', 'warden', 'ranged', 'Ranged, Armored, Thorns, Poison', { fx: { hpPct: 0.2, arm: 5, thorns: 0.25 } }, [ab(T(5), debuff('agi', 0.35, 3)), ab(A(3), dmg('current', 1.3, { poison: 0.3 }))]],
    ['thornking', 'Thorn King', 'thornwarden', 'ranged', 'Ranged, Armored, Thorns, Poison', { fx: { hpPct: 0.2, arm: 5, thorns: 0.25 }, inherit: true }, [ab(T(7), dmg('allEnemies', 0.8, { poison: 0.3 }))]],
    ['marksman', 'Marksman', 'archer', 'ranged', 'Ranged, Critical hits, Pierce', { fx: { armorPen: 10, crit: 0.06 } }, [ab(A(3), dmg('weakest', 1.8))]],
    ['sniper', 'Sniper', 'marksman', 'ranged', 'Ranged, Headshots the weakest', { targeting: 'weakest', fx: { crit: 0.1, critDmg: 0.3, armorPen: 10 } }, [ab(A(3), dmg('weakest', 2.0))]],
    ['deadeye', 'Deadeye', 'sniper', 'ranged', 'Ranged, Headshots the weakest', { targeting: 'weakest', fx: { crit: 0.15, critDmg: 0.5, armorPen: 10 } }, [ab(A(3), dmg('weakest', 2.4))]],
    ['eagleeye', 'Eagle Eye', 'deadeye', 'ranged', 'Ranged, Headshots the weakest', { targeting: 'weakest', fx: { crit: 0.15, critDmg: 0.5, armorPen: 10 }, inherit: true }, [ab(S, dmg('weakest', 3.0))]],
    ['hawkeye', 'Hawkeye', 'sniper', 'ranged', 'Ranged, Rapid shots', { fx: { crit: 0.1, armorPen: 10 } }, [ab(A(2), dmg('random', 1.4)), ab(A(5), dmg('random3', 1.3))]],
    ['arrowsaint', 'Arrow Saint', 'hawkeye', 'ranged', 'Ranged, Rapid shots, Arrow rain', { fx: { crit: 0.1, armorPen: 10 }, inherit: true }, [ab(T(6), dmg('allEnemies', 0.9))]],
    ['arbalest', 'Arbalest', 'marksman', 'ranged', 'Ranged, Heavy bolts, Big pierce', { fx: { armorPen: 20 } }, [ab(A(3), dmg('current', 1.8))]],
    ['siegearcher', 'Siege Archer', 'arbalest', 'ranged', 'Ranged, Heavy bolts, Splash', { fx: { armorPen: 25 } }, [ab(A(3), dmg('current', 2.0, { splash: 0.5 }))]],
    ['siegelord', 'Siege Lord', 'siegearcher', 'ranged', 'Ranged, Heavy bolts, Splash', { fx: { armorPen: 25 }, inherit: true }, [ab(T(7), dmg('frontRow', 1.5))]],
    ['boltmaster', 'Bolt Master', 'arbalest', 'ranged', 'Ranged, Repeating bolts', { fx: { armorPen: 20, quick: 0.5 } }, [ab(A(2), dmg('current', 1.4, { bounce: 1 }))]],
    ['ballistalord', 'Ballista Lord', 'boltmaster', 'ranged', 'Ranged, Repeating bolts', { fx: { armorPen: 20, quick: 0.5 }, inherit: true }, [ab(S, dmg('random3', 1.6))]],
    ['trapper', 'Trapper', 'archer', 'ranged', 'Ranged, Poison, Traps', { fx: { poisonOnHit: 0.2 } }, [ab(T(5), debuff('arm', 0.3, 4, 'random3'))]],
    ['venomist', 'Venomist', 'trapper', 'ranged', 'Ranged, Strong poison', { fx: { poisonOnHit: 0.35 } }, [ab(A(3), dmg('current', 0.8, { poison: 0.5 }))]],
    ['plaguebringer', 'Plaguebringer', 'venomist', 'ranged', 'Ranged, Poison clouds', { fx: { poisonOnHit: 0.4 } }, [ab(T(5), dmg('allEnemies', 0.4, { poison: 0.4 }))]],
    ['plaguelord', 'Plague Lord', 'plaguebringer', 'ranged', 'Ranged, Poison clouds, Weakens', { fx: { poisonOnHit: 0.4 }, inherit: true }, [ab(T(7), debuff('atk', 0.3, 4))]],
    ['viper', 'Viper', 'venomist', 'ranged', 'Ranged, Poison, Finishes the weakest', { targeting: 'weakest', fx: { poisonOnHit: 0.4, execute: 0.4 } }, [ab(A(2), dmg('weakest', 1.0, { poison: 0.5 }))]],
    ['serpentking', 'Serpent King', 'viper', 'ranged', 'Ranged, Poison, Finishes the weakest', { targeting: 'weakest', fx: { poisonOnHit: 0.4, execute: 0.4 }, inherit: true }, [ab(S, summon('serpent'))]],
    ['saboteur', 'Saboteur', 'trapper', 'ranged', 'Ranged, Bombs, Area damage', {}, [ab(T(5), dmg('random', 1.4, { splash: 0.7, burn: 0.3 }))]],
    ['bombardier', 'Bombardier', 'saboteur', 'ranged', 'Ranged, Bombs, Area damage', {}, [ab(T(4), dmg('random', 1.6, { splash: 0.8, burn: 0.3 }))]],
    ['grandbombardier', 'Grand Bombardier', 'bombardier', 'ranged', 'Ranged, Bombs, Area damage', { inherit: true }, [ab(T(8), dmg('allEnemies', 1.0))]],
    ['demolisher', 'Demolisher', 'saboteur', 'ranged', 'Ranged, Breaks armor', { fx: { armorPen: 15 } }, [ab(T(5), dmg('frontRow', 1.4)), ab(T(6), debuff('arm', 0.4, 4))]],
    ['siegebreaker', 'Siegebreaker', 'demolisher', 'ranged', 'Ranged, Breaks armor', { fx: { armorPen: 15 }, inherit: true }, [ab(S, dmg('frontRow', 1.6))]],
    // ---------------- Apprentice: ranged mage, area damage ----------------
    ['apprentice', 'Apprentice', 'peasant', 'mage', 'Ranged mage, Area damage', {}, [ab(T(4), dmg('random', 1.2, { splash: 0.4 }))]],
    ['pyromancer', 'Pyromancer', 'apprentice', 'mage', 'Ranged mage, Fire, Burn', { fx: { burnOnHit: 0.2 } }, [ab(T(4), dmg('random', 1.5, { splash: 0.5, burn: 0.4 }))]],
    ['flamecaller', 'Flamecaller', 'pyromancer', 'mage', 'Ranged mage, Fire, Burn', { fx: { burnOnHit: 0.25 } }, [ab(T(4), dmg('random', 1.6, { splash: 0.6, burn: 0.5 }))]],
    ['infernomage', 'Inferno Mage', 'flamecaller', 'mage', 'Ranged mage, Fire waves', { fx: { burnOnHit: 0.25 } }, [ab(T(4), dmg('allEnemies', 0.7, { burn: 0.4 })), ab(T(5), dmg('random', 1.8, { splash: 0.6 }))]],
    ['infernolord', 'Inferno Lord', 'infernomage', 'mage', 'Ranged mage, Fire waves', { fx: { burnOnHit: 0.25 }, inherit: true }, [ab(T(9), dmg('allEnemies', 1.2, { burn: 0.6 }))]],
    ['phoenixmage', 'Phoenix Mage', 'flamecaller', 'mage', 'Ranged mage, Fire, Rises again', { fx: { burnOnHit: 0.25, revive: 0.4 } }, [ab(T(4), dmg('random', 1.6, { splash: 0.6, burn: 0.5 })), ab(D, dmg('allEnemies', 1.2, { burn: 0.5 }))]],
    ['phoenixlord', 'Phoenix Lord', 'phoenixmage', 'mage', 'Ranged mage, Fire, Rises again, Heals', { fx: { burnOnHit: 0.25, revive: 0.4 }, inherit: true }, [ab(T(8), heal('allAllies', 0.8, 0.04))]],
    ['magmancer', 'Magmancer', 'pyromancer', 'mage', 'Ranged mage, Lava, Sturdy', { fx: { hpPct: 0.25 } }, [ab(T(5), dmg('frontRow', 1.3, { burn: 0.4 })), ab(H(4), shield('self', { hpPct: 0.1 }))]],
    ['volcanist', 'Volcanist', 'magmancer', 'mage', 'Ranged mage, Lava, Sturdy', { fx: { hpPct: 0.25 } }, [ab(T(5), dmg('frontRow', 1.5, { burn: 0.5 })), ab(T(7), dmg('allEnemies', 0.8))]],
    ['volcanolord', 'Volcano Lord', 'volcanist', 'mage', 'Ranged mage, Lava, Sturdy', { fx: { hpPct: 0.25 }, inherit: true }, [ab(S, dmg('allEnemies', 1.0, { burn: 0.4 }))]],
    ['meteormage', 'Meteor Mage', 'magmancer', 'mage', 'Ranged mage, Meteors', { fx: { hpPct: 0.15 } }, [ab(T(6), dmg('random', 3.0, { splash: 0.8 }))]],
    ['starfall', 'Starfall Mage', 'meteormage', 'mage', 'Ranged mage, Meteors', { fx: { hpPct: 0.15 }, inherit: true }, [ab(T(9), dmg('allEnemies', 1.5))]],
    ['stormcaller', 'Stormcaller', 'apprentice', 'mage', 'Ranged mage, Chain lightning', {}, [ab(A(3), dmg('random', 1.1, { bounce: 3 }))]],
    ['thundermage', 'Thunder Mage', 'stormcaller', 'mage', 'Ranged mage, Chain lightning', { fx: { quick: 0.4 } }, [ab(A(3), dmg('random', 1.2, { bounce: 4 }))]],
    ['tempest', 'Tempest', 'thundermage', 'mage', 'Ranged mage, Lightning, Slows', { fx: { quick: 0.4 } }, [ab(A(2), dmg('random', 1.1, { bounce: 3 })), ab(T(6), debuff('agi', 0.25, 3))]],
    ['tempestlord', 'Tempest Lord', 'tempest', 'mage', 'Ranged mage, Lightning, Slows', { fx: { quick: 0.4 }, inherit: true }, [ab(T(8), dmg('allEnemies', 1.1))]],
    ['arcmage', 'Arc Mage', 'thundermage', 'mage', 'Ranged mage, Long lightning chains', { fx: { quick: 0.4, crit: 0.1 } }, [ab(A(3), dmg('random', 1.5, { bounce: 5 }))]],
    ['stormarchon', 'Storm Archon', 'arcmage', 'mage', 'Ranged mage, Long lightning chains', { fx: { quick: 0.4, crit: 0.1 }, inherit: true }, [ab(S, dmg('allEnemies', 0.9))]],
    ['frostmage', 'Frost Mage', 'stormcaller', 'mage', 'Ranged mage, Ice, Slows', {}, [ab(T(5), dmg('random', 1.2, { splash: 0.5 })), ab(T(6), debuff('agi', 0.3, 3))]],
    ['cryomancer', 'Cryomancer', 'frostmage', 'mage', 'Ranged mage, Ice, Slows', {}, [ab(T(4), dmg('random', 1.4, { splash: 0.6 })), ab(T(5), debuff('agi', 0.35, 3))]],
    ['frostarchon', 'Frost Archon', 'cryomancer', 'mage', 'Ranged mage, Ice, Slows, Ice shields', { inherit: true }, [ab(T(8), shield('allAllies', { hpPct: 0.15 }))]],
    ['blizzardmage', 'Blizzard Mage', 'frostmage', 'mage', 'Ranged mage, Snowstorms, Weakens', {}, [ab(T(5), dmg('allEnemies', 0.7)), ab(T(6), debuff('atk', 0.2, 4))]],
    ['winterlord', 'Winter Lord', 'blizzardmage', 'mage', 'Ranged mage, Snowstorms, Weakens', { inherit: true }, [ab(T(9), dmg('allEnemies', 1.3))]],
    ['necromancer', 'Necromancer', 'apprentice', 'mage', 'Ranged mage, Undead, Poison', {}, [ab(A(4), summon('skeleton')), ab(T(6), dmg('allEnemies', 0.4, { poison: 0.25 }))]],
    ['bonecaller', 'Bonecaller', 'necromancer', 'mage', 'Ranged mage, Undead army', {}, [ab(S, summon('skeleton')), ab(A(3), summon('skeleton'))]],
    ['bonelord', 'Bone Lord', 'bonecaller', 'mage', 'Ranged mage, Undead army, Buffs', {}, [ab(S, summon('skeleton')), ab(T(4), summon('skeleton')), ab(T(6), buff('atk', 0.2, 4))]],
    ['lichking', 'Lich King', 'bonelord', 'mage', 'Ranged mage, Undead army, Buffs', { inherit: true }, [ab(T(8), dmg('allEnemies', 1.0))]],
    ['gravelord', 'Grave Lord', 'bonecaller', 'mage', 'Ranged mage, Undead, Life steal', { fx: { lifesteal: 0.15 } }, [ab(S, summon('skeleton')), ab(A(3), dmg('current', 1.4, { poison: 0.4 }))]],
    ['deathlord', 'Death Lord', 'gravelord', 'mage', 'Ranged mage, Undead, Life steal', { fx: { lifesteal: 0.15 }, inherit: true }, [ab(T(7), summon('skeleton'))]],
    ['plaguedoctor', 'Plague Doctor', 'necromancer', 'mage', 'Ranged mage, Poison clouds, Heals', {}, [ab(T(5), dmg('allEnemies', 0.4, { poison: 0.35 })), ab(T(7), heal('allAllies', 0.5, 0.02))]],
    ['pestilence', 'Pestilence', 'plaguedoctor', 'mage', 'Ranged mage, Poison clouds, Breaks armor', {}, [ab(T(4), dmg('allEnemies', 0.4, { poison: 0.4 })), ab(T(7), debuff('arm', 0.3, 4))]],
    ['rotking', 'Rot King', 'pestilence', 'mage', 'Ranged mage, Poison clouds, Breaks armor', { inherit: true }, [ab(T(9), dmg('allEnemies', 1.0, { poison: 0.5 }))]],
    ['soulreaper', 'Soul Reaper', 'plaguedoctor', 'mage', 'Ranged mage, Life steal, Heals', { fx: { lifesteal: 0.2 } }, [ab(A(3), dmg('weakest', 1.6)), ab(T(6), heal('allAllies', 0.6, 0.02))]],
    ['soullord', 'Soul Lord', 'soulreaper', 'mage', 'Ranged mage, Life steal, Heals', { fx: { lifesteal: 0.2 }, inherit: true }, [ab(T(7), dmg('weakest', 2.5))]],
    // ---------------- Acolyte: ranged healer ----------------
    ['acolyte', 'Acolyte', 'peasant', 'healer', 'Ranged, Healer', {}, [ab(T(3.5), heal('lowestAlly', 1.8, 0.04))]],
    ['cleric', 'Cleric', 'acolyte', 'healer', 'Ranged, Healer, Shields', {}, [ab(T(3), heal('lowestAlly', 2.0, 0.05)), ab(S, shield('allAllies', { hpPct: 0.1 }))]],
    ['priest', 'Priest', 'cleric', 'healer', 'Ranged, Healer, Group heals', {}, [ab(T(3), heal('lowestAlly', 2.2, 0.05)), ab(T(6), heal('allAllies', 0.6, 0.03))]],
    ['highpriest', 'High Priest', 'priest', 'healer', 'Ranged, Healer, Group heals', {}, [ab(T(3), heal('lowestAlly', 2.4, 0.06)), ab(T(5), heal('allAllies', 0.8, 0.03))]],
    ['saint', 'Saint', 'highpriest', 'healer', 'Ranged, Healer, Group heals, Shields', { inherit: true }, [ab(T(9), shield('allAllies', { hpPct: 0.2 }))]],
    ['oracle', 'Oracle', 'priest', 'healer', 'Ranged, Healer, Foresight buffs', {}, [ab(T(4), heal('allAllies', 0.7, 0.03)), ab(S, buff('agi', 0.2, 99))]],
    ['prophet', 'Prophet', 'oracle', 'healer', 'Ranged, Healer, Foresight buffs', { inherit: true }, [ab(T(8), buff('atk', 0.3, 5))]],
    ['monk', 'Monk', 'cleric', 'bruiser', 'Melee, Self heals, Dodge', { fx: { dodge: 0.1 } }, [ab(A(3), dmg('current', 1.3)), ab(A(3), heal('self', 1.0, 0.04))]],
    ['grandmaster', 'Grandmaster', 'monk', 'bruiser', 'Melee, Self heals, Dodge', { fx: { dodge: 0.15 } }, [ab(A(2), dmg('current', 1.2)), ab(H(3), heal('self', 1.0, 0.05))]],
    ['zenmaster', 'Zen Master', 'grandmaster', 'bruiser', 'Melee, Heals, Dodge', { fx: { dodge: 0.15 }, inherit: true }, [ab(T(7), heal('allAllies', 0.8, 0.04))]],
    ['ironfist', 'Iron Fist', 'monk', 'bruiser', 'Melee, Tank, Shields', { fx: { arm: 8 } }, [ab(A(3), dmg('current', 1.6, { splash: 0.5 })), ab(H(3), shield('self', { flat: 10, armMult: 2 }))]],
    ['diamondfist', 'Diamond Fist', 'ironfist', 'bruiser', 'Melee, Tank, Shields', { fx: { arm: 8 }, inherit: true }, [ab(T(6), dmg('frontRow', 1.4))]],
    ['druid', 'Druid', 'acolyte', 'healer', 'Ranged, Healer, Nature', {}, [ab(T(4), heal('allAllies', 0.5, 0.03)), ab(A(4), debuff('agi', 0.2, 3, 'current'))]],
    ['wildshaper', 'Wildshaper', 'druid', 'tank', 'Melee, Tank, Bear form, Self heals', { taunt: true }, [ab(T(4), heal('self', 0, 0.06)), ab(A(3), dmg('current', 1.3, { splash: 0.4 }))]],
    ['ursinewarden', 'Ursine Warden', 'wildshaper', 'tank', 'Melee, Tank, Bear form, Self heals', { taunt: true }, [ab(H(3), shield('self', { hpPct: 0.08 })), ab(T(4), heal('self', 0, 0.06)), ab(A(3), dmg('current', 1.3, { splash: 0.5 }))]],
    ['greatbear', 'Great Bear', 'ursinewarden', 'tank', 'Melee, Tank, Bear form, Protection buffs', { taunt: true, inherit: true }, [ab(T(8), buff('arm', 0.4, 4))]],
    ['moonclaw', 'Moonclaw', 'wildshaper', 'bruiser', 'Melee, Wolf form, Life steal', { fx: { lifesteal: 0.15 } }, [ab(A(2), dmg('current', 1.2)), ab(S, summon('packwolf'))]],
    ['moonlord', 'Moon Lord', 'moonclaw', 'bruiser', 'Melee, Wolf form, Life steal, Pack', { fx: { lifesteal: 0.15 }, inherit: true }, [ab(T(6), summon('packwolf'))]],
    ['lifebinder', 'Lifebinder', 'druid', 'healer', 'Ranged, Healer, Shields', {}, [ab(T(4), heal('allAllies', 0.6, 0.03)), ab(T(6), shield('allAllies', { hpPct: 0.08 }))]],
    ['groveelder', 'Grove Elder', 'lifebinder', 'healer', 'Ranged, Healer, Protection buffs', {}, [ab(T(3.5), heal('allAllies', 0.7, 0.03)), ab(T(6), buff('arm', 0.3, 4))]],
    ['ancientelder', 'Ancient Elder', 'groveelder', 'healer', 'Ranged, Healer, Protection buffs', { inherit: true }, [ab(T(9), heal('allAllies', 1.2, 0.06))]],
    ['thornweaver', 'Thornweaver', 'lifebinder', 'healer', 'Ranged, Healer, Poison vines', {}, [ab(T(4), heal('allAllies', 0.6, 0.02)), ab(T(5), dmg('allEnemies', 0.4, { poison: 0.3 }))]],
    ['thornelder', 'Thorn Elder', 'thornweaver', 'healer', 'Ranged, Healer, Poison vines, Shields', { inherit: true }, [ab(T(8), shield('allAllies', { hpPct: 0.15 }))]],
    ['bard', 'Bard', 'acolyte', 'healer', 'Ranged, Support, Buffs', { aura: { stat: 'agi', pct: 0.1 } }, [ab(T(6), buff('atk', 0.15, 4)), ab(T(5), heal('lowestAlly', 1.2, 0.03))]],
    ['minstrel', 'Minstrel', 'bard', 'healer', 'Ranged, Support, Buffs, Heals', { aura: { stat: 'agi', pct: 0.12 } }, [ab(T(5), buff('atk', 0.2, 4)), ab(T(5), heal('allAllies', 0.4, 0.02))]],
    ['troubadour', 'Troubadour', 'minstrel', 'healer', 'Ranged, Support, Buffs, Heals', { aura: { stat: 'agi', pct: 0.15 } }, [ab(T(4), buff('atk', 0.25, 4)), ab(T(6), heal('allAllies', 0.6, 0.03))]],
    ['maestro', 'Maestro', 'troubadour', 'healer', 'Ranged, Support, Buffs, Heals', { aura: { stat: 'agi', pct: 0.15 }, inherit: true }, [ab(T(8), buff('agi', 0.4, 4))]],
    ['enchanter', 'Enchanter', 'minstrel', 'healer', 'Ranged, Support, Weakens enemies', { aura: { stat: 'agi', pct: 0.1 } }, [ab(T(5), debuff('atk', 0.3, 4)), ab(T(6), debuff('agi', 0.3, 3))]],
    ['archenchanter', 'Archenchanter', 'enchanter', 'healer', 'Ranged, Support, Weakens enemies', { aura: { stat: 'agi', pct: 0.1 }, inherit: true }, [ab(T(9), debuff('arm', 0.5, 4))]],
    ['skald', 'Skald', 'bard', 'bruiser', 'Melee, Support, Offensive buffs', { aura: { stat: 'atk', pct: 0.1 } }, [ab(T(5), buff('atk', 0.25, 4)), ab(A(3), dmg('current', 1.3))]],
    ['warchanter', 'War Chanter', 'skald', 'bruiser', 'Melee, Support, Offensive buffs', { aura: { stat: 'atk', pct: 0.15 } }, [ab(T(5), buff('agi', 0.2, 5)), ab(T(6), buff('atk', 0.3, 4))]],
    ['warsinger', 'Warsinger', 'warchanter', 'bruiser', 'Melee, Support, Offensive buffs, Shields', { aura: { stat: 'atk', pct: 0.15 }, inherit: true }, [ab(S, shield('allAllies', { hpPct: 0.15 }))]],
    ['runecaster', 'Runecaster', 'skald', 'bruiser', 'Melee, Support, Rune shields, Lightning', { aura: { stat: 'arm', pct: 0.15 } }, [ab(T(5), shield('allAllies', { hpPct: 0.1 })), ab(A(3), dmg('random', 1.4, { bounce: 2 }))]],
    ['runelord', 'Runelord', 'runecaster', 'bruiser', 'Melee, Support, Rune shields, Lightning', { aura: { stat: 'arm', pct: 0.15 }, inherit: true }, [ab(T(8), dmg('allEnemies', 1.0))]],
  ];
  // Projectile sprite of ranged attacks by base line (melee units lunge instead).
  const PROJ = { archer: 'fx_arrow', apprentice: 'fx_arcane', acolyte: 'fx_holy', pyromancer: 'fx_fire', stormcaller: 'fx_bolt', necromancer: 'fx_skull', trapper: 'fx_poison', druid: 'fx_heal' };

  AB.UNITS = {};
  for (const [id, name, parent, prof, tags, x, abilities] of TREE) {
    const P = AB.PROFILES[prof], par = parent && AB.UNITS[parent];
    const lvl = par ? par.lvl + 1 : 1;
    const u = Object.assign({}, P, { name, parent, lvl, tags, next: [], abilities }, x);
    u.line = lvl === 1 ? null : lvl === 2 ? id : par.line;
    u.cls = lvl <= 2 ? null : lvl === 3 ? id : par.cls; // Lv3 class the unit came from (projectile, sprite family)
    if (x.inherit) u.abilities = par.abilities.concat(abilities);
    if (lvl === 6) { u.spr = parent; u.glow = true; }
    u.proj = P.role === 'ranged' ? (PROJ[u.cls] || PROJ[u.line] || 'fx_arcane') : null;
    if (par) par.next.push(id);
    AB.UNITS[id] = u;
  }
  AB.BASES = AB.UNITS.peasant.next.slice(); // the four Lv2 lines

  // Squad synergies: units of the same line (Lv2+) boost each other at 2 and 4 units.
  AB.SYNERGIES = {
    squire:     { name: 'Guards', 2: { arm: 5 }, 4: { arm: 12, hpPct: 0.12 } },
    archer:     { name: 'Marksmen', 2: { crit: 0.05 }, 4: { crit: 0.12, critDmg: 0.25 } },
    apprentice: { name: 'Arcanists', 2: { abilityPct: 0.15 }, 4: { abilityPct: 0.35 } },
    acolyte:    { name: 'Faithful', 2: { hpPct: 0.08 }, 4: { hpPct: 0.15, startShield: 0.1 } },
  };

  AB.TOKENS = {
    skeleton:  { name: 'Skeleton', role: 'melee', hp: 45, atk: 8, arm: 4, agi: 50, crit: 0.05, abilities: [] },
    hawk:      { name: 'Hawk', role: 'melee', targeting: 'backmost', hp: 30, atk: 9, arm: 0, agi: 70, crit: 0.15, abilities: [] },
    packwolf:  { name: 'Wolf', role: 'melee', hp: 55, atk: 9, arm: 3, agi: 58, crit: 0.1, abilities: [] },
    ghostwolf: { name: 'Spirit Wolf', role: 'melee', hp: 50, atk: 10, arm: 2, agi: 62, crit: 0.12, abilities: [] },
    treant:    { name: 'Treant', role: 'melee', hp: 120, atk: 6, arm: 10, agi: 35, crit: 0.02, abilities: [] },
    serpent:   { name: 'Serpent', role: 'melee', hp: 50, atk: 8, arm: 2, agi: 55, crit: 0.05, poisonOnHit: 0.4, abilities: [] },
  };

  AB.MONSTERS = {
    slime:  { name: 'Slime', role: 'melee', hp: 90, atk: 8, arm: 2, agi: 40, crit: 0.02, abilities: [], minRound: 0 },
    goblin: { name: 'Goblin', role: 'melee', hp: 70, atk: 11, arm: 4, agi: 55, crit: 0.1, abilities: [], minRound: 0 },
    wolf:   { name: 'Dire Wolf', role: 'melee', targeting: 'weakest', hp: 80, atk: 12, arm: 3, agi: 60, crit: 0.12, abilities: [], minRound: 3 },
    spider: { name: 'Spider', role: 'ranged', hp: 60, atk: 9, arm: 2, agi: 52, crit: 0.05, poisonOnHit: 0.5, abilities: [], minRound: 5 },
    orc:    { name: 'Orc', role: 'melee', hp: 140, atk: 14, arm: 10, agi: 42, crit: 0.08,
      abilities: [{ trigger: 'attackN', n: 3, effect: { type: 'dmg', mult: 1.2, target: 'current', splash: 0.5 } }], minRound: 8 },
    wraith: { name: 'Wraith', role: 'ranged', targeting: 'backmost', hp: 75, atk: 13, arm: 6, agi: 55, crit: 0.1, abilities: [], minRound: 12 },
    troll:  { name: 'Troll', role: 'melee', hp: 220, atk: 13, arm: 8, agi: 35, crit: 0.05,
      abilities: [{ trigger: 'timer', every: 3, effect: { type: 'heal', hpPct: 0.06, mult: 0, target: 'self' } }], minRound: 16 },
    lich:   { name: 'Lich', role: 'ranged', hp: 100, atk: 14, arm: 6, agi: 48, crit: 0.08,
      abilities: [{ trigger: 'timer', every: 4, effect: { type: 'dmg', mult: 0.7, target: 'allEnemies', poison: 0.25 } }], minRound: 24 },
    hydra:  { name: 'Hydra', role: 'melee', hp: 200, atk: 12, arm: 10, agi: 50, crit: 0.08,
      abilities: [{ trigger: 'attackN', n: 2, effect: { type: 'dmg', mult: 0.8, target: 'current', bounce: 2 } }], minRound: 32 },
    ogre:   { name: 'Ogre Warlord', role: 'melee', boss: true, hp: 420, atk: 19, arm: 16, agi: 38, crit: 0.1,
      abilities: [{ trigger: 'attackN', n: 3, effect: { type: 'dmg', mult: 0.9, target: 'frontRow' } }, { trigger: 'timer', every: 6, effect: { type: 'buff', stat: 'atk', pct: 0.15, dur: 99, target: 'self' } }], minRound: 999 },
    bat:      { name: 'Cave Bat', role: 'melee', targeting: 'backmost', hp: 55, atk: 9, arm: 1, agi: 68, crit: 0.08, lifesteal: 0.2, abilities: [], minRound: 0 },
    shroom:   { name: 'Shroomling', role: 'ranged', hp: 70, atk: 7, arm: 2, agi: 40, crit: 0.03, poisonOnHit: 0.3, abilities: [], minRound: 1 },
    kobold:   { name: 'Kobold', role: 'melee', hp: 65, atk: 10, arm: 3, agi: 58, crit: 0.08, abilities: [], minRound: 2 },
    bandit:   { name: 'Bandit', role: 'melee', targeting: 'weakest', hp: 80, atk: 12, arm: 3, agi: 60, crit: 0.15, abilities: [ab(A(3), curse('arm', 0.2, 3))], minRound: 4 },
    scorpion: { name: 'Giant Scorpion', role: 'melee', hp: 110, atk: 11, arm: 9, agi: 48, crit: 0.06, poisonOnHit: 0.4, abilities: [ab(A(4), curse('agi', 0.3, 3))], minRound: 6 },
    harpy:    { name: 'Harpy', role: 'melee', targeting: 'backmost', hp: 85, atk: 12, arm: 3, agi: 64, crit: 0.1, abilities: [], minRound: 7 },
    mummy:    { name: 'Mummy', role: 'melee', hp: 160, atk: 11, arm: 7, agi: 36, crit: 0.04, abilities: [ab(H(3), curse('heal', 0.5, 4, 'attacker'))], minRound: 10 },
    werewolf: { name: 'Werewolf', role: 'melee', hp: 150, atk: 15, arm: 6, agi: 58, crit: 0.12, lifesteal: 0.15, abilities: [ab(LOW, buff('atk', 0.4, 99, 'self'))], minRound: 13 },
    gargoyle: { name: 'Gargoyle', role: 'melee', hp: 170, atk: 12, arm: 18, agi: 40, crit: 0.05, abilities: [], minRound: 15 },
    cultist:  { name: 'Cultist', role: 'ranged', hp: 90, atk: 13, arm: 4, agi: 50, crit: 0.08, abilities: [ab(T(4), curse('heal', 0.4, 4, 'allEnemies'))], minRound: 18 },
    banshee:  { name: 'Banshee', role: 'ranged', hp: 95, atk: 14, arm: 4, agi: 56, crit: 0.08, abilities: [ab(T(5), curse('atk', 0.2, 4, 'allEnemies'))], minRound: 21 },
    minotaur: { name: 'Minotaur', role: 'melee', hp: 240, atk: 17, arm: 10, agi: 44, crit: 0.1, abilities: [ab(A(3), dmg('frontRow', 1.0))], minRound: 27 },
    basilisk: { name: 'Basilisk', role: 'melee', hp: 210, atk: 14, arm: 12, agi: 46, crit: 0.06, abilities: [ab(T(5), curse('agi', 0.4, 3, 'allEnemies'))], minRound: 30 },
    fireelem: { name: 'Fire Elemental', role: 'ranged', hp: 150, atk: 16, arm: 6, agi: 52, crit: 0.08, burnOnHit: 0.3, abilities: [ab(T(5), dmg('random3', 0.7, { burn: 0.3 }))], minRound: 36 },
    frostgiant: { name: 'Frost Giant', role: 'melee', hp: 320, atk: 18, arm: 14, agi: 36, crit: 0.06, abilities: [ab(A(2), curse('agi', 0.3, 3))], minRound: 40 },
    deathknight: { name: 'Death Knight', role: 'melee', hp: 280, atk: 19, arm: 16, agi: 46, crit: 0.12, abilities: [ab(A(3), curse('arm', 0.35, 4)), ab(K, heal('self', 0, 0.15))], minRound: 48 },
    demon:  { name: 'Demon Lord', role: 'melee', hp: 260, atk: 18, arm: 14, agi: 46, crit: 0.12,
      abilities: [{ trigger: 'timer', every: 5, effect: { type: 'dmg', mult: 1.0, target: 'allEnemies', burn: 0.3 } }], minRound: 44 },
  };

  /* Items: every item has one fixed rarity (r) and is a different item. Common items are basic stats,
     Uncommon mix two stats, Rare add a mechanic (some an ability), Epic and Legendary add an ability (abil).
     slot: what the item is (weapon, shield, head, chest, hands, feet, waist, cloak, neck, ring, trinket, banner).
     A set never holds two items of one slot. A unit carries each item at most once.
       per:  bonus for the carrier.   aura: banner bonus for every unit on the field (row: 'front' | 'back').
     Effect keys: hp atk arm agi crit critDmg lifesteal burnOnHit poisonOnHit thorns armorPen startShield goldPerBattle
       dodge potion revive execute quick haste abilityPct hpPct atkPct agiPct regen (banner only) */
  Object.assign(AB.ABIL, { K, CR, DG, LOW, AD });
  AB.SLOTS = { weapon: 'Weapon', shield: 'Shield', head: 'Helmet', chest: 'Armor', hands: 'Gloves', feet: 'Boots', waist: 'Belt', cloak: 'Cloak', neck: 'Amulet', ring: 'Ring', trinket: 'Trinket', banner: 'Banner' };
  const I = (name, r, slot, icon, set, per, abil, x) => Object.assign({ name, r, slot, icon, set: set || null, per: per || {} }, abil ? { abil } : {}, x);
  const BN = (name, r, icon, aura, row) => ({ name, r, slot: 'banner', icon, banner: true, aura, row: row || null });
  AB.ITEMS = {
    // ---- Common: basic stats ----
    sword:     I('Short Sword', 0, 'weapon', 'i_sword', 'warrior', { atk: 4 }),
    bow:       I('Shortbow', 0, 'weapon', 'i_bow', 'hunter', { atk: 3, agi: 3 }),
    dagger:    I('Dagger', 0, 'weapon', 'e_dagger', 'shadow', { atk: 2, crit: 0.04 }),
    wand:      I('Oak Wand', 0, 'weapon', 'i_wand', 'arcane', { atk: 2, abilityPct: 0.06 }),
    ironhelm:  I('Iron Helm', 0, 'head', 'i_ironhelm', 'warrior', { arm: 3, hp: 10 }),
    cap:       I('Leather Cap', 0, 'head', 'i_helm', 'guardian', { hp: 20 }),
    vest:      I('Padded Vest', 0, 'chest', 'i_plate', null, { arm: 4 }),
    bracer:    I('Leather Bracers', 0, 'hands', 'i_bracer', 'hunter', { agi: 4, arm: 1 }),
    buckler:   I('Wooden Buckler', 0, 'shield', 'i_buckler', 'guardian', { arm: 3, hp: 8 }),
    belt:      I('Rope Belt', 0, 'waist', 'i_belt', null, { hp: 25 }),
    boots:     I('Boots', 0, 'feet', 'i_boots', null, { agi: 6 }),
    ring:      I('Copper Ring', 0, 'ring', 'i_ring', 'arcane', { hp: 10, atk: 1 }),
    charm:     I('Rabbit Foot', 0, 'trinket', 'i_charm', 'shadow', { crit: 0.03, agi: 2 }),
    bStone:    BN('Stone Banner', 0, 'b_stone', { arm: 3 }),
    bHaste:    BN('Haste Banner', 0, 'b_haste', { agi: 4 }),
    // ---- Uncommon: two stats ----
    gsword:    I('Broadsword', 1, 'weapon', 'i_gsword', null, { atk: 6, hp: 10 }),
    spear:     I('Iron Spear', 1, 'weapon', 'i_spear', null, { atk: 4, armorPen: 5 }),
    mace:      I('Spiked Mace', 1, 'weapon', 'i_mace', null, { atk: 4, arm: 2 }),
    xbow:      I('Crossbow', 1, 'weapon', 'i_xbow', null, { atk: 5, crit: 0.03 }),
    staff:     I('Crystal Staff', 1, 'weapon', 'i_staff', null, { atk: 3, abilityPct: 0.12 }),
    gaunt:     I('Iron Gauntlets', 1, 'hands', 'i_gaunt', 'warrior', { atk: 3, arm: 3 }),
    greaves:   I('Iron Greaves', 1, 'feet', 'i_greaves', 'warrior', { arm: 4, agi: 2 }),
    hood:      I('Ranger Hood', 1, 'head', 'i_hood', 'hunter', { agi: 5, crit: 0.03 }),
    wingboots: I('Swift Boots', 1, 'feet', 'i_wingboots', 'hunter', { agi: 8, dodge: 0.03 }),
    lens:      I('Eagle Lens', 1, 'trinket', 'i_lens', 'hunter', { crit: 0.05, critDmg: 0.15 }),
    shield:    I('Kite Shield', 1, 'shield', 'i_shield', 'templar', { arm: 6, hp: 15 }),
    amulet:    I('Life Amulet', 1, 'neck', 'i_amulet', 'guardian', { hp: 35, arm: 1 }),
    tome:      I('Spell Tome', 1, 'trinket', 'i_tome', 'arcane', { abilityPct: 0.12, hp: 10 }),
    cloak:     I('Traveler Cloak', 1, 'cloak', 'i_cloak', 'shadow', { agi: 4, dodge: 0.05 }),
    bones:     I('Bone Necklace', 1, 'neck', 'i_bonenecklace', 'berserker', { atk: 3, lifesteal: 0.04 }),
    drum:      I('Battle Horn', 1, 'trinket', 'i_drum', null, { quick: 0.3, atk: 2 }),
    coin:      I('Lucky Coin', 1, 'trinket', 'i_coin', null, { goldPerBattle: 0.5 }),
    bWar:      BN('War Banner', 1, 'b_war', { atk: 2 }),
    bVigor:    BN('Vigor Banner', 1, 'b_vigor', { hp: 15 }),
    // ---- Rare: a mechanic, some with an ability ----
    axe:       I('Executioner Axe', 2, 'weapon', 'i_axe', 'berserker', { atk: 6, execute: 0.3 }, [ab(K, buff('atk', 0.1, 99, 'self'))]),
    hammer:    I('War Hammer', 2, 'weapon', 'i_hammer', null, { atk: 6, armorPen: 12 }),
    flame:     I('Flame Brand', 2, 'weapon', 'i_flame', null, { atk: 5, burnOnHit: 0.2 }),
    fang:      I('Viper Fang', 2, 'weapon', 'i_fang', null, { atk: 4, poisonOnHit: 0.25 }),
    scythe:    I('Reaper Scythe', 2, 'weapon', 'i_scythe', null, { atk: 5, lifesteal: 0.1 }, [ab(K, heal('self', 0, 0.12))]),
    katana:    I('Katana', 2, 'weapon', 'i_katana', null, { atk: 5, crit: 0.06, critDmg: 0.3 }),
    plate:     I('Plate Mail', 2, 'chest', 'i_plate', 'warrior', { arm: 9, hp: 25, startShield: 0.08 }),
    thorns:    I('Thorn Mail', 2, 'chest', 'i_thorns', 'guardian', { arm: 6, hp: 20, thorns: 0.2 }),
    girdle:    I('Giant Girdle', 2, 'waist', 'i_girdle', 'guardian', { hp: 45, arm: 2 }, [ab(H(4), shield('self', { hpPct: 0.06 }))]),
    wizhat:    I('Wizard Hat', 2, 'head', 'i_wizhat', 'arcane', { abilityPct: 0.12, haste: 0.06 }),
    sgloves:   I('Assassin Gloves', 2, 'hands', 'i_shadowgloves', 'shadow', { crit: 0.06, agi: 4 }, [ab(CR, dmg('current', 0.3, { poison: 0.3 }))]),
    blessring: I('Blessed Ring', 2, 'ring', 'i_blessring', 'templar', { hp: 20 }, [ab(LOW, heal('self', 0, 0.2))]),
    crystal:   I('Mana Crystal', 2, 'trinket', 'i_crystal', null, { haste: 0.12, abilityPct: 0.08 }),
    orb:       I('Sage Orb', 2, 'trinket', 'i_orb', null, { haste: 0.08, crit: 0.05, hp: 15 }),
    potion:    I('Healing Potion', 2, 'trinket', 'i_potion', null, { potion: 0.4, hp: 15 }),
    totem:     I('War Totem', 2, 'trinket', 'i_totem', 'berserker', { hp: 30, atk: 3, quick: 0.3 }),
    bFront:    BN('Vanguard Banner', 2, 'b_front', { arm: 4, hp: 20 }, 'front'),
    bBack:     BN('Archer Banner', 2, 'b_back', { atk: 3 }, 'back'),
    bAim:      BN('Banner of Precision', 2, 'b_aim', { crit: 0.04 }),
    // ---- Epic: stats + an ability ----
    stormblade: I('Storm Blade', 3, 'weapon', 'i_stormblade', null, { atk: 8 }, [ab(A(4), dmg('random', 1.0, { bounce: 3 }))]),
    frostbow:   I('Frost Bow', 3, 'weapon', 'i_frostbow', null, { atk: 7, agi: 5 }, [ab(A(3), debuff('agi', 0.3, 3, 'current'))]),
    bloodblade: I('Blood Blade', 3, 'weapon', 'i_bloodblade', null, { atk: 8, lifesteal: 0.12 }, [ab(H(4), heal('self', 0, 0.08))]),
    bonewand:   I('Bone Wand', 3, 'weapon', 'i_bonewand', null, { atk: 4, abilityPct: 0.1 }, [ab(K, summon('skeleton'))]),
    sunshield:  I('Sun Shield', 3, 'shield', 'i_sunshield', null, { arm: 9, hp: 30 }, [ab(S, shield('allAllies', { hpPct: 0.08 }))]),
    venomcloak: I('Venom Cloak', 3, 'cloak', 'i_venom', null, { agi: 6, dodge: 0.08 }, [ab(H(3), dmg('attacker', 0.5, { poison: 0.4 }))]),
    champbelt:  I('Champion Belt', 3, 'waist', 'i_champbelt', 'warrior', { hp: 30, atk: 4 }, [ab(A(3), buff('atk', 0.05, 99, 'self'))]),
    robe:       I('Archmage Robe', 3, 'chest', 'i_robe', 'arcane', { hp: 25, abilityPct: 0.15 }, [ab(K, shield('allAllies', { hpPct: 0.06 }))]),
    sboots:     I('Shadow Boots', 3, 'feet', 'i_shadowboots', 'shadow', { agi: 8, dodge: 0.1 }, [ab(DG, dmg('attacker', 1.2))]),
    hornhelm:   I('Horned Helm', 3, 'head', 'i_hornhelm', 'berserker', { hp: 30, arm: 4 }, [ab(LOW, buff('atk', 0.4, 99, 'self'))]),
    templarhelm:I('Templar Helm', 3, 'head', 'i_templarhelm', 'templar', { hp: 30, arm: 5 }, [ab(AD, heal('allAllies', 0.6, 0.06))]),
    relic:      I('Holy Relic', 3, 'neck', 'i_relic', 'templar', { hp: 30 }, [ab(T(6), heal('lowestAlly', 1.0, 0.04))]),
    feather:    I('Phoenix Feather', 3, 'trinket', 'i_feather', null, { revive: 0.35, hp: 20 }),
    wardrum:    I('War Drum', 3, 'trinket', 'i_wardrum', null, { atk: 4 }, [ab(T(8), buff('atk', 0.15, 4))]),
    fireorb:    I('Fire Orb', 3, 'trinket', 'i_fireorb', null, { abilityPct: 0.1 }, [ab(T(6), dmg('random', 1.2, { splash: 0.5, burn: 0.3 }))]),
    bMedic:     BN('Medic Banner', 3, 'b_medic', { regen: 0.02 }),
    // ---- Legendary: strong stats + mechanic + ability ----
    dragonslayer:  I('Dragon Slayer', 4, 'weapon', 'i_dragonslayer', 'dragon', { atk: 14, execute: 0.4, armorPen: 10 }, [ab(A(4), dmg('current', 2.0, { splash: 0.5 }))]),
    dragonmail:    I('Dragonscale Mail', 4, 'chest', 'i_dragonmail', 'dragon', { arm: 14, hp: 70 }, [ab(H(4), dmg('frontRow', 0.8, { burn: 0.4 }))]),
    dragonfang:    I('Dragonfang Amulet', 4, 'neck', 'i_dragonamulet', 'dragon', { atk: 6, crit: 0.08 }, [ab(K, dmg('allEnemies', 0.8, { burn: 0.3 }))]),
    thunderhammer: I('Thunder Hammer', 4, 'weapon', 'i_thunderhammer', null, { atk: 12, arm: 5 }, [ab(T(6), dmg('allEnemies', 0.8))]),
    starbow:       I('Star Bow', 4, 'weapon', 'i_starbow', null, { atk: 10, crit: 0.12, critDmg: 0.4 }, [ab(CR, dmg('random3', 0.8))]),
    aegis:         I('Aegis', 4, 'shield', 'i_aegis', null, { arm: 18, hp: 60, thorns: 0.15 }, [ab(H(5), shield('allAllies', { hpPct: 0.05 }))]),
    mantle:        I('Night Mantle', 4, 'cloak', 'i_mantle', null, { dodge: 0.18, agi: 10, crit: 0.1 }, [ab(S, dmg('backmost', 1.5)), ab(DG, buff('crit', 0.3, 3, 'self'))]),
    crown:         I('Crown of Kings', 4, 'head', 'i_crown', null, { hp: 40, atk: 5 }, [ab(S, buff('atk', 0.2, 99))]),
    ringages:      I('Ring of Ages', 4, 'ring', 'i_ringages', null, { haste: 0.2, abilityPct: 0.25 }, [ab(AD, buff('atk', 0.25, 99, 'self'))]),
    heart:         I('Mountain Heart', 4, 'trinket', 'i_heart', null, { hp: 120, arm: 4 }, [ab(T(5), heal('self', 0, 0.06))]),

    // ---- Curse weapons (Rare to Legendary): weaken, slow, break armor or hex (less healing) ----
    rustshiv:   I('Rusted Shiv', 2, 'weapon', 'i_rustshiv', null, { atk: 5, agi: 6 }, [ab(A(3), curse('arm', 0.25, 4))]),
    thornwhip:  I('Thorn Whip', 2, 'weapon', 'i_thornwhip', null, { atk: 5, agi: 5 }, [ab(A(2), curse('agi', 0.25, 3))]),
    boneclub:   I('Bone Club', 2, 'weapon', 'i_boneclub', null, { atk: 8, hp: 20 }, [ab(K, curse('atk', 0.15, 5, 'allEnemies'))]),
    venomxbow:  I('Venom Crossbow', 2, 'weapon', 'i_venomxbow', null, { atk: 7, crit: 0.05 }, [ab(A(3), curse('heal', 0.5, 4))]),
    chainflail: I('Chain Flail', 2, 'weapon', 'i_chainflail', null, { atk: 7, arm: 3 }, [ab(H(4), curse('agi', 0.3, 3, 'attacker'))]),
    hexblade:   I('Hexblade', 3, 'weapon', 'i_hexblade', null, { atk: 12, crit: 0.05 }, [ab(CR, curse('atk', 0.25, 4))]),
    frostmace:  I('Frost Mace', 3, 'weapon', 'i_frostmace', null, { atk: 11, arm: 4 }, [ab(A(3), curse('agi', 0.35, 4))]),
    plaguesickle: I('Plague Sickle', 3, 'weapon', 'i_plaguesickle', null, { atk: 10, poisonOnHit: 0.2 }, [ab(A(4), curse('heal', 0.4, 5, 'frontRow'))]),
    eyewand:    I('Evil Eye Wand', 3, 'weapon', 'i_eyewand', null, { atk: 8, abilityPct: 0.1 }, [ab(S, curse('atk', 0.1, 6, 'allEnemies'))]),
    obsidianspear: I('Obsidian Spear', 3, 'weapon', 'i_obsidianspear', null, { atk: 13, armorPen: 4 }, [ab(A(3), curse('arm', 0.4, 4))]),
    doomhammer: I('Doom Hammer', 4, 'weapon', 'i_doomhammer', null, { atk: 18, arm: 6 }, [ab(A(3), curse('arm', 0.3, 5, 'frontRow'))]),
    hexstaff:   I('Hex Staff', 4, 'weapon', 'i_hexstaff', null, { atk: 12, abilityPct: 0.2 }, [ab(T(5), curse('heal', 0.4, 4, 'allEnemies')), ab(T(5), curse('atk', 0.15, 4, 'allEnemies'))]),
  };
  for (const id in AB.ITEMS) { const d = AB.ITEMS[id]; if (d.cost == null) d.cost = AB.RARITIES[d.r].cost + (d.banner ? 2 : 0); }
  // Hard caps for mechanics.
  AB.FX_CAP = { dodge: 0.45, potion: 0.9, revive: 0.8, execute: 1.5, quick: 0.95, haste: 0.5, crit: 0.9 };
  // Item sets: one item of each slot. Carrying n different pieces gives the bonus for n (from 2 up to the set size, max 6).
  AB.SETS = {
    warrior:   { name: 'Warrior set', 2: { atk: 4, arm: 3 }, 3: { atk: 7, arm: 5 }, 4: { atk: 10, arm: 8, execute: 0.1 }, 5: { atk: 14, arm: 10, execute: 0.15 }, 6: { atk: 18, arm: 14, execute: 0.25 } },
    hunter:    { name: 'Hunter set', 2: { agi: 6, crit: 0.04 }, 3: { agi: 9, crit: 0.06 }, 4: { agi: 12, crit: 0.08, dodge: 0.04 }, 5: { agi: 16, crit: 0.1, critDmg: 0.25, dodge: 0.05 } },
    guardian:  { name: 'Guardian set', 2: { hp: 40 }, 3: { hp: 70 }, 4: { hp: 100, thorns: 0.1 }, 5: { hp: 140, thorns: 0.15, startShield: 0.05 } },
    arcane:    { name: 'Arcane set', 2: { abilityPct: 0.1 }, 3: { abilityPct: 0.15, haste: 0.05 }, 4: { abilityPct: 0.2, haste: 0.08 }, 5: { abilityPct: 0.3, haste: 0.12 } },
    shadow:    { name: 'Shadow set', 2: { lifesteal: 0.05 }, 3: { lifesteal: 0.08, dodge: 0.03 }, 4: { lifesteal: 0.08, dodge: 0.06, poisonOnHit: 0.08 }, 5: { lifesteal: 0.1, dodge: 0.08, poisonOnHit: 0.12 } },
    templar:   { name: 'Templar set', 2: { hp: 25, startShield: 0.05 }, 3: { hp: 40, startShield: 0.08, potion: 0.2 }, 4: { hp: 60, startShield: 0.12, potion: 0.3 } },
    berserker: { name: 'Berserker set', 2: { atk: 3, lifesteal: 0.05 }, 3: { atk: 6, lifesteal: 0.08 }, 4: { atk: 10, lifesteal: 0.12, quick: 0.2 } },
    dragon:    { name: 'Dragon set', 2: { atk: 8, hp: 40 }, 3: { atk: 15, hp: 80, burnOnHit: 0.15 } },
  };
  // Set size = its pieces; a set never holds two items of one slot.
  for (const k in AB.SETS) {
    const ids = Object.keys(AB.ITEMS).filter((id) => AB.ITEMS[id].set === k), slots = ids.map((id) => AB.ITEMS[id].slot);
    if (new Set(slots).size !== slots.length) throw new Error('set ' + k + ' has two items of one slot');
    AB.SETS[k].size = ids.length; AB.SETS[k].items = ids;
  }
  // Perks: passive power-ups for one unit. They take no item slot, form no sets and stack, so they cost more.
  AB.PERKS = {
    fortitude: { name: 'Fortitude', icon: 'p_fortitude', cost: 9, per: { hp: 30 } },
    ferocity:  { name: 'Ferocity', icon: 'p_ferocity', cost: 9, per: { atk: 4 } },
    ironskin:  { name: 'Iron Skin', icon: 'p_ironskin', cost: 9, per: { arm: 5 } },
    quick:     { name: 'Quickness', icon: 'p_haste', cost: 9, per: { agi: 8 } },
    precision: { name: 'Precision', icon: 'p_precision', cost: 10, per: { crit: 0.05, critDmg: 0.15 } },
    sharpeye:  { name: 'Sharp Eye', icon: 'p_sniper', cost: 10, per: { armorPen: 8 } },
    bulwark:   { name: 'Bulwark', icon: 'p_vanguard', cost: 10, per: { startShield: 0.08, thorns: 0.06 } },
    scholar:   { name: 'Scholar', icon: 'p_scholar', cost: 10, per: { abilityPct: 0.12 } },
    secondwind:{ name: 'Second Wind', icon: 'p_medic', cost: 10, per: { potion: 0.25 } },
    bounty:    { name: 'Bounty Hunter', icon: 'p_bounty', cost: 10, per: { goldPerBattle: 0.4 } },
  };
  // Lv7-10: the Lv6 form keeps levelling; its gear is drawn in a better metal.
  AB.GEAR = { 7: { name: 'Silver', color: '#d8e2ee' }, 8: { name: 'Gold', color: '#ffd23f' }, 9: { name: 'Mythril', color: '#6fe0ff' }, 10: { name: 'Crimson', color: '#ff5a7a' } };
  // Special shop offer (not equipped).
  AB.SPECIALS = {
    pouch: { name: 'Satchel', icon: 's_satchel', desc: 'Perk: +1 item slot for one unit' },
  };

  // Global events: a choice between offers; each needs a pick (a unit, or an equipped item for trades).
  AB.EVENTS = {
    altar:    { name: 'Blood Altar', icon: 'e_altar', text: 'Sacrifice a unit: it is reborn one level higher on a random path, keeps its items and gets a gift.' },
    merchant: { name: 'Wandering Merchant', icon: 'e_merchant', text: 'Trade one of your items for a rarer one.' },
    treasure: { name: 'Hidden Treasure', icon: 'e_treasure', text: 'Take the item you see, or gamble on a mystery item.' },
  };

  AB.ROUND_TYPES = {
    boss:    { name: 'Boss Fight', icon: 'r_boss', desc: 'A neutral boss with minions. Big rewards.' },
    neutral: { name: 'Neutral Duel', icon: 'r_neutral', desc: 'Fight neutral monsters. Pick a difficulty: harder = better rewards.' },
    pvp:     { name: 'PvP Duel', icon: 'r_pvp', desc: 'Your team vs another player.' },
    team:    { name: 'Team Duel', icon: 'r_team', desc: 'You and an ally combine teams vs two players.' },
    single:  { name: 'Single Duel', icon: 'r_single', desc: 'Pick one unit. It fights alone.' },
  };

  // ---------- Ability descriptions (written from the data) ----------
  const pc = (v) => Math.round(v * 100) + '%';
  const STATN = { atk: 'Attack', arm: 'Armor', agi: 'Agility', hp: 'HP', crit: 'Critical chance', heal: 'healing received' };
  const TG = { current: 'the target', attacker: 'the attacker', random: 'a random enemy', random3: '3 random enemies', allEnemies: 'all enemies', frontRow: 'the front row',
    weakest: 'the weakest enemy', backmost: 'the back row', self: 'itself', allAllies: 'all allies', lowestAlly: 'the weakest ally' };
  const TRIG = { start: 'Battle start', death: 'On death', kill: 'On kill', crit: 'On a critical hit', dodge: 'On dodge', lowHp: 'Once below 50% HP', allyDeath: 'When an ally dies' };
  const TOK = (id) => (AB.TOKENS[id] ? AB.TOKENS[id].name : id);
  AB.abilDesc = function (a) {
    const t = a.trigger === 'timer' ? `Every ${a.every}s` : a.trigger === 'attackN' ? `Every ${a.n} attacks` : a.trigger === 'hitN' ? `Every ${a.n} hits taken` : TRIG[a.trigger];
    const e = a.effect; let s;
    if (e.type === 'dmg') {
      s = `hit ${TG[e.target] || e.target} for ${pc(e.mult)} Attack${e.armMult ? ' + ' + e.armMult + 'x Armor' : ''}`;
      if (e.splash) s += `, ${pc(e.splash)} splash`;
      if (e.bounce) s += `, bounces ${e.bounce}x`;
      if (e.burn) s += ', burns'; if (e.poison) s += ', poisons';
    } else if (e.type === 'heal') s = `heal ${TG[e.target]} (${[e.mult ? pc(e.mult) + ' Attack' : '', e.hpPct ? pc(e.hpPct) + ' max HP' : ''].filter(Boolean).join(' + ')})`;
    else if (e.type === 'shield') s = `shield ${TG[e.target]} (${[e.flat ? e.flat : '', e.armMult ? e.armMult + 'x Armor' : '', e.hpPct ? pc(e.hpPct) + ' max HP' : ''].filter(Boolean).join(' + ')})`;
    else if (e.type === 'buff') s = `${e.target === 'self' ? 'itself' : 'all allies'} +${pc(e.pct)} ${STATN[e.stat]}${e.dur >= 99 ? (e.target === 'self' ? ', stacks' : ' for the fight') : ' for ' + e.dur + 's'}`;
    else if (e.type === 'debuff') s = AB.CURSES[e.stat] ? `curse ${TG[e.target]} with ${AB.CURSES[e.stat].name} (-${pc(e.pct)} ${STATN[e.stat]}) for ${e.dur}s` : `${TG[e.target]} -${pc(e.pct)} ${STATN[e.stat]} for ${e.dur}s`;
    else s = `summon a ${TOK(e.token)}`;
    return t + ': ' + s + '.';
  };
  for (const id in AB.UNITS) for (const a of AB.UNITS[id].abilities) if (!a.desc) a.desc = AB.abilDesc(a);
  for (const id in AB.ITEMS) for (const a of AB.ITEMS[id].abil || []) if (!a.desc) a.desc = AB.abilDesc(a);
  for (const id in AB.MONSTERS) for (const a of AB.MONSTERS[id].abilities) if (!a.desc) a.desc = AB.abilDesc(a);
})(typeof window !== 'undefined' ? window : globalThis);
