[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/miqdadvu-source/soccer-game-01/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/miqdadvu-source/soccer-game-01/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Sunday League — 5-a-side soccer

A complete, original 2D canvas soccer game for the [make.fun Best Soccer Game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600). Ember FC vs Harbour Utd, one 2-minute half, winner takes the street. Plain static files, no library, no network — open `game/index.html` in a desktop browser and play.

## How to play

- **WASD / arrow keys** — move (you control the outfield player nearest the ball; a ring and arrow mark them)
- **Space / left-click** — pass to the best teammate in the aim direction
- **Shift / right-click** — shoot: hold to charge, release to strike (shots rise with power)
- **S while moving** — sprint (drains stamina; a tired player is slower and passes worse)
- **M** — mute, **P** — pause, **R** — play again at full time, **Enter / click** — kick off

## The game

- 5v5 on a marked pitch: two readable kits, goalkeepers who dive at shots, stamina, sprinting, and a crowd that jumps when a goal goes in
- Real match flow: passing with a visible trail, pressing and tackling, goalkeeper claims and punts, kick-ins after the ball goes out, goal celebrations with confetti and a synthesized crowd roar, and a full-time screen with shots / passes / goals
- Sound is all synthesized with WebAudio (kick thump, whistle, crowd noise) — no audio files
- Screenshot scenes are deterministic: `game/index.html?shot=kickoff|attack|goal|fulltime&seed=1` replays the same frame every time

## Layout

- `main.ts` — the hand-in program (Node 22, stdlib only): copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `game/` — the game itself, one clear job per file under `game/src/` (`config`, `random`, `input`, `world`, `physics`, `tactics`, `shots`, `render`, `audio`, `main`)
- `screenshots/` — four real renders of the game's own code: kickoff, mid-attack, goal, full time
- `vendor/makefun-game.ts` — the kit library, unchanged
