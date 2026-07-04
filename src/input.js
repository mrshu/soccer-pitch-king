// Unified touch/mouse swipe capture. Emits raw point trails; the game
// decides what a swipe means (kick, tap-to-retry, etc).

export class SwipeInput {
  constructor(el, handlers) {
    this.el = el;
    this.handlers = handlers; // { onStart(p), onMove(points), onEnd(points), onTap(p) }
    this.points = [];
    this.active = false;
    this.pointerId = null;

    el.addEventListener('pointerdown', (e) => this.#down(e));
    el.addEventListener('pointermove', (e) => this.#move(e));
    el.addEventListener('pointerup', (e) => this.#up(e));
    el.addEventListener('pointercancel', (e) => this.#up(e));
  }

  #pt(e) { return { x: e.clientX, y: e.clientY, t: performance.now() }; }

  #down(e) {
    if (this.active) return;
    this.active = true;
    this.pointerId = e.pointerId;
    this.el.setPointerCapture?.(e.pointerId);
    this.points = [this.#pt(e)];
    this.handlers.onStart?.(this.points[0]);
  }

  #move(e) {
    if (!this.active || e.pointerId !== this.pointerId) return;
    const p = this.#pt(e);
    const last = this.points[this.points.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) < 2) return;
    this.points.push(p);
    if (this.points.length > 64) this.points.splice(1, 1); // keep first point
    this.handlers.onMove?.(this.points);
  }

  #up(e) {
    if (!this.active || e.pointerId !== this.pointerId) return;
    this.active = false;
    this.points.push(this.#pt(e));
    const pts = this.points;
    const dist = Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].y - pts[0].y);
    if (dist < 12) this.handlers.onTap?.(pts[0]);
    else this.handlers.onEnd?.(pts);
    this.points = [];
  }
}

// Turn a point trail into kick parameters.
// Returns null for too-short swipes, else:
//   { dx, dy }  normalized screen direction (dy < 0 means "up")
//   power       0..1 from swipe length + flick speed
//   curve       -1..1 signed bow of the swipe (right bulge = +)
export function computeSwipe(points, viewH) {
  const a = points[0];
  const b = points[points.length - 1];
  const chordX = b.x - a.x;
  const chordY = b.y - a.y;
  const chord = Math.hypot(chordX, chordY);
  if (chord < 24) return null;

  // Power: mostly swipe length, sweetened by flick speed.
  const lenPower = Math.min(chord / (viewH * 0.55), 1);
  const dt = Math.max((b.t - a.t) / 1000, 0.03);
  const speedPower = Math.min(chord / dt / (viewH * 3.2), 1);
  const power = Math.min(lenPower * 0.7 + speedPower * 0.45, 1);

  // Curve: max signed perpendicular deviation of the trail from the chord,
  // normalized by chord length. Screen y grows downward, so flip the sign
  // to make "swipe bows to the right" positive.
  let maxDev = 0;
  const inv = 1 / chord;
  for (let i = 1; i < points.length - 1; i++) {
    const px = points[i].x - a.x;
    const py = points[i].y - a.y;
    const cross = (chordX * py - chordY * px) * inv;
    if (Math.abs(cross) > Math.abs(maxDev)) maxDev = cross;
  }
  let curve = -maxDev / (chord * 0.35);
  curve = Math.max(-1, Math.min(1, curve));
  if (Math.abs(curve) < 0.12) curve = 0; // dead zone: straight means straight

  return { dx: chordX / chord, dy: chordY / chord, power, curve };
}
