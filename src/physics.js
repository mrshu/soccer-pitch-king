// Arcade ball physics: gravity, drag, Magnus curl, bouncy collisions.
// One stepper serves live flight, the aim-assist search and the dotted
// path preview, so what you see is what the ball does.

export const BALL_R = 0.38;          // oversized cartoon ball
export const STEP_DT = 1 / 240;      // fixed physics quantum — live flight and
                                     // aim-assist sims must integrate identically
export const GOAL_W = 7.2;
export const GOAL_H = 2.6;
export const POST_R = 0.14;

const GRAVITY = -16;                 // slightly floaty = kid-friendly arcs
const DRAG = 0.14;
const MAGNUS = 0.55;                 // curl strength per unit spin
const BOUNCE_GROUND = 0.52;
const NET_Z = -1.7;                  // net depth behind the goal line

export function makeBall(x, z) {
  return {
    x, y: BALL_R, z,
    vx: 0, vy: 0, vz: 0,
    spin: 0,
    restTime: 0,
    inGoal: false,
  };
}

export function launch(ball, dirX, dirZ, speed, loft, spin) {
  const h = Math.hypot(dirX, dirZ) || 1;
  const cos = Math.cos(loft), sin = Math.sin(loft);
  ball.vx = (dirX / h) * speed * cos;
  ball.vz = (dirZ / h) * speed * cos;
  ball.vy = speed * sin;
  ball.spin = spin;
  ball.restTime = 0;
  ball.inGoal = false;
}

// world: {
//   defenders: [{x, z, r, h}], walls: [{x, z, w, h, d, ry}],
//   teammates: [{x, z, r, used}], keeper: {x, z, w, h, d, active} | null,
// }
// Returns a list of event strings; may push at most one of each per step.
export function step(ball, world, dt) {
  const events = [];
  if (dt <= 0) return events;

  // Forces
  ball.vy += GRAVITY * dt;
  const drag = Math.max(0, 1 - DRAG * dt);
  ball.vx *= drag; ball.vy *= drag; ball.vz *= drag;

  // Magnus curl: sideways acceleration perpendicular to horizontal velocity,
  // a = spin * MAGNUS * (-vz, 0, vx). Scales naturally with ball speed.
  const hSpeed = Math.hypot(ball.vx, ball.vz);
  if (hSpeed > 1 && Math.abs(ball.spin) > 0.01 && !ball.inGoal) {
    ball.vx += ball.spin * MAGNUS * -ball.vz * dt;
    ball.vz += ball.spin * MAGNUS * ball.vx * dt;
  }

  const prevZ = ball.z;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Ground
  if (ball.y < BALL_R) {
    ball.y = BALL_R;
    if (ball.vy < -0.8) {
      ball.vy = -ball.vy * BOUNCE_GROUND;
      ball.vx *= 0.85; ball.vz *= 0.85; ball.spin *= 0.75;
      events.push('bounce');
    } else {
      ball.vy = 0;
      const roll = Math.max(0, 1 - 1.6 * dt); // rolling friction
      ball.vx *= roll; ball.vz *= roll;
    }
  }

  // Goal-line crossing
  if (!ball.inGoal && prevZ > 0 && ball.z <= 0) {
    if (Math.abs(ball.x) < GOAL_W / 2 - POST_R && ball.y < GOAL_H - POST_R && ball.y > 0) {
      ball.inGoal = true;
      events.push('goal');
    }
  }

  // Inside the net: heavy damping + back-net stop
  if (ball.inGoal) {
    const damp = Math.max(0, 1 - 6 * dt);
    ball.vx *= damp; ball.vy *= damp; ball.vz *= damp;
    if (ball.z < NET_Z) { ball.z = NET_Z; ball.vz = Math.abs(ball.vz) * 0.2; }
    if (Math.abs(ball.x) > GOAL_W / 2 - BALL_R) {
      ball.x = Math.sign(ball.x) * (GOAL_W / 2 - BALL_R);
      ball.vx *= -0.2;
    }
    if (ball.y > GOAL_H - BALL_R && ball.z < 0) { ball.y = GOAL_H - BALL_R; ball.vy = -Math.abs(ball.vy) * 0.2; }
    return events;
  }

  // Posts + crossbar (only near the goal plane)
  if (Math.abs(ball.z) < 0.6) {
    for (const px of [-GOAL_W / 2, GOAL_W / 2]) {
      if (ball.y < GOAL_H + 0.3) {
        const dx = ball.x - px, dz = ball.z - 0;
        const d = Math.hypot(dx, dz);
        if (d < BALL_R + POST_R && d > 1e-4) {
          const nx = dx / d, nz = dz / d;
          const dot = ball.vx * nx + ball.vz * nz;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx; ball.vz -= 2 * dot * nz;
            ball.vx *= 0.7; ball.vz *= 0.7;
            events.push('post');
          }
          const push = BALL_R + POST_R - d;
          ball.x += nx * push; ball.z += nz * push;
        }
      }
    }
    // Crossbar: horizontal cylinder along x at (y=GOAL_H, z=0)
    if (Math.abs(ball.x) < GOAL_W / 2 + 0.3) {
      const dy = ball.y - GOAL_H, dz = ball.z;
      const d = Math.hypot(dy, dz);
      if (d < BALL_R + POST_R && d > 1e-4) {
        const ny = dy / d, nz = dz / d;
        const dot = ball.vy * ny + ball.vz * nz;
        if (dot < 0) {
          ball.vy -= 2 * dot * ny; ball.vz -= 2 * dot * nz;
          ball.vy *= 0.7; ball.vz *= 0.7;
          events.push('post');
        }
        const push = BALL_R + POST_R - d;
        ball.y += ny * push; ball.z += nz * push;
      }
    }
  }

  // Defenders: bouncy cylinders
  for (const d of world.defenders) {
    const r = (d.r || 0.55) + BALL_R;
    const dx = ball.x - d.x, dz = ball.z - d.z;
    const dist = Math.hypot(dx, dz);
    if (dist < r && ball.y < (d.h || 1.9) && dist > 1e-4) {
      const nx = dx / dist, nz = dz / dist;
      const dot = ball.vx * nx + ball.vz * nz;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx; ball.vz -= 2 * dot * nz;
        ball.vx *= 0.55; ball.vz *= 0.55;
        ball.vy = Math.max(ball.vy, 2.2); // comic pop-up
        ball.spin *= 0.5;
        events.push('defender');
      }
      const push = r - dist;
      ball.x += nx * push; ball.z += nz * push;
    }
  }

  // Foam walls: oriented boxes, extra bouncy
  for (const w of world.walls) {
    const hw = w.w / 2, hh = w.h || 1.6, hd = (w.d || 0.5) / 2;
    const cos = Math.cos(-(w.ry || 0)), sin = Math.sin(-(w.ry || 0));
    // into wall-local frame
    let lx = ball.x - w.x, lz = ball.z - w.z;
    const rx = lx * cos - lz * sin;
    const rz = lx * sin + lz * cos;
    if (ball.y < hh + BALL_R) {
      const cx = Math.max(-hw, Math.min(hw, rx));
      const cz = Math.max(-hd, Math.min(hd, rz));
      const ddx = rx - cx, ddz = rz - cz;
      let dist = Math.hypot(ddx, ddz);
      let nxL, nzL;
      if (dist < 1e-4) { // ball center inside the box: push out the thin side
        nxL = 0; nzL = rz >= 0 ? 1 : -1; dist = 0;
      } else {
        nxL = ddx / dist; nzL = ddz / dist;
      }
      if (dist < BALL_R) {
        // back to world frame
        const c2 = Math.cos(w.ry || 0), s2 = Math.sin(w.ry || 0);
        const nx = nxL * c2 - nzL * s2;
        const nz = nxL * s2 + nzL * c2;
        const dot = ball.vx * nx + ball.vz * nz;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx; ball.vz -= 2 * dot * nz;
          ball.vx *= 0.78; ball.vz *= 0.78; // springy foam
          events.push('wall');
        }
        const push = BALL_R - dist + 0.01;
        ball.x += nx * push; ball.z += nz * push;
      }
    }
  }

  // Keeper: a padded box that swats the ball away
  const k = world.keeper;
  if (k && k.active !== false) {
    const hw = (k.w || 1.4) / 2, hh = k.h || 2.0, hd = (k.d || 0.7) / 2;
    const cx = Math.max(k.x - hw, Math.min(k.x + hw, ball.x));
    const cy = Math.max(0, Math.min(hh, ball.y));
    const cz = Math.max(k.z - hd, Math.min(k.z + hd, ball.z));
    const dx = ball.x - cx, dy = ball.y - cy, dz = ball.z - cz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < BALL_R && ball.vz < 0) {
      // punch it up-field with some chaos-free consistency
      const away = Math.sign(ball.x - k.x) || (Math.random() < 0.5 ? -1 : 1);
      const sp = Math.max(Math.hypot(ball.vx, ball.vz) * 0.45, 4);
      ball.vx = away * sp * 0.8;
      ball.vz = Math.abs(ball.vz) * 0.4 + 3;
      ball.vy = Math.max(ball.vy * -0.3, 2.5);
      ball.spin = 0;
      events.push('save');
    }
  }

  // Teammates: trigger zone (game consumes 'teammate' and re-kicks)
  for (const tm of world.teammates) {
    if (tm.used) continue;
    const dx = ball.x - tm.x, dz = ball.z - tm.z;
    if (Math.hypot(dx, dz) < (tm.r || 1.15) && ball.y < 1.6) {
      tm.used = true;
      events.push('teammate');
    }
  }

  // Out of play
  if (ball.z < -2.5 || Math.abs(ball.x) > 16.5 || ball.z > 36 || ball.y > 30) {
    events.push('out');
  }

  // At rest
  const sNow = Math.hypot(ball.vx, ball.vy, ball.vz);
  if (sNow < 0.5 && ball.y <= BALL_R + 0.01) {
    ball.restTime += dt;
    if (ball.restTime > 0.45) events.push('rest');
  } else {
    ball.restTime = 0;
  }

  return events;
}

// Clone helpers so simulations never disturb the live world.
export function cloneWorld(world) {
  return {
    defenders: world.defenders.map((d) => ({ ...d })),
    walls: world.walls.map((w) => ({ ...w })),
    teammates: world.teammates.map((t) => ({ ...t })),
    keeper: world.keeper ? { ...world.keeper } : null,
  };
}

// Fast headless sim. Returns outcome + a sampled path for previews.
// keeperMode: 'static' (assist search) | 'off' (preview dots)
export function simulate(startBall, world, { maxTime = 3.0, keeperMode = 'static', samplePath = false } = {}) {
  const ball = { ...startBall };
  const w = cloneWorld(world);
  if (keeperMode === 'off') w.keeper = null;
  const dt = STEP_DT;
  const path = [];
  let outcome = 'none';
  let teammate = false;
  let bestMiss = Infinity; // horizontal distance to goal mouth center when crossing / closest

  for (let t = 0; t < maxTime; t += dt) {
    const evs = step(ball, w, dt);
    if (samplePath && (path.length === 0 || t % (1 / 30) < dt)) {
      path.push({ x: ball.x, y: ball.y, z: ball.z });
    }
    if (ball.z < 1.5 && ball.z > -0.5) {
      const missX = Math.max(0, Math.abs(ball.x) - GOAL_W / 2);
      const missY = Math.max(0, ball.y - GOAL_H);
      bestMiss = Math.min(bestMiss, Math.hypot(missX, missY));
    }
    if (evs.includes('teammate')) teammate = true;
    if (evs.includes('goal')) { outcome = 'goal'; break; }
    if (evs.includes('save')) { outcome = 'save'; break; }
    if (evs.includes('out')) { outcome = 'out'; break; }
    if (evs.includes('rest')) { outcome = 'rest'; break; }
  }
  return { outcome, teammate, bestMiss, path, endBall: ball };
}
