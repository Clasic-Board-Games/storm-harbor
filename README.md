# Storm Harbor

A cooperative family game for 2 to 5 players, with its own name, town and art. A storm rolls toward a little harbor
town. Each player gets a different helper (Skipper, Builder, Lifeguard, Lookout, Quartermaster). On your turn take three
actions: move, bail water, hand a supply to a crewmate, or raise a seawall with four matching supplies. Then draw two
supplies and the storm hits places around town. Raise all four walls to win together. Too much damage, or running out
of supplies, and the storm wins.

* **Co-op**: no table is ranked. Everyone at the table shares the win or the loss.
* **Storms**: Calm (10 damage, 3 Big Waves), Rough (8, 4) and Gale (6, 5).

* Bots at four levels (Easy, Normal, Hard, Expert), lobby, quick match, create table, spectators, chat and LiveKit
  voice. Plays on phones and computers (side panel with players, chat and log on wide screens). Works with the
  launcher's couch mode: a paired TV watches from a spectator seat (`#tv=1`), friends can watch (`#watch=`), and a
  dropped player's seat is saved for 5 minutes before a bot covers it.

## Layout

| Package | What |
| --- | --- |
| `packages/rules` | Pure TypeScript rules engine, bots and per-seat views (tests in `test/`). |
| `packages/server` | Colyseus server: lobby, tables, bots, signed results to the launcher, voice tokens. Also serves the built client. |
| `packages/client` | Vite + plain TypeScript client: lobby, create table, board, rankings, profile. |
| `packages/launcher-mock` | A small dev launcher (sign-in, settings, OpenSkill ratings) for local play. |

The launcher contract is in [`docs/launcher-sync.md`](docs/launcher-sync.md). In production the game runs as its own
container behind the launcher at `/play/storm-harbor/` (see the launcher repo's `games/storm-harbor/`).

## Develop

```bash
npm install
npm run dev      # dev launcher :4000, game server :2567, client :5173 (dev name sign-in)
npm test         # rules + server tests
npm run build
```

Docker: `docker build -f deploy/Dockerfile --build-arg VITE_BASE=/play/storm-harbor/ .`
