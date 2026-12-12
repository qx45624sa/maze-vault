# maze-vault

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/qx45624sa/maze-vault/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/qx45624sa/maze-vault/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Lantern of the Sunken Vault: a timed maze run through three drowned halls in
the browser. Each hall is a seeded stone maze with loops; collect every brass
key to unchain the EXIT gate, grab gems for score, and keep your lantern fed
with oil or your light shrinks. Guardians hunt along true maze paths when
your lantern is near — caught sends you back to the steps with +15 seconds on
the clock, so a wrong turn costs. Your map fills in as you explore, chalk
marks your path, and a compass points to the next key, then to the open gate.
Every run is timed and counted: time against par, steps against the shortest
route, gems, map percentage and score.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Arrows / WASD walk, hold Shift to sprint (stamina), click a neighbouring cell
to step, C chalks a mark, P pauses, Space starts and advances. `?seed=N`
fixes the vault; `?shot=start|play|gate|end` stages a screenshot scene. All
art is drawn by the game itself on canvas — no external assets, no network.

## Design

Three halls grow for a reason: The Drowned Steps (17×13, 2 keys, 1 guardian),
Gallery of Echoes (21×15, 3 keys, 2 guardians) and The Sunken Vault (25×17,
3 keys, 3 guardians). Keys, gems, oil and guardians are placed by true
maze distance from the start, never by luck. Oil is the route tool: light
radius and map reveal shrink as it burns, so detouring for a flask trades
steps now for sight later. Sprinting outruns a guardian but drains stamina;
chalk and the filling map turn backtracking into a plan instead of a guess.
Scoring rewards escaping under par, walking near the shortest route, and
carrying gems out.

---

<sub>Entered on [make.fun](https://make.fun/?ref=qx45624sa&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
