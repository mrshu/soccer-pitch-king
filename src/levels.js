// Level data — plain JSON-style objects so new levels are easy to add.
//
// World layout: the goal sits at the origin, opening toward +z.
// x = sideways (negative left, positive right, pitch is -15..15),
// z = distance from the goal line (ball starts at z 10..24).
//
// Level schema:
// {
//   id: number,                       // 1-based, unique
//   ball: [x, z],                     // ball start
//   keeper: {                         // null = empty goal
//     x, z,                           // start position (z ~0.8)
//     speed,                          // lateral m/s (0 = statue)
//     reaction,                       // seconds before he starts tracking
//   },
//   defenders: [{ x, z,               // chunky rival players
//     patrol?: { axis: 'x'|'z', range, speed, phase } }],
//   teammates: [{ x, z }],            // blue friends: reach them and they
//                                     // one-touch shoot at goal
//   walls: [{ x, z, w, h?, d?, ry? }],// bouncy foam walls (ry = yaw rad)
//   assist?: { cone, blend, power },  // aim-assist override (see game.js)
//   star3: 'any'|'curve'|'corner'|'pass'|'wall'|'clean',
//   hint?: 'swipe'|'curve'|'pass',    // ghost-finger tutorial gesture
// }

const K = (x, speed, reaction = 0.3, z = 0.8) => ({ x, z, speed, reaction });

export const LEVELS = [
  // ---- Band 1 (1-5): straight shots, nearly impossible to fail ----
  { id: 1, ball: [0, 11], keeper: null, defenders: [], teammates: [], walls: [],
    star3: 'any', hint: 'swipe' },
  { id: 2, ball: [2, 12], keeper: K(-2.6, 0), defenders: [], teammates: [], walls: [],
    star3: 'any', hint: 'swipe' },
  { id: 3, ball: [-3, 12], keeper: K(2.8, 1.0, 0.5), defenders: [], teammates: [], walls: [],
    star3: 'any' },
  { id: 4, ball: [0, 14], keeper: K(0, 1.8, 0.5), defenders: [], teammates: [], walls: [],
    star3: 'corner' },
  { id: 5, ball: [4, 13], keeper: K(1.6, 2.0, 0.45), defenders: [], teammates: [], walls: [],
    star3: 'corner' },

  // ---- Band 2 (6-10): curve around one defender ----
  { id: 6, ball: [0, 13], keeper: null, defenders: [{ x: 0, z: 7 }], teammates: [], walls: [],
    star3: 'curve', hint: 'curve' },
  { id: 7, ball: [-2, 14], keeper: K(0, 1.8, 0.45), defenders: [{ x: -1.4, z: 8 }], teammates: [], walls: [],
    star3: 'curve', hint: 'curve' },
  { id: 8, ball: [2, 15], keeper: K(-1.2, 2.2, 0.4), defenders: [{ x: 1.5, z: 8 }], teammates: [], walls: [],
    star3: 'curve' },
  { id: 9, ball: [0, 16], keeper: K(0, 2.2, 0.4),
    defenders: [{ x: -1.1, z: 8 }, { x: 1.1, z: 8 }], teammates: [], walls: [],
    star3: 'curve' },
  { id: 10, ball: [-4, 15], keeper: K(0, 2.6, 0.38), defenders: [{ x: -2.4, z: 9 }], teammates: [], walls: [],
    star3: 'curve' },

  // ---- Band 3 (11-15): pass to a teammate, he one-touch shoots ----
  { id: 11, ball: [-3, 14], keeper: K(-2, 2.2, 0.4),
    defenders: [{ x: -3, z: 8.5 }, { x: -1.6, z: 8.5 }],
    teammates: [{ x: 3.5, z: 7 }], walls: [],
    star3: 'pass', hint: 'pass' },
  { id: 12, ball: [3, 16], keeper: K(1.4, 2.4, 0.38),
    defenders: [{ x: 2.6, z: 10 }],
    teammates: [{ x: -3.5, z: 8 }], walls: [],
    star3: 'pass', hint: 'pass' },
  { id: 13, ball: [0, 18], keeper: K(0, 2.6, 0.38),
    defenders: [{ x: 0, z: 12 }, { x: -1.3, z: 11.5 }],
    teammates: [{ x: 4, z: 9 }], walls: [],
    star3: 'pass' },
  { id: 14, ball: [-4, 16], keeper: K(-1.5, 2.8, 0.34),
    defenders: [{ x: -3, z: 10 }, { x: 0, z: 9 }],
    teammates: [{ x: 2.5, z: 6.5 }], walls: [],
    star3: 'pass' },
  { id: 15, ball: [0, 20], keeper: K(0, 3.2, 0.34),
    defenders: [{ x: 0, z: 13 }, { x: -1.6, z: 12 }, { x: 1.6, z: 12 }],
    teammates: [{ x: -4, z: 8 }, { x: 4, z: 8 }], walls: [],
    star3: 'pass' },

  // ---- Band 4 (16-20): the keeper wakes up and moves ----
  { id: 16, ball: [0, 13], keeper: K(0, 3.8, 0.28), defenders: [], teammates: [], walls: [],
    star3: 'corner' },
  { id: 17, ball: [-2, 14], keeper: K(0, 4.0, 0.28), defenders: [{ x: 0, z: 8 }], teammates: [], walls: [],
    star3: 'corner' },
  { id: 18, ball: [3, 15], keeper: K(0, 4.2, 0.26),
    defenders: [{ x: 0, z: 9, patrol: { axis: 'x', range: 2, speed: 1.5, phase: 0 } }],
    teammates: [], walls: [],
    star3: 'corner' },
  { id: 19, ball: [0, 17], keeper: K(0, 3.6, 0.3),
    defenders: [
      { x: -2, z: 10, patrol: { axis: 'x', range: 1.6, speed: 1.8, phase: 0 } },
      { x: 2, z: 10, patrol: { axis: 'x', range: 1.6, speed: 1.8, phase: Math.PI } },
    ],
    teammates: [], walls: [],
    star3: 'corner' },
  { id: 20, ball: [-4, 16], keeper: K(0, 4.2, 0.28),
    defenders: [{ x: -2, z: 9, patrol: { axis: 'x', range: 2.2, speed: 2, phase: 0 } }],
    teammates: [], walls: [],
    star3: 'corner' },

  // ---- Band 5 (21-25): foam walls, banks and crazy angles ----
  { id: 21, ball: [0, 12], keeper: K(0, 2.4, 0.4), defenders: [], teammates: [],
    walls: [{ x: 0, z: 4, w: 3.6, h: 1.2 }],
    star3: 'curve' },
  { id: 22, ball: [-5, 13], keeper: K(1, 2.8, 0.36), defenders: [], teammates: [],
    walls: [{ x: -2, z: 7, w: 4, h: 1.2, ry: 0.5 }],
    star3: 'wall' },
  { id: 23, ball: [5, 15], keeper: K(0, 3.4, 0.32), defenders: [{ x: -1, z: 7 }], teammates: [],
    walls: [{ x: 2.5, z: 6, w: 4, h: 1.2 }],
    star3: 'curve' },
  { id: 24, ball: [0, 16], keeper: K(0, 3.8, 0.3), defenders: [], teammates: [],
    walls: [{ x: -2, z: 10, w: 3.4, h: 1.2 }, { x: 2, z: 7, w: 3.4, h: 1.2 }],
    star3: 'curve' },
  { id: 25, ball: [-6, 11], keeper: K(-1.5, 4, 0.28), defenders: [], teammates: [],
    walls: [{ x: 0.5, z: 5, w: 3, h: 1.2 }],
    star3: 'curve' },

  // ---- Band 6 (26-30): KING CHALLENGES ----
  { id: 26, ball: [0, 22], keeper: K(0, 4.0, 0.3),
    defenders: [{ x: -0.9, z: 14 }, { x: 0.9, z: 14 }], teammates: [], walls: [],
    star3: 'corner' },
  { id: 27, ball: [-5, 18], keeper: K(0, 4.0, 0.3),
    defenders: [{ x: 0, z: 10, patrol: { axis: 'x', range: 3, speed: 2.5, phase: 0 } }],
    teammates: [{ x: 4, z: 8 }], walls: [],
    star3: 'corner' },
  { id: 28, ball: [5, 20], keeper: K(0, 4.2, 0.28), defenders: [], teammates: [],
    walls: [{ x: 0, z: 12, w: 4 }],
    star3: 'curve' },
  { id: 29, ball: [0, 21], keeper: K(0, 4.0, 0.3),
    defenders: [
      { x: -1.5, z: 14, patrol: { axis: 'x', range: 1.4, speed: 2.2, phase: 0 } },
      { x: 0, z: 14, patrol: { axis: 'x', range: 1.4, speed: 2.2, phase: Math.PI } },
      { x: 1.5, z: 14, patrol: { axis: 'x', range: 1.4, speed: 2.2, phase: 0 } },
    ],
    teammates: [], walls: [],
    star3: 'corner' },
  { id: 30, ball: [0, 20], keeper: K(0, 4.6, 0.26),
    defenders: [
      { x: -2, z: 12, patrol: { axis: 'x', range: 2, speed: 2.4, phase: 0 } },
      { x: 2, z: 12, patrol: { axis: 'x', range: 2, speed: 2.4, phase: Math.PI } },
    ],
    teammates: [],
    walls: [{ x: 0, z: 8, w: 3 }],
    star3: 'corner' },
];

// Aim-assist per band: cone (degrees of forgiveness), blend (how hard we
// snap toward a scoring shot), power (auto-fix short/long shots).
export function assistFor(level) {
  if (level.assist) return level.assist;
  const id = level.id;
  if (id <= 5)  return { cone: 16, blend: 1.0, power: true };
  if (id <= 10) return { cone: 11, blend: 0.7, power: true };
  if (id <= 15) return { cone: 10, blend: 0.65, power: true };
  if (id <= 20) return { cone: 8, blend: 0.55, power: true };
  if (id <= 25) return { cone: 7, blend: 0.5, power: true };
  return { cone: 5, blend: 0.4, power: true };
}
