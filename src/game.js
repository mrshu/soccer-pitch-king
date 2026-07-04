// Game orchestration: states, kicking, aim assist, keeper AI, stars,
// slow motion, screen shake and celebrations.

import * as THREE from 'three';
import { LEVELS, assistFor } from './levels.js';
import { makeBall, launch, step, simulate, BALL_R, GOAL_W, GOAL_H, STEP_DT } from './physics.js';
import { computeSwipe } from './input.js';
import { SKINS } from './scene.js';
import { save } from './save.js';
import { sfx } from './audio.js';

const GOAL_CENTER = { x: 0, y: 1.0, z: 0 };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class Game {
  constructor(sceneApi, ui) {
    this.s = sceneApi;
    this.ui = ui;
    this.state = 'idle'; // idle | aim | flight | goal | miss
    this.levelIndex = 0;
    this.timescale = 1;
    this.shake = 0;
    this.time = 0;
    this.hintShown = new Set();
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.aiming = false;
    this.lastBounceSfx = 0;
  }

  // ---------- level lifecycle ----------

  loadLevel(index) {
    this.levelIndex = index;
    this.level = LEVELS[index];
    this.refs = this.s.buildLevel(this.level);
    this.s.setSkin(save.skin);
    this.attempts = 0;
    this.missStreak = 0;
    this.goalTapReady = false;
    this.ui.setHUD(this.level.id, save.starsFor(this.level.id));
    this.resetAttempt();
    this.#maybeShowGhost();
  }

  resetAttempt() {
    const lvl = this.level;
    this.ball = makeBall(lvl.ball[0], lvl.ball[1]);

    // physics world (positions are mutated live by patrol/keeper AI)
    this.world = {
      defenders: lvl.defenders.map((d) => ({ x: d.x, z: d.z, r: 0.55, h: 1.9, base: d, spinT: 0 })),
      walls: lvl.walls.map((w) => ({ ...w })),
      teammates: lvl.teammates.map((t) => ({ x: t.x, z: t.z, r: 1.15, used: false })),
      keeper: lvl.keeper
        ? { x: lvl.keeper.x, z: lvl.keeper.z, w: 1.4, h: 2.0, d: 0.7, active: true,
            cfg: lvl.keeper, timer: 0, tracking: false, diving: false, vx: 0 }
        : null,
    };

    this.flags = { spin: 0, wall: false, viaTeammate: false, touched: false };
    this.state = 'aim';
    this.aiming = false;
    this.flightTime = 0;
    this.goalTimer = 0;
    this.goalTapReady = false;
    this.timescale = 1;
    this.kickAnimT = 0;
    this.physAcc = 0;

    this.s.trail.clear();
    this.s.dots.hide();
    this.ui.hideBanner();
    this.#syncMeshes();
    this.#placeAimCamera();
  }

  #placeAimCamera() {
    const b = this.ball;
    const dx = GOAL_CENTER.x - b.x, dz = GOAL_CENTER.z - b.z;
    const dl = Math.hypot(dx, dz) || 1;
    const nx = dx / dl, nz = dz / dl;
    this.camPos.set(clamp(b.x - nx * 7.2, -11, 11), 4.6, b.z - nz * 7.2);
    this.camLook.set(lerp(b.x, 0, 0.45), 1.1, lerp(b.z, 0, 0.45));
    this.s.camera.position.copy(this.camPos);
    this.s.camera.lookAt(this.camLook);
    this.s.camera.updateMatrixWorld();
  }

  #maybeShowGhost() {
    const hint = this.level.hint;
    if (!hint || this.hintShown.has(this.level.id)) return;
    const from = this.s.worldToScreen(this.ball.x, BALL_R, this.ball.z);
    let target, curved = false;
    if (hint === 'pass' && this.level.teammates.length) {
      const t = this.level.teammates[0];
      target = this.s.worldToScreen(t.x, 1, t.z);
    } else {
      target = this.s.worldToScreen(0, 1.2, 0);
      curved = hint === 'curve';
    }
    this.ui.showGhost(from, target, curved);
  }

  // ---------- input ----------

  onDragStart(p) {
    if (this.state === 'miss') { this.resetAttempt(); return; }
    if (this.state !== 'aim') return;
    const bp = this.s.worldToScreen(this.ball.x, BALL_R, this.ball.z);
    const radius = Math.max(110, Math.min(window.innerWidth, window.innerHeight) * 0.22);
    if (Math.hypot(p.x - bp.x, p.y - bp.y) < radius) {
      this.aiming = true;
      this.ui.hideGhost();
      this.hintShown.add(this.level.id);
    }
  }

  onDragMove(points) {
    if (!this.aiming || this.state !== 'aim') return;
    this.ui.drawSwipe(points);
    const sw = computeSwipe(points, window.innerHeight);
    if (!sw) { this.s.dots.hide(); return; }
    const kick = this.#swipeToKick(sw);
    const ball0 = makeBall(this.ball.x, this.ball.z);
    launch(ball0, kick.dirX, kick.dirZ, kick.speed, kick.loft, kick.spin);
    const r = simulate(ball0, this.world, { maxTime: 1.3, keeperMode: 'off', samplePath: true });
    this.s.dots.show(r.path.slice(0, 26)); // soft prediction: only the start
  }

  onDragEnd(points) {
    this.ui.clearSwipe();
    if (!this.aiming || this.state !== 'aim') { this.aiming = false; return; }
    this.aiming = false;
    this.s.dots.hide();
    const sw = computeSwipe(points, window.innerHeight);
    if (!sw || sw.dy > 0.25) return; // ignore downward/failed swipes
    this.#kick(sw);
  }

  onTap() {
    if (this.state === 'miss') { this.resetAttempt(); return; }
    if (this.state === 'goal' && this.goalTapReady) this.#advance();
  }

  #advance() {
    if (this.levelIndex + 1 < LEVELS.length) {
      this.loadLevel(this.levelIndex + 1);
    } else {
      this.onFinishedAll?.();
    }
  }

  // ---------- kicking ----------

  #swipeToKick(sw) {
    // Map screen swipe through the camera so "up" always means "toward
    // where you are looking" even when the camera sits at an angle.
    const cam = this.s.camera;
    const fwd = new THREE.Vector3();
    cam.getWorldDirection(fwd);
    fwd.y = 0; fwd.normalize();
    const right = new THREE.Vector3(fwd.z, 0, -fwd.x).negate(); // camera right on ground
    const up = Math.max(-sw.dy, 0.15); // forward component of the swipe
    const dir = new THREE.Vector3()
      .addScaledVector(right, sw.dx)
      .addScaledVector(fwd, up)
      .normalize();

    const speed = 14 + sw.power * 16;
    const dist = Math.hypot(this.ball.x, this.ball.z);
    const loft = 0.1 + sw.power * 0.22 + (dist > 16 ? 0.03 : 0);
    const spin = sw.curve * 1.05;
    return { dirX: dir.x, dirZ: dir.z, speed, loft, spin };
  }

  #kick(sw) {
    const kick = this.#swipeToKick(sw);
    const assisted = this.#applyAimAssist(kick);
    this._lastKick = { raw: kick, assisted }; // debug/testing hook

    this.attempts += 1;
    this.flags.spin = kick.spin;
    launch(this.ball, assisted.dirX, assisted.dirZ, assisted.speed, assisted.loft, assisted.spin);
    this.state = 'flight';
    this.flightTime = 0;
    this.kickAnimT = 0.4;
    if (this.world.keeper) {
      this.world.keeper.timer = this.world.keeper.cfg.reaction;
      this.world.keeper.tracking = false;
    }
    sfx.kick(sw.power);
    if (sw.power > 0.5) sfx.whoosh();
    if (sw.power > 0.78) this.shake = Math.max(this.shake, 0.25);
  }

  // Search small yaw/power tweaks for one that scores (or completes a
  // pass), then blend toward it. Generous early, subtle late. Repeated
  // misses quietly widen the help — failures stay funny, never dead ends.
  #applyAimAssist(kick) {
    const base = assistFor(this.level);
    const mercy = Math.min(this.missStreak, 4);
    const assist = {
      cone: Math.min(base.cone + mercy * 3, 22),
      blend: Math.min(base.blend + mercy * 0.15, 1),
      power: base.power,
    };
    const yaw = Math.atan2(kick.dirX, -kick.dirZ);
    const tryShot = (yawOff, speedMul) => {
      const b = makeBall(this.ball.x, this.ball.z);
      const y = yaw + yawOff;
      launch(b, Math.sin(y), -Math.cos(y), kick.speed * speedMul, kick.loft, kick.spin);
      return simulate(b, this.world, { keeperMode: 'static' });
    };

    const wantsPass = this.world.teammates.some((t) => !t.used);
    const good = (r) => r.outcome === 'goal' || (wantsPass && r.teammate);

    if (good(tryShot(0, 1))) return kick; // already great — don't touch it

    const coneRad = (assist.cone * Math.PI) / 180;
    const offsets = [];
    for (let d = 2; d <= assist.cone; d += 2) offsets.push((d * Math.PI) / 180, -(d * Math.PI) / 180);
    const speedMuls = assist.power ? [1, 1.12, 0.9, 1.25, 0.82] : [1];

    let best = null;
    outer:
    for (const off of offsets) {
      if (Math.abs(off) > coneRad) continue;
      for (const sm of speedMuls) {
        if (good(tryShot(off, sm))) { best = { off, sm }; break outer; }
      }
    }
    if (!best) {
      // No scoring tweak found — at least fix badly short shots.
      if (assist.power) {
        for (const sm of [1.15, 1.3]) {
          if (good(tryShot(0, sm))) { best = { off: 0, sm }; break; }
        }
      }
      if (!best) return kick;
    }

    // Apply only a blended fraction of the correction. If the softened
    // shot still misses, that's a fair near-miss — drama, not failure.
    // Only after repeated misses (mercy) do we escalate to the full
    // verified candidate so nobody gets truly stuck.
    let off = best.off * assist.blend;
    let sm = lerp(1, best.sm, assist.blend);
    if (this.missStreak >= 2 && !good(tryShot(off, sm))) {
      off = best.off;
      sm = best.sm;
    }
    const newYaw = yaw + off;
    return {
      dirX: Math.sin(newYaw),
      dirZ: -Math.cos(newYaw),
      speed: kick.speed * sm,
      loft: kick.loft,
      spin: kick.spin,
    };
  }

  // Teammate one-touch shot: aim at the corner away from the keeper.
  #teammateShot() {
    const k = this.world.keeper;
    const away = k ? -(Math.sign(k.x) || 1) : (this.ball.x >= 0 ? -1 : 1);
    const cornerX = away * (GOAL_W / 2 - 1.1);
    const dx = cornerX - this.ball.x, dz = -this.ball.z;
    const dist = Math.hypot(dx, dz);
    const speed = clamp(13 + dist * 0.9, 15, 26);
    const loft = 0.1 + dist * 0.006;
    const yaw0 = Math.atan2(dx, -dz);

    // guarantee vs a static keeper with a tiny assist search
    let bestYaw = yaw0, bestSpeed = speed;
    const tryIt = (y, sp) => {
      const b = makeBall(this.ball.x, this.ball.z);
      launch(b, Math.sin(y), -Math.cos(y), sp, loft, 0);
      return simulate(b, this.world, { keeperMode: 'static' }).outcome === 'goal';
    };
    if (!tryIt(yaw0, speed)) {
      search:
      for (let d = 2; d <= 12; d += 2) {
        for (const sgn of [1, -1]) {
          for (const sm of [1, 1.12, 0.9]) {
            const y = yaw0 + (sgn * d * Math.PI) / 180;
            if (tryIt(y, speed * sm)) { bestYaw = y; bestSpeed = speed * sm; break search; }
          }
        }
      }
    }
    launch(this.ball, Math.sin(bestYaw), -Math.cos(bestYaw), bestSpeed, loft, 0);
    this.flags.viaTeammate = true;
    sfx.kick(0.8);
    this.timescale = 0.4; // dramatic beat on the one-touch
  }

  // ---------- outcomes ----------

  #onGoal() {
    this.state = 'goal';
    this.goalTimer = 0;
    this.goalTapReady = false;

    const corner = Math.abs(this.ball.x) > GOAL_W / 2 - 1.8 || this.ball.y > GOAL_H - 1.0;
    const untouched = !this.flags.touched;
    let style = false;
    switch (this.level.star3) {
      case 'any': style = true; break;
      case 'curve': style = Math.abs(this.flags.spin) >= 0.3; break;
      case 'corner': style = corner; break;
      case 'pass': style = this.flags.viaTeammate; break;
      case 'wall': style = this.flags.wall; break;
      case 'clean': style = untouched; break;
    }
    const stars = 1 + (this.attempts === 1 ? 1 : 0) + (style ? 1 : 0);
    const king = stars === 3;

    const before = save.completedCount();
    save.recordStars(this.level.id, stars);
    const after = save.completedCount();
    this.newSkin = SKINS.find((s) => before < s.unlockAt && after >= s.unlockAt) || null;

    this.earnedStars = stars;
    this.ui.setHUD(this.level.id, save.starsFor(this.level.id));
    this.ui.showBanner(king ? 'KING SHOT!' : 'GOAL!', king ? 'king' : '');
    this.ui.flashScreen();
    this.s.confettiBurst(this.ball.x, 1.5, 1.5);
    this.s.celebrate(3);
    this.shake = Math.max(this.shake, king ? 0.5 : 0.3);
    this.timescale = 0.28;
    sfx.cheer(king);
    sfx.goalJingle(king);
    if (this.newSkin) sfx.unlock();
  }

  #onMiss() {
    if (this.state !== 'flight') return;
    this.state = 'miss';
    this.missStreak += 1;
    sfx.miss();
    this.ui.showBanner('TRY AGAIN!', 'miss', 'TAP TO RETRY');
  }

  // ---------- per-frame update ----------

  update(rawDt, time) {
    this.time = time;
    const dt = Math.min(rawDt, 1 / 20);

    // timescale eases back toward its target
    let tsTarget = 1;
    if (this.state === 'flight') {
      const b = this.ball;
      const nearGoal = b.z < 5.5 && b.vz < -2 && !b.inGoal;
      tsTarget = nearGoal ? 0.45 : 1;
    } else if (this.state === 'goal') {
      tsTarget = this.goalTimer < 0.55 ? 0.3 : 1;
    }
    this.timescale = lerp(this.timescale, tsTarget, 1 - Math.pow(0.002, dt));
    const sdt = dt * this.timescale;

    this.#updateActors(sdt, time);

    if (this.state === 'flight') {
      this.flightTime += sdt;
      // fixed-quantum stepping keeps live flight identical to assist sims
      this.physAcc = (this.physAcc || 0) + sdt;
      while (this.physAcc >= STEP_DT && this.state === 'flight') {
        this.physAcc -= STEP_DT;
        const events = step(this.ball, this.world, STEP_DT);
        this.#handleEvents(events);
      }
      if (this.state === 'flight') {
        const sp = Math.hypot(this.ball.vx, this.ball.vy, this.ball.vz);
        if (sp > 2.5) this.s.trail.push(this.ball.x, this.ball.y, this.ball.z);
        if (this.flightTime > 8) this.#onMiss();
      }
    }

    if (this.state === 'goal') {
      this.goalTimer += dt;
      // let the ball settle into the net
      for (let i = 0; i < 2; i++) step(this.ball, this.world, sdt / 2);
      if (!this.goalTapReady && this.goalTimer > 1.1) {
        this.goalTapReady = true;
        const sub = this.newSkin ? `NEW BALL ${this.newSkin.emoji} !` : 'TAP FOR NEXT';
        const starsTxt = '★'.repeat(this.earnedStars) + '☆'.repeat(3 - this.earnedStars);
        this.ui.showBanner(this.earnedStars === 3 ? 'KING SHOT!' : 'GOAL!',
          this.earnedStars === 3 ? 'king' : '', `${starsTxt}  ·  ${sub}`);
      }
    }

    this.#syncMeshes();
    this.#updateCamera(dt);
  }

  #handleEvents(events) {
    for (const ev of events) {
      switch (ev) {
        case 'goal': this.#onGoal(); return;
        case 'post':
          sfx.post(); this.shake = Math.max(this.shake, 0.45); this.flags.touched = true; break;
        case 'save': {
          sfx.saveBall(); this.flags.touched = true; this.shake = Math.max(this.shake, 0.3);
          const k = this.world.keeper; if (k) k.diving = true;
          break;
        }
        case 'defender': {
          sfx.defender(); this.flags.touched = true;
          let bi = 0, bd = 1e9;
          this.world.defenders.forEach((d, i) => {
            const dd = Math.hypot(d.x - this.ball.x, d.z - this.ball.z);
            if (dd < bd) { bd = dd; bi = i; }
          });
          if (this.world.defenders[bi]) this.world.defenders[bi].spinT = 0.7;
          break;
        }
        case 'wall': sfx.bounce(); this.flags.wall = true; this.flags.touched = true; break;
        case 'bounce':
          if (this.time - this.lastBounceSfx > 0.18 && Math.hypot(this.ball.vx, this.ball.vz) > 3) {
            sfx.bounce(); this.lastBounceSfx = this.time;
          }
          break;
        case 'teammate': this.#teammateShot(); break;
        case 'out': case 'rest': this.#onMiss(); return;
      }
    }
  }

  #updateActors(sdt, time) {
    // patrol defenders
    for (const d of this.world.defenders) {
      const pat = d.base.patrol;
      if (pat) {
        const w = pat.speed / Math.max(pat.range, 0.2);
        const v = Math.sin(time * w + (pat.phase || 0)) * pat.range;
        if (pat.axis === 'z') d.z = d.base.z + v; else d.x = d.base.x + v;
      }
      if (d.spinT > 0) d.spinT -= sdt;
    }

    // keeper
    const k = this.world.keeper;
    if (k) {
      const cfg = k.cfg;
      if (this.state === 'aim') {
        k.x = cfg.x + Math.sin(time * 1.4) * Math.min(0.45, cfg.speed * 0.12);
        k.diving = false;
        k.w = 1.4;
      } else if (this.state === 'flight') {
        if (!k.tracking) {
          k.timer -= sdt;
          if (k.timer <= 0) k.tracking = true;
        }
        if (k.tracking && !k.diving && this.ball.vz < -0.5) {
          const mercy = Math.pow(0.88, Math.min(this.missStreak, 4));
          const tHit = Math.max(0, (this.ball.z - k.z) / -this.ball.vz);
          // keepers misjudge curl — that's the fun
          const rawPredX = this.ball.x + this.ball.vx * tHit * 0.85;
          const predX = clamp(rawPredX, -(GOAL_W / 2 - 0.5), GOAL_W / 2 - 0.5);
          const dx = predX - k.x;
          const mv = clamp(dx, -cfg.speed * mercy * sdt, cfg.speed * mercy * sdt);
          k.x += mv;
          // keepers can't slide across the whole goal — corners stay open
          k.x = clamp(k.x, cfg.x - 1.7, cfg.x + 1.7);
          k.vx = mv / Math.max(sdt, 1e-4);
          // Dive only for shots that are on target AND need a stretch.
          // Close balls are caught standing; wide balls just get watched.
          const onTarget = Math.abs(rawPredX) < GOAL_W / 2 + 0.2;
          if (this.ball.z < 5 && onTarget && Math.abs(dx) > 0.9 && Math.abs(dx) < 3.0) {
            // commit to the dive: stop tracking, so late curl wins
            k.diving = true;
            k.diveDir = Math.sign(dx) || 1;
            k.w = 2.0;
            k.x = clamp(k.x + clamp(dx, -1.0, 1.0) * 0.5, cfg.x - 2.1, cfg.x + 2.1);
          }
        }
      }
    }
  }

  #syncMeshes() {
    const r = this.refs;
    if (!r) return;

    this.s.ballMesh.position.set(this.ball.x, this.ball.y, this.ball.z);
    // roll the ball along its travel
    const vx = this.ball.vx, vz = this.ball.vz;
    const sp = Math.hypot(vx, vz);
    if (sp > 0.2) {
      const axis = new THREE.Vector3(vz / sp, 0, -vx / sp);
      this.s.ballMesh.rotateOnWorldAxis(axis, (sp * 0.016) / BALL_R);
    }

    this.world.defenders.forEach((d, i) => {
      const m = r.defenders[i];
      if (!m) return;
      m.position.set(d.x, 0, d.z);
      if (d.spinT > 0) m.rotation.y += 0.25; // comic pirouette after a block
      else m.rotation.y = 0;
    });

    this.world.teammates.forEach((t, i) => {
      const m = r.teammates[i];
      if (!m) return;
      m.position.y = t.used ? Math.abs(Math.sin(this.time * 10)) * 0.3 : 0; // happy hop
    });

    const k = this.world.keeper;
    if (k && r.keeper) {
      r.keeper.position.x = k.x;
      const lean = clamp((k.vx || 0) / Math.max(k.cfg.speed, 1), -1, 1);
      r.keeper.rotation.z = k.diving ? -(k.diveDir || 1) * 0.9 : -lean * 0.25;
      r.keeper.position.y = k.diving ? -0.35 : 0;
    }

    if (this.kickAnimT > 0) {
      this.kickAnimT -= 0.016;
      const u = clamp(1 - this.kickAnimT / 0.4, 0, 1);
      r.player.position.y = Math.sin(u * Math.PI) * 0.4;
    }

    // goal celebration: kicker spins with arms of joy
    if (this.state === 'goal') {
      r.player.rotation.y += 0.15;
      r.player.position.y = Math.abs(Math.sin(this.time * 8)) * 0.5;
    }
  }

  #updateCamera(dt) {
    const cam = this.s.camera;
    let targetPos = this.camPos;
    let look = this.camLook;

    if (this.state === 'flight') {
      look = new THREE.Vector3(
        lerp(this.ball.x, 0, 0.5),
        lerp(this.ball.y, 1.2, 0.5),
        lerp(this.ball.z, 0, 0.5),
      );
    } else if (this.state === 'goal') {
      targetPos = new THREE.Vector3(clamp(this.ball.x * 0.4, -5, 5), 2.8, 8.5);
      look = new THREE.Vector3(this.ball.x * 0.5, 1.0, 0);
    }

    cam.position.lerp(targetPos, 1 - Math.pow(0.001, dt));
    const cur = new THREE.Vector3();
    cam.getWorldDirection(cur);
    const desired = look.clone().sub(cam.position).normalize();
    cur.lerp(desired, 1 - Math.pow(0.0005, dt)).normalize();
    cam.lookAt(cam.position.clone().add(cur));

    if (this.shake > 0.003) {
      cam.position.x += (Math.random() - 0.5) * this.shake;
      cam.position.y += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.pow(0.0018, dt);
    } else {
      this.shake = 0;
    }
    cam.updateMatrixWorld();
  }
}
