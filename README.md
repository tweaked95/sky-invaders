# Sky Invaders

A WebGL hybrid of **Space Invaders** and **Sky Roads**: fly forward on floating sky platforms, jump gaps, and shoot alien formations while collecting powerups.

## Play

ES modules need a local server (browsers block `file://` imports):

```bash
# Python
python -m http.server 8080

# Node
npx --yes serve -p 8080
```

Then open [http://localhost:8080](http://localhost:8080).

## Controls

| Input | Action |
|-------|--------|
| `A` / `D` or arrows | Strafe |
| `W` / `Space` | Jump |
| `J` / click / `Ctrl` | Fire |
| `P` / `Esc` | Pause |

## Powerups

Enemy kills can drop:

- **Health** — restore HP
- **Multi-shot** — 3-way spread (timed)
- **Rapid fire** — faster shots (timed)
- **Shield** — absorb 1–2 hits

## Difficulty

Cruise speed ramps from 1× to **1.5×** over about 90 seconds.

Falling off the road ends the run. Hitting a pillar respawns you on a safe straight runway.

## Stack

Vanilla HTML + CSS + Three.js (CDN import map). No build step.
