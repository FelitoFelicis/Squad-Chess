// Game data & tuning. Every "N" from the design is an independent value in CONFIG.
(function (root) {
  const AB = root.AB || (root.AB = {});

  AB.CONFIG = {
    SIZES: [128, 256, 512, 1024],
    MAX_HUMANS: 24,
    QUAL_ROUNDS: 64,            // rounds before leagues are formed
    LEAGUE_COUNT: 4,
    LEAGUE_NAMES: ['Diamond', 'Gold', 'Silver', 'Bronze'],
    LEAGUE_ROUNDS: 8,           // N league rounds
    CHAMP_FRACTION: 1 / 8,      // share of all players that reach the championship
    CHAMP_SHARE: [0.5, 0.25, 0.15, 0.10], // championship slots per league (higher league = more slots)
    FINAL_ROUNDS: 8,            // championship / placement rounds
    START_GOLD: 10,
    START_SLOTS: 3,   // squad slots unlocked at start (units come from the opening picks)
    MAX_SLOTS: 9,     // max units on the field (3x3)
    MAX_LEVEL: 6,
    ROUND_GOLD: 5,
    INTEREST_PER: 10, INTEREST_MAX: 3,
    WIN_GOLD: 1,
    SLOT_COST: [0, 0, 0, 0, 6, 8, 10, 13, 16, 20], // price of the shop item that unlocks slot #index
    REROLL_COST: 1,
    SELL_REFUND: 0.5,           // selling a unit (Soul Contract, or making room) pays this share of its value
    EVOLVE_COST_PER_LEVEL: 5,   // shop evolve offer cost = level * this
    ITEM_UPGRADE_COST: 3,       // * item level
    ITEM_MAX_LEVEL: 5,
    SHOP_UNITS: 2,              // unit slots: new units or evolves of owned units
    SHOP_ITEMS: 8,              // offers right of the units: items, banners, rare Soul Contract + 0-2 perk places
    SHOP_EVOLVE_CHANCE: 0.35,   // chance per unit slot to offer an evolve (if you own units)
    SHOP_SLOT_CHANCE: 0.45,     // chance that one item slot offers +1 unit slot (below MAX_SLOTS)
    SHOP_CONTRACT_CHANCE: 0.08, // chance that one item slot offers a Soul Contract
    SHOP_BANNER_WEIGHT: 0.3,    // banners are this much rarer than other items in the shop
    CONTRACT_COST: 2,
    SHOP_POUCH_CHANCE: 0.3,     // chance that a perk place offers a Satchel (+1 item slot for a unit)
    SHOP_PERKS_MAX: 2,          // perk places in the shop (0..max each roll); perks, Satchel and Unit Slot share them
    ITEM_SLOTS_BASE: 3,         // item slots of a Lv1 unit
    ITEM_SLOTS_PER_LVL: 2,      // extra item slots per unit level (Lv2 5, Lv3 7, ...)     // chance that one item slot offers a Satchel (+1 item slot for a unit)
    POUCH_COST: 6,
    EVENT_FIRST: 7, EVENT_EVERY: 5, // global events after these rounds
    CRIT_BONUS: 0.5,            // N% extra damage on a critical hit (base)
    PTS: { pvp: 12, pvpLoss: 2, team: 10, teamLoss: 2, single: 8, singleLoss: 1, neutral: [1, 2, 3, 4] }, // neutral duel wins give a little score (per difficulty)
    DIFFICULTIES: [
      // win / lose = gold for winning / losing the neutral duel (boss rounds pay double)
      { name: 'Easy', mult: 0.55, win: 6, lose: 5, rarity: 0, color: '#5fd35f' },
      { name: 'Normal', mult: 0.76, win: 8, lose: 4, rarity: 1, color: '#ffd23f' },
      { name: 'Hard', mult: 1.04, win: 10, lose: 3, rarity: 2, color: '#ff5a5a' },
      { name: 'Nightmare', mult: 1.5, win: 12, lose: 1, rarity: 3, color: '#b46cff' },
    ],

    BATTLE_DT: 0.1, BATTLE_MAX: 60, SUDDEN_DEATH: 40,
    PREP_SECONDS: 75,           // multiplayer prep timer (includes watching the replay)
    QUEUE_WAIT: 20,
    BOSS_ROUND: 4, BOSS_EVERY: 16,  // first boss after the opening, then every N rounds
    RARITY_ROUND_STEP: 12,          // base reward rarity rises every N rounds             // seconds the queue waits before filling with bots
  };

  // Stat display: symbol + colour
  AB.STATS = {
    hp:   { sym: 'hp', name: 'Hitpoints', color: '#ff5c5c' },
    atk:  { sym: 'atk', name: 'Attack', color: '#ffa94d' },
    arm:  { sym: 'arm', name: 'Armor', color: '#8ab4f8' },
    agi:  { sym: 'agi', name: 'Agility', color: '#69db7c' },
    crit: { sym: 'crit', name: 'Critical', color: '#da77f2' },
  };

  // trigger: attackN (every n attacks), hitN (every n times attacked), timer (every s seconds),
  // start, death. passive keys live on the unit (targeting, splash, bounce, aura, goldPerBattle...).
  AB.RARITIES = [
    { name: 'Common', color: '#c8c8c8', mult: 1.0 },
    { name: 'Uncommon', color: '#6ee36e', mult: 1.25 },
    { name: 'Rare', color: '#4fa3ff', mult: 1.55 },
    { name: 'Epic', color: '#b46cff', mult: 1.9 },
    { name: 'Heroic', color: '#ff8a3d', mult: 2.3 },
    { name: 'Mythic', color: '#ff4f8b', mult: 2.8 },
    { name: 'Ancient', color: '#3ee6d0', mult: 3.4 },
    { name: 'Legendary', color: '#ffd23f', mult: 4.2 },
  ];

  // 4 basic units. Unit tree: 2 branches at every level. Lv2 = 1 of 2 classes, Lv3 & Lv4 = 1 of the class's 2 traits, Lv5 & Lv6 = 1 of 2 masteries.
  AB.UNITS = {
    squire:   { name: 'Squire', base: 'squire', tier: 1, role: 'melee', hp: 120, atk: 10, arm: 14, agi: 42, crit: 0.05, classes: ['knight', 'berserker'],
      abilities: [{ trigger: 'hitN', n: 3, effect: { type: 'shield', armMult: 2, flat: 10, target: 'self' }, desc: 'Every 3 hits taken: shield self (10 + 2×Armor).' }] },
    archer:   { name: 'Archer', base: 'archer', tier: 1, role: 'ranged', hp: 70, atk: 13, arm: 3, agi: 55, crit: 0.12, classes: ['ranger', 'assassin'],
      abilities: [{ trigger: 'attackN', n: 4, effect: { type: 'dmg', mult: 0.8, target: 'random3' }, desc: 'Every 4 attacks: volley hits 3 random enemies (80% Attack).' }] },
    apprentice: { name: 'Apprentice', base: 'apprentice', tier: 1, role: 'ranged', hp: 65, atk: 12, arm: 2, agi: 48, crit: 0.05, classes: ['pyromancer', 'necro'],
      abilities: [{ trigger: 'timer', every: 4, effect: { type: 'dmg', mult: 1.3, target: 'random', burn: 0.3 }, desc: 'Every 4s: magic bolt for 130% Attack + burn.' }] },
    acolyte:  { name: 'Acolyte', base: 'acolyte', tier: 1, role: 'ranged', hp: 75, atk: 8, arm: 4, agi: 45, crit: 0.03, classes: ['cleric', 'witch'],
      abilities: [{ trigger: 'timer', every: 3.5, effect: { type: 'heal', mult: 1.8, hpPct: 0.04, target: 'lowestAlly' }, desc: 'Every 3.5s: heal weakest ally (180% Attack + 4% HP).' }] },
    // Squire classes
    knight:   { name: 'Knight', base: 'squire', tier: 2, role: 'melee', taunt: true, hp: 155, atk: 12, arm: 20, agi: 40, crit: 0.06, armorPen: 8,
      abilities: [{ trigger: 'hitN', n: 4, effect: { type: 'dmg', mult: 1.0, target: 'attacker', armMult: 1 }, desc: 'Taunts melee. Every 4 hits taken: riposte for 100% Attack + Armor.' }] },
    berserker:{ name: 'Berserker', base: 'squire', tier: 2, role: 'melee', hp: 135, atk: 16, arm: 6, agi: 50, crit: 0.12,
      abilities: [{ trigger: 'hitN', n: 2, effect: { type: 'buff', stat: 'atk', pct: 0.08, dur: 99, target: 'self' }, desc: 'Every 2 hits taken: +8% Attack for the duel.' },
        { trigger: 'attackN', n: 3, effect: { type: 'dmg', mult: 1.2, target: 'current', splash: 0.6 }, desc: 'Every 3 attacks: cleave, 60% splashes to neighbours.' }] },
    paladin:  { name: 'Paladin', base: 'squire', tier: 2, role: 'melee', hp: 155, atk: 13, arm: 15, agi: 42, crit: 0.06,
      abilities: [{ trigger: 'timer', every: 5, effect: { type: 'heal', mult: 1.2, hpPct: 0.03, target: 'allAllies' }, desc: 'Every 5s: heal all allies.' },
        { trigger: 'death', effect: { type: 'shield', hpPct: 0.25, target: 'allAllies' }, desc: 'On death: shield all allies (25% HP).' }] },
    // Archer classes
    ranger:   { name: 'Ranger', base: 'archer', tier: 2, role: 'ranged', hp: 85, atk: 15, arm: 5, agi: 56, crit: 0.15,
      abilities: [{ trigger: 'start', effect: { type: 'summon', token: 'hawk' }, desc: 'Battle start: summon a Hawk.' },
        { trigger: 'attackN', n: 5, effect: { type: 'summon', token: 'hawk' }, desc: 'Every 5 attacks: another Hawk.' }] },
    assassin: { name: 'Assassin', base: 'archer', tier: 2, role: 'melee', targeting: 'backmost', hp: 85, atk: 18, arm: 4, agi: 62, crit: 0.25, critDmg: 0.9,
      abilities: [{ trigger: 'start', effect: { type: 'dmg', mult: 1.5, target: 'backmost' }, desc: 'Dives the back row. Battle start: strike for 150% Attack.' }] },
    sharpshooter: { name: 'Sharpshooter', base: 'archer', tier: 2, role: 'ranged', hp: 75, atk: 17, arm: 3, agi: 50, crit: 0.18, armorPen: 15,
      abilities: [{ trigger: 'attackN', n: 3, effect: { type: 'dmg', mult: 1.8, target: 'weakest' }, desc: 'Ignores 15 Armor. Every 3 attacks: headshot the weakest enemy (180%).' }] },
    // Apprentice classes
    pyromancer: { name: 'Pyromancer', base: 'apprentice', tier: 2, role: 'ranged', hp: 72, atk: 13, arm: 3, agi: 48, crit: 0.06,
      abilities: [{ trigger: 'timer', every: 4, effect: { type: 'dmg', mult: 1.5, target: 'random', splash: 0.5, burn: 0.4 }, desc: 'Every 4s: fireball (150%), splash + burn.' }] },
    storm:    { name: 'Storm Caller', base: 'apprentice', tier: 2, role: 'ranged', hp: 72, atk: 12, arm: 3, agi: 52, crit: 0.1,
      abilities: [{ trigger: 'attackN', n: 3, effect: { type: 'dmg', mult: 1.1, target: 'random', bounce: 3 }, desc: 'Every 3 attacks: chain lightning bouncing 3 times.' }] },
    necro:    { name: 'Necromancer', base: 'apprentice', tier: 2, role: 'ranged', hp: 78, atk: 10, arm: 3, agi: 46, crit: 0.05,
      abilities: [{ trigger: 'attackN', n: 4, effect: { type: 'summon', token: 'skeleton' }, desc: 'Every 4 attacks: raise a Skeleton.' },
        { trigger: 'timer', every: 6, effect: { type: 'dmg', mult: 0.4, target: 'allEnemies', poison: 0.25 }, desc: 'Every 6s: plague cloud poisons all enemies.' }] },
    // Acolyte classes
    cleric:   { name: 'Cleric', base: 'acolyte', tier: 2, role: 'ranged', hp: 82, atk: 9, arm: 5, agi: 46, crit: 0.03,
      abilities: [{ trigger: 'timer', every: 3, effect: { type: 'heal', mult: 2.2, hpPct: 0.05, target: 'lowestAlly' }, desc: 'Every 3s: big heal on weakest ally.' },
        { trigger: 'start', effect: { type: 'shield', hpPct: 0.1, target: 'allAllies' }, desc: 'Battle start: shield all allies (10% HP).' }] },
    bard:     { name: 'Bard', base: 'acolyte', tier: 2, role: 'ranged', hp: 80, atk: 9, arm: 4, agi: 50, crit: 0.05, aura: { stat: 'agi', pct: 0.12 },
      abilities: [{ trigger: 'timer', every: 6, effect: { type: 'buff', stat: 'atk', pct: 0.15, dur: 4, target: 'allAllies' }, desc: 'Aura: allies +12% Agility. Every 6s: allies +15% Attack.' }] },
    witch:    { name: 'Witch', base: 'acolyte', tier: 2, role: 'ranged', targeting: 'weakest', hp: 72, atk: 11, arm: 3, agi: 50, crit: 0.08, poisonOnHit: 0.3,
      abilities: [{ trigger: 'attackN', n: 2, effect: { type: 'debuff', stat: 'arm', pct: 0.3, dur: 5, target: 'current' }, desc: 'Poisons, targets weakest. Every 2 attacks: -30% Armor on target.' }] },
  };
  AB.BASES = ['squire', 'archer', 'apprentice', 'acolyte'];
  // Trait branches per class (Lv3 and Lv4: 2 choices each). Units without an entry use DEFAULT.
  AB.TREES = {
    DEFAULT:    { 3: ['tough', 'sharp'], 4: ['swift', 'iron'] },
    knight:     { 3: ['iron', 'tough'], 4: ['spikes', 'warded'] },
    berserker:  { 3: ['sharp', 'vamp'], 4: ['swift', 'keen'] },
    ranger:     { 3: ['swift', 'keen'], 4: ['sharp', 'focus'] },
    assassin:   { 3: ['keen', 'sharp'], 4: ['vamp', 'pierce'] },
    pyromancer: { 3: ['blaze', 'focus'], 4: ['sharp', 'warded'] },
    necro:      { 3: ['venom', 'focus'], 4: ['tough', 'warded'] },
    cleric:     { 3: ['focus', 'tough'], 4: ['warded', 'iron'] },
    witch:      { 3: ['venom', 'swift'], 4: ['focus', 'pierce'] },
  };
  // Squad synergies: units of the same line on the field boost each other (at 2 and 4 units).
  AB.SYNERGIES = {
    squire:     { name: 'Guards', 2: { arm: 4 }, 4: { arm: 10, hpPct: 0.1 } },
    archer:     { name: 'Marksmen', 2: { crit: 0.05 }, 4: { crit: 0.12, critDmg: 0.25 } },
    apprentice: { name: 'Arcanists', 2: { abilityPct: 0.15 }, 4: { abilityPct: 0.35 } },
    acolyte:    { name: 'Faithful', 2: { hpPct: 0.08 }, 4: { hpPct: 0.15, startShield: 0.1 } },
  };

  // Traits (Lv3/Lv4, see TREES) and masteries (Lv5/Lv6, 2 choices).
  AB.TRAITS = {
    tough:   { name: 'Toughness', icon: 't_tough', desc: '+25% Hitpoints', fx: { hpPct: 0.25 } },
    sharp:   { name: 'Sharpened', icon: 't_sharp', desc: '+20% Attack', fx: { atkPct: 0.2 } },
    swift:   { name: 'Swift', icon: 't_swift', desc: '+18% Agility', fx: { agiPct: 0.18 } },
    keen:    { name: 'Keen Eye', icon: 't_keen', desc: '+10% Critical, +30% crit damage', fx: { crit: 0.1, critDmg: 0.3 } },
    iron:    { name: 'Iron Skin', icon: 't_iron', desc: '+10 Armor', fx: { arm: 10 } },
    vamp:    { name: 'Vampiric', icon: 't_vamp', desc: '12% lifesteal', fx: { lifesteal: 0.12 } },
    spikes:  { name: 'Spiked', icon: 't_spikes', desc: 'Reflect 20% damage taken', fx: { thorns: 0.2 } },
    venom:   { name: 'Venomous', icon: 't_venom', desc: 'Attacks poison (30% Attack/s)', fx: { poisonOnHit: 0.3 } },
    blaze:   { name: 'Blazing', icon: 't_blaze', desc: 'Attacks burn (25% Attack/s)', fx: { burnOnHit: 0.25 } },
    pierce:  { name: 'Piercing', icon: 't_pierce', desc: 'Ignore 10 Armor', fx: { armorPen: 10 } },
    warded:  { name: 'Warded', icon: 't_warded', desc: 'Start with a 20% HP shield', fx: { startShield: 0.2 } },
    focus:   { name: 'Focus', icon: 't_focus', desc: 'Abilities +30% stronger', fx: { abilityPct: 0.3 } },
  };
  AB.MASTERIES = {
    5: [{ id: 'mastery', name: 'Ability Mastery', icon: 'm_mastery', desc: 'Abilities +50% stronger', fx: { abilityPct: 0.5 } },
        { id: 'titan', name: 'Titan', icon: 'm_titan', desc: '+40% Hitpoints, +8 Armor', fx: { hpPct: 0.4, arm: 8 } }],
    6: [{ id: 'ascend', name: 'Ascension', icon: 'm_ascend', desc: 'Abilities trigger ~30% more often', fx: { ascend: true } },
        { id: 'warlord', name: 'Warlord', icon: 'm_warlord', desc: '+30% Attack, +10% Critical', fx: { atkPct: 0.3, crit: 0.1 } }],
  };

  AB.TOKENS = {
    skeleton: { name: 'Skeleton', role: 'melee', hp: 45, atk: 8, arm: 4, agi: 50, crit: 0.05, abilities: [] },
    hawk:     { name: 'Hawk', role: 'melee', targeting: 'backmost', hp: 30, atk: 9, arm: 0, agi: 70, crit: 0.15, abilities: [] },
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
    demon:  { name: 'Demon Lord', role: 'melee', hp: 260, atk: 18, arm: 14, agi: 46, crit: 0.12,
      abilities: [{ trigger: 'timer', every: 5, effect: { type: 'dmg', mult: 1.0, target: 'allEnemies', burn: 0.3 } }], minRound: 44 },
  };

  // Items: always equipped to a unit, upgradable to ITEM_MAX_LEVEL. Values scale with level x rarity.
  // A unit carries at most (its level + bonus slots from Satchels) different items.
  //   per:  bonus for the carrier. Mostly flat stats; mechanics are explained in the client (SC.FX).
  //   aura: banner bonus for every unit on the field (row: 'front' | 'back' limits it to that column)
  // Effect keys: hp atk arm agi crit critDmg lifesteal burnOnHit poisonOnHit thorns armorPen startShield goldPerBattle
  //   dodge (chance to avoid an attack) potion (once below 40% HP: heal this share) revive (once: return with this share of HP)
  //   execute (extra damage vs targets below 30% HP) quick (start with this share of the attack gauge)
  //   haste (abilities trigger this much faster) abilityPct hpPct atkPct agiPct regen (banner only)
  AB.ITEMS = {
    // Weapons: attack plus an on-hit add-on (pierce, burn, poison, life steal, execute, crit).
    sword:   { name: 'Iron Sword', type: 'weapon', icon: 'i_sword', cost: 4, set: 'warrior', per: { atk: 4, arm: 1 } },
    gsword:  { name: 'Greatsword', type: 'weapon', icon: 'i_gsword', cost: 6, set: 'warrior', per: { atk: 6, hp: 10 } },
    axe:     { name: 'Battle Axe', type: 'weapon', icon: 'i_axe', cost: 6, set: 'warrior', per: { atk: 3, execute: 0.2 } },
    hammer:  { name: 'War Hammer', type: 'weapon', icon: 'i_hammer', cost: 6, set: 'warrior', per: { atk: 4, armorPen: 5 } },
    mace:    { name: 'Spiked Mace', type: 'weapon', icon: 'i_mace', cost: 5, set: 'guardian', per: { atk: 3, hp: 10, armorPen: 3 } },
    pick:    { name: 'War Pick', type: 'weapon', icon: 'i_pick', cost: 5, per: { atk: 2, armorPen: 8 } },
    flame:   { name: 'Flame Brand', type: 'weapon', icon: 'i_flame', cost: 6, per: { atk: 3, burnOnHit: 0.12 } },
    spear:   { name: 'Iron Spear', type: 'weapon', icon: 'i_spear', cost: 6, set: 'hunter', per: { atk: 3, agi: 4, armorPen: 4 } },
    bow:     { name: 'Hunter Bow', type: 'weapon', icon: 'i_bow', cost: 5, set: 'hunter', per: { atk: 2, agi: 2, crit: 0.05 } },
    xbow:    { name: 'Crossbow', type: 'weapon', icon: 'i_xbow', cost: 7, set: 'hunter', per: { atk: 4, crit: 0.03, armorPen: 4 } },
    katana:  { name: 'Katana', type: 'weapon', icon: 'i_katana', cost: 7, set: 'hunter', per: { atk: 3, crit: 0.04, critDmg: 0.15 } },
    dagger:  { name: 'Twin Daggers', type: 'weapon', icon: 'e_dagger', cost: 5, set: 'shadow', per: { atk: 2, agi: 5, crit: 0.03 } },
    fang:    { name: 'Viper Fang', type: 'weapon', icon: 'i_fang', cost: 6, set: 'shadow', per: { atk: 2, poisonOnHit: 0.12 } },
    scythe:  { name: 'Reaper Scythe', type: 'weapon', icon: 'i_scythe', cost: 7, set: 'shadow', per: { atk: 3, lifesteal: 0.07, execute: 0.1 } },
    wand:    { name: 'Fire Wand', type: 'weapon', icon: 'i_wand', cost: 6, set: 'arcane', per: { atk: 2, burnOnHit: 0.08, abilityPct: 0.06 } },
    staff:   { name: 'Crystal Staff', type: 'weapon', icon: 'i_staff', cost: 6, set: 'arcane', per: { atk: 2, abilityPct: 0.1, haste: 0.03 } },
    // Armor
    plate:   { name: 'Plate Mail', type: 'armor', icon: 'i_plate', cost: 5, set: 'warrior', per: { arm: 6, hp: 15 } },
    gaunt:   { name: 'Iron Gauntlets', type: 'armor', icon: 'i_gaunt', cost: 5, set: 'warrior', per: { atk: 2, arm: 3 } },
    helm:    { name: 'Iron Helm', type: 'armor', icon: 'i_helm', cost: 4, set: 'guardian', per: { hp: 25, arm: 2 } },
    shield:  { name: 'Tower Shield', type: 'armor', icon: 'i_shield', cost: 6, set: 'guardian', per: { arm: 4, startShield: 0.08 } },
    thorns:  { name: 'Thorn Mail', type: 'armor', icon: 'i_thorns', cost: 6, set: 'guardian', per: { arm: 3, hp: 10, thorns: 0.12 } },
    belt:    { name: 'Giant Belt', type: 'armor', icon: 'i_belt', cost: 5, set: 'guardian', per: { hp: 35, arm: 1 } },
    buckler: { name: 'Buckler', type: 'armor', icon: 'i_buckler', cost: 5, set: 'hunter', per: { arm: 2, agi: 3, dodge: 0.03 } },
    bracer:  { name: 'Leather Bracers', type: 'armor', icon: 'i_bracer', cost: 4, set: 'hunter', per: { agi: 4, arm: 2, crit: 0.02 } },
    cloak:   { name: 'Shadow Cloak', type: 'armor', icon: 'i_cloak', cost: 6, set: 'shadow', per: { agi: 3, dodge: 0.06 } },
    // Trinkets
    amulet:  { name: 'Life Amulet', type: 'trinket', icon: 'i_amulet', cost: 5, set: 'guardian', per: { hp: 30, startShield: 0.03 } },
    boots:   { name: 'Swift Boots', type: 'trinket', icon: 'i_boots', cost: 4, set: 'hunter', per: { agi: 8, dodge: 0.02 } },
    charm:   { name: 'Lucky Charm', type: 'trinket', icon: 'i_charm', cost: 6, set: 'shadow', per: { crit: 0.03, dodge: 0.03, goldPerBattle: 0.2 } },
    ring:    { name: 'Ruby Ring', type: 'trinket', icon: 'i_ring', cost: 5, set: 'arcane', per: { hp: 15, atk: 2 } },
    tome:    { name: 'Spell Tome', type: 'trinket', icon: 'i_tome', cost: 6, set: 'arcane', per: { abilityPct: 0.12, hp: 10 } },
    crystal: { name: 'Mana Crystal', type: 'trinket', icon: 'i_crystal', cost: 7, set: 'arcane', per: { haste: 0.07, abilityPct: 0.04 } },
    orb:     { name: 'Sage Orb', type: 'trinket', icon: 'i_orb', cost: 7, set: 'arcane', per: { haste: 0.05, crit: 0.03, hp: 10 } },
    lens:    { name: 'Eagle Lens', type: 'trinket', icon: 'i_lens', cost: 6, per: { crit: 0.04, critDmg: 0.2 } },
    drum:    { name: 'Battle Horn', type: 'trinket', icon: 'i_drum', cost: 5, per: { quick: 0.3, atk: 1 } },
    totem:   { name: 'War Totem', type: 'trinket', icon: 'i_totem', cost: 6, per: { hp: 20, atk: 1, quick: 0.15 } },
    potion:  { name: 'Healing Potion', type: 'trinket', icon: 'i_potion', cost: 5, per: { potion: 0.3 } },
    feather: { name: 'Phoenix Feather', type: 'trinket', icon: 'i_feather', cost: 9, per: { revive: 0.2 } },
    coin:    { name: 'Lucky Coin', type: 'trinket', icon: 'i_coin', cost: 7, per: { goldPerBattle: 0.5 } },
    // battle banners: auras for the squad (flat values)
    bWar:     { name: 'War Banner', type: 'banner', icon: 'b_war', cost: 8, banner: true, aura: { atk: 1.5 } },
    bVigor:   { name: 'Vigor Banner', type: 'banner', icon: 'b_vigor', cost: 8, banner: true, aura: { hp: 12 } },
    bHaste:   { name: 'Haste Banner', type: 'banner', icon: 'b_haste', cost: 7, banner: true, aura: { agi: 3 } },
    bStone:   { name: 'Stone Banner', type: 'banner', icon: 'b_stone', cost: 7, banner: true, aura: { arm: 2 } },
    bAim:     { name: 'Banner of Precision', type: 'banner', icon: 'b_aim', cost: 7, banner: true, aura: { crit: 0.02 } },
    bFront:   { name: 'Vanguard Banner', type: 'banner', icon: 'b_front', cost: 7, banner: true, aura: { arm: 3, hp: 12 }, row: 'front' },
    bBack:    { name: 'Archer Banner', type: 'banner', icon: 'b_back', cost: 7, banner: true, aura: { atk: 2.5 }, row: 'back' },
    bMedic:   { name: 'Medic Banner', type: 'banner', icon: 'b_medic', cost: 8, banner: true, aura: { regen: 0.02 } },
  };
  // Hard caps for mechanics (rarity x level can push them high).
  AB.FX_CAP = { dodge: 0.45, potion: 0.9, revive: 0.8, execute: 1.5, quick: 0.95, haste: 0.5, crit: 0.9 };
  // Item sets: a unit carrying 2 or 3 different items of one set gets the bonus.
  AB.SETS = {
    warrior:  { name: 'Warrior set', 2: { atk: 3, arm: 3 }, 3: { atk: 8, arm: 6, execute: 0.15 } },
    hunter:   { name: 'Hunter set', 2: { agi: 6, crit: 0.04 }, 3: { agi: 12, crit: 0.08, dodge: 0.05 } },
    guardian: { name: 'Guardian set', 2: { hp: 40 }, 3: { hp: 100, thorns: 0.1 } },
    arcane:   { name: 'Arcane set', 2: { abilityPct: 0.1 }, 3: { abilityPct: 0.2, haste: 0.1 } },
    shadow:   { name: 'Shadow set', 2: { lifesteal: 0.04 }, 3: { dodge: 0.08, poisonOnHit: 0.1, lifesteal: 0.04 } },
  };
  // Perks: passive power-ups for one unit. They take no item slot, form no sets and stack.
  // The shop shows 0-2 perk offers; Satchel and Unit Slot offers use those perk places too.
  AB.PERKS = {
    fortitude: { name: 'Fortitude', icon: 'p_fortitude', cost: 5, per: { hp: 20 } },
    ferocity:  { name: 'Ferocity', icon: 'p_ferocity', cost: 5, per: { atk: 3 } },
    ironskin:  { name: 'Iron Skin', icon: 'p_ironskin', cost: 5, per: { arm: 4 } },
    quick:     { name: 'Quickness', icon: 'p_haste', cost: 5, per: { agi: 6 } },
    precision: { name: 'Precision', icon: 'p_precision', cost: 6, per: { crit: 0.04, critDmg: 0.1 } },
    sharpeye:  { name: 'Sharp Eye', icon: 'p_sniper', cost: 6, per: { armorPen: 5 } },
    bulwark:   { name: 'Bulwark', icon: 'p_vanguard', cost: 6, per: { startShield: 0.06, thorns: 0.05 } },
    scholar:   { name: 'Scholar', icon: 'p_scholar', cost: 6, per: { abilityPct: 0.1 } },
    secondwind:{ name: 'Second Wind', icon: 'p_medic', cost: 6, per: { potion: 0.2 } },
    bounty:    { name: 'Bounty Hunter', icon: 'p_bounty', cost: 6, per: { goldPerBattle: 0.3 } },
  };
  // Special shop offers (not equipped).
  AB.SPECIALS = {
    slot:     { name: 'Unit Slot', icon: 's_slot', desc: '+1 unit on the field' },
    contract: { name: 'Soul Contract', icon: 's_contract', desc: 'Pick a unit: it leaves your squad for gold' },
    pouch:    { name: 'Satchel', icon: 's_satchel', desc: 'Perk: +1 item slot for one unit' },
  };

  // Global events: a choice between offers, some need a pick (a unit or an equipped item).
  AB.EVENTS = {
    altar:    { name: 'Blood Altar', icon: 'e_altar', text: 'Sacrifice a unit to call a stronger one, carrying a gift.' },
    merchant: { name: 'Wandering Merchant', icon: 'e_merchant', text: 'Trade one of your items for a better one.' },
    treasure: { name: 'Hidden Treasure', icon: 'e_treasure', text: 'Take the item you see, or gamble on a mystery item.' },
  };


  AB.ROUND_TYPES = {
    boss:    { name: 'Boss Fight', icon: 'r_boss', desc: 'A neutral boss with minions. Big rewards.' },
    neutral: { name: 'Neutral Duel', icon: 'r_neutral', desc: 'Fight neutral monsters. Pick a difficulty: harder = better rewards.' },
    pvp:     { name: 'PvP Duel', icon: 'r_pvp', desc: 'Your team vs another player.' },
    team:    { name: 'Team Duel', icon: 'r_team', desc: 'You and an ally combine teams vs two players.' },
    single:  { name: 'Single Duel', icon: 'r_single', desc: 'Pick one unit. It fights alone.' },
  };
})(typeof window !== 'undefined' ? window : globalThis);
