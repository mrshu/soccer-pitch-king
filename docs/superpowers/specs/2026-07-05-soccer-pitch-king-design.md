# Soccer Pitch King — Design

Mobile-first WebGL arcade soccer puzzle for kids 6–8. Swipe from the ball to
pass, curve and shoot. 30 handcrafted levels, local save, procedural audio,
original cartoon-toy visuals. No network, no accounts, no tracking.

## Aesthetic direction

"Saturday-morning toy stadium": chunky low-poly players (capsule bodies,
sphere heads), oversized ball, saturated palette — grass `#43b649`,
sky `#7ed4f2`, crown gold `#ffc63a`, team blue `#2f6df6`, rival coral
`#ff5a5a`. UI is big rounded chips with thick dark-navy outlines and hard
drop shadows; typography is `ui-rounded` / Arial Rounded MT Bold (system
fonts, zero downloads). Icons over text; all copy is 1–3 words.

## Tech

- Plain ES modules, no build step. Three.js r164 vendored at
  `vendor/three.module.min.js`, mapped via import map.
- Serve statically; works offline once loaded.
- Portrait-first, resizes to any viewport; pointer events unify touch/mouse.

## Modules

| File | Purpose |
|---|---|
| `index.html` + `styles.css` | Shell, canvas, DOM UI overlays |
| `src/levels.js` | Level schema docs + 30 level JSON objects |
| `src/save.js` | localStorage save (stars, unlocks, skin, mute) |
| `src/audio.js` | WebAudio procedural SFX + goal jingle, mute |
| `src/input.js` | Pointer swipe capture → {dir, power, curve} |
| `src/physics.js` | Ball sim: gravity, drag, Magnus curl, bounces, collisions (posts, defenders, keeper, walls, teammate proximity, goal plane). Reused for live flight, path prediction and aim-assist search |
| `src/scene.js` | Three.js world: pitch, stadium crowd, goal, chunky players, ball skins, trail, confetti |
| `src/game.js` | State machine, keeper AI, aim assist, stars, slow-mo, shake |
| `src/ui.js` | Title, level map, HUD, celebration/miss overlays, ghost finger |
| `src/main.js` | Bootstrap + rAF loop |

## Core mechanics

- **Kick**: swipe direction → yaw; swipe length/speed → power (speed 14–30);
  loft auto-derived from power so kids never manage elevation; swipe
  curvature (midpoint deviation from chord) → side-spin in [-1, 1], applied
  as Magnus lateral acceleration.
- **Prediction**: while dragging, run a short collision-light sim and show
  ~0.9 s of fading dots.
- **Aim assist**: after release, sim the real shot; if it misses, re-sim a
  fan of small yaw offsets (± cone) and power tweaks and blend toward the
  nearest scoring/pass-completing variant. Cone and blend strength start
  huge (levels 1–5 nearly cannot miss) and shrink with level band.
- **Teammate pass**: ball entering a teammate's radius triggers an automatic
  one-touch shot at goal (same assist machinery), keeping one-swipe play.
- **Keeper AI**: reaction delay + max speed per level; tracks projected
  intercept x, dives near the ball; deflections are bouncy and funny.
- **Miss = instant retry**: tap anywhere resets the scene immediately.

## Level bands (30 levels)

1–5 straight shots · 6–10 curve around a defender · 11–15 pass then shoot ·
16–20 moving keeper · 21–25 walls/deflection/angles · 26–30 king challenges.
One new idea per band; difficulty via keeper speed/reaction, defender
patrols, shrinking assist.

## Stars & progression

Star 1 = goal. Star 2 = first attempt. Star 3 = style (curve ≥ threshold,
top-corner finish, or untouched shot) → "KING SHOT!". Crowns total unlocks
ball skins (fire, rainbow, robot, dino, golden) at completed-level
milestones 6/12/18/24/30. Save key `spk_save_v1`.

## Game feel

Curved additive trail, slow-mo near goal mouth and on near misses, screen
shake on power shots and post clangs, confetti + crowd bounce + crown spin
on goals, bigger blast for KING SHOT. Audio is all synthesized WebAudio:
kick thump, whoosh, post clang, keeper thud, crowd swell, goal arpeggio.
