# Arena of Legions — multiplayer auto battler

## Run
```
npm install
npm start          # http://localhost:8080
```
Singleplayer also runs without the server: open `public/index.html` through any static server
(it needs `/shared/*.js`), or just use `npm start`.
Friends on your network join via `http://<your-ip>:8080`. For internet play deploy to any Node host (Render, Fly, a VPS…). `PORT` env var is respected.

## Modes
- **Singleplayer**: you + bots, 128/256/512/1024 players, no timer.
- **Queue**: up to 24 humans; starts when 24 join or after 20 s, bots fill the rest.
- **Friend lobby**: host gets a 4-digit code, picks size + length, presses Start.
- Prep timer in multiplayer: 75 s per round (ends early when every human is Ready). Disconnected players are auto-piloted and can rejoin by reloading.

## Tournament structure
1. **Qualifying (64 rounds)**: odd rounds = neutral duels (Easy / Normal / Hard / Nightmare), even rounds rotate PvP → Team (2v2, combined boards) → PvP → Champion duel (one ★ unit each). Swiss pairing by points.
2. **Leagues**: leaderboard splits into 4 equal leagues (Diamond, Gold, Silver, Bronze). 8 league rounds inside each league.
3. **Championship**: the top players of each league (1/8 of all players, split 50/25/15/10 %) play 8 championship rounds for places 1…N; everyone else plays placement rounds inside their league, so nobody is eliminated.
4. **End scene**: bar chart of every player's placement and score, coloured by group, humans labelled, plus searchable table.

All of these numbers are independent values in `shared/data.js → CONFIG`
(`QUAL_ROUNDS`, `LEAGUE_ROUNDS`, `FINAL_ROUNDS`, `CHAMP_FRACTION`, `CHAMP_SHARE`, points, gold, difficulty multipliers, crit bonus, timers…).

## Gameplay
- 3 → 6 unit slots (unlock with gold), 6 bench slots, inventory. Drag & drop (mouse + touch).
- Units level 1–6: merge copies (2 → Lv2, 4 → Lv3 … 32 → Lv6) or evolve with gold.
- Stats: ❤ Hitpoints, ⚔ Attack, ⛨ Armor, ➶ Agility (action speed), ✦ Critical (chance for +N % damage).
- 18 units with abilities: every-N-attacks, timed, when-hit, battle start, on death; splash, bounce, front-row breath, backline dive, weakest-target, heal, shields, buffs/auras, poison, burn, armor debuff/penetration, summon tokens, gold income.
- 12 upgradable items (Lv1–5, unlimited per unit), 11 stackable perks, shop with reroll.
- After every duel: pick 1 of 3 rewards (unit / item / perk) or take gold. Harder neutral difficulty → rarer rewards, more gold and points.
- Positioning: melee prefers the front row (75 %) but not exclusively, taunt, splash hits neighbours, front/back-row perks.

Balance check (simulated 512-player tournament): neutral win rates Easy 99 %, Normal 73 %, Hard 32 %, Nightmare 6 %.

## Files
- `shared/data.js` — config, units, monsters, items, perks
- `shared/engine.js` — battle simulation, tournament, bots (runs in browser and Node)
- `server/server.js` — HTTP + WebSocket server (queue, lobbies, round timer)
- `public/` — client (UI, drag & drop, battle replay, end screen)
