# ⚽👑 Soccer Pitch King

A mobile-first WebGL arcade soccer puzzle for kids (6–8). Swipe from the
ball to pass, curve and shoot past chunky defenders and a springy
goalkeeper. 30 handcrafted levels, ball skins, confetti, crowd — all
original assets, generated procedurally at runtime. No ads, no accounts,
no network calls after load.

## Run it

Any static file server works:

```bash
python3 -m http.server 8000
# open http://localhost:8000 on your phone or desktop
```

(ES modules require http:// — opening `index.html` via `file://` won't work.)

## How to play

- **Drag from the ball** and let go to kick.
- Swipe **direction** aims, swipe **length/speed** sets power, a **curved
  swipe** bends the ball.
- After a miss, **tap anywhere** to retry instantly.
- ★ score a goal · ★★ first try · ★★★ style (curve, corner, pass, bank —
  varies per level) → "KING SHOT!"
- Finishing levels unlocks ball skins (🔥 🌈 🤖 🦖 👑) in the ⚽ menu.

## Project layout

| Path | What it is |
|---|---|
| `index.html`, `styles.css` | Shell + cartoon UI |
| `src/levels.js` | **Level data as plain JSON objects** — schema documented at the top of the file; add a level by appending an object |
| `src/physics.js` | Arcade ball sim (gravity, Magnus curl, bounces) shared by live flight, the aim-assist search and the path preview |
| `src/game.js` | State machine, keeper AI, aim assist, stars, slow-mo |
| `src/scene.js` | Three.js stadium, players, ball skins, confetti |
| `src/input.js` | Touch/mouse swipe capture |
| `src/audio.js` | All-synthesized WebAudio SFX |
| `src/save.js` | localStorage progress (`spk_save_v1`) |
| `vendor/three.module.min.js` | Three.js r164 (vendored, MIT) |

## Design notes

- Aim assist simulates the real shot on release; if it misses, it searches
  small yaw/power tweaks inside a per-band cone and applies a verified
  scoring correction. Levels 1–5 are nearly impossible to fail; the cone
  shrinks as bands progress.
- Repeated misses quietly widen the assist and calm the keeper — there are
  no dead ends.
- Physics steps at a fixed 1/240 s quantum in both live flight and the
  assist simulator so predictions never lie.
