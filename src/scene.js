// Three.js world: toy stadium, chunky low-poly players, skinnable ball,
// trail, confetti, aim dots. All assets are procedural (canvas textures
// + primitives) — nothing to download.

import * as THREE from 'three';
import { BALL_R, GOAL_W, GOAL_H, POST_R } from './physics.js';

export const SKINS = [
  { id: 'classic', emoji: '⚽', unlockAt: 0,  trail: 0xffffff },
  { id: 'fire',    emoji: '🔥', unlockAt: 5,  trail: 0xff8830 },
  { id: 'rainbow', emoji: '🌈', unlockAt: 10, trail: 0xff66cc },
  { id: 'robot',   emoji: '🤖', unlockAt: 15, trail: 0x66e0ff },
  { id: 'dino',    emoji: '🦖', unlockAt: 20, trail: 0x7ded4f },
  { id: 'golden',  emoji: '👑', unlockAt: 25, trail: 0xffd700 },
];

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- ball skin materials ----------

function skinMaterial(id) {
  const mk = (draw, opts = {}) => new THREE.MeshStandardMaterial({
    map: canvasTexture(256, draw),
    roughness: opts.roughness ?? 0.55,
    metalness: opts.metalness ?? 0.05,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0.5,
  });

  switch (id) {
    case 'fire':
      return mk((g, s) => {
        const grad = g.createLinearGradient(0, 0, 0, s);
        grad.addColorStop(0, '#ffe14d'); grad.addColorStop(0.5, '#ff8830'); grad.addColorStop(1, '#e6371f');
        g.fillStyle = grad; g.fillRect(0, 0, s, s);
        g.fillStyle = '#ffe14d';
        for (let i = 0; i < 10; i++) {
          const x = (i / 10) * s + 8;
          g.beginPath();
          g.moveTo(x, s * 0.75); g.quadraticCurveTo(x + 12, s * 0.45, x + 4, s * 0.25);
          g.quadraticCurveTo(x + 18, s * 0.5, x + 22, s * 0.75); g.fill();
        }
      }, { emissive: 0xff5510, emissiveIntensity: 0.35 });
    case 'rainbow':
      return mk((g, s) => {
        const cols = ['#ff5a5a', '#ff9f40', '#ffe14d', '#6ef0a2', '#4db3e6', '#b06ef0'];
        cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, (i / cols.length) * s, s, s / cols.length + 1); });
      });
    case 'robot':
      return mk((g, s) => {
        g.fillStyle = '#cfd8e3'; g.fillRect(0, 0, s, s);
        g.strokeStyle = '#7a8aa0'; g.lineWidth = 4;
        for (let i = 0; i <= 4; i++) {
          g.beginPath(); g.moveTo(0, (i / 4) * s); g.lineTo(s, (i / 4) * s); g.stroke();
          g.beginPath(); g.moveTo((i / 4) * s, 0); g.lineTo((i / 4) * s, s); g.stroke();
        }
        g.fillStyle = '#38f2c8';
        for (let i = 0; i < 8; i++) g.fillRect(20 + (i % 4) * 56, 22 + Math.floor(i / 4) * 120, 18, 18);
      }, { metalness: 0.7, roughness: 0.35, emissive: 0x0a3f38, emissiveIntensity: 0.6 });
    case 'dino':
      return mk((g, s) => {
        g.fillStyle = '#5fb43c'; g.fillRect(0, 0, s, s);
        g.fillStyle = '#3f8f28';
        for (let r = 0; r < 5; r++) {
          for (let i = 0; i < 6; i++) {
            g.beginPath();
            g.arc(i * 44 + (r % 2) * 22, r * 52 + 20, 20, Math.PI, 0);
            g.fill();
          }
        }
      });
    case 'golden':
      return mk((g, s) => {
        const grad = g.createLinearGradient(0, 0, s, s);
        grad.addColorStop(0, '#ffe98a'); grad.addColorStop(0.5, '#ffc63a'); grad.addColorStop(1, '#e0960f');
        g.fillStyle = grad; g.fillRect(0, 0, s, s);
        g.fillStyle = '#fff3c4';
        g.beginPath(); g.arc(s * 0.3, s * 0.3, 26, 0, 7); g.fill();
      }, { metalness: 0.85, roughness: 0.25, emissive: 0x664400, emissiveIntensity: 0.4 });
    default: // classic
      return mk((g, s) => {
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
        g.fillStyle = '#20315c';
        for (let r = 0; r < 3; r++) {
          for (let i = 0; i < 4; i++) {
            const x = i * 64 + (r % 2) * 32 + 16, y = r * 84 + 30;
            g.beginPath();
            for (let k = 0; k < 5; k++) {
              const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5;
              const px = x + Math.cos(a) * 22, py = y + Math.sin(a) * 22;
              k ? g.lineTo(px, py) : g.moveTo(px, py);
            }
            g.closePath(); g.fill();
          }
        }
      });
  }
}

// ---------- chunky people ----------

const SKIN_TONES = [0xffd9b0, 0xe8b184, 0xba7d4e, 0x8a5a33];

function makePerson({ shirt, shorts, keeper = false, tone }) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: tone ?? SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)], roughness: 0.7 });
  const shirtM = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.7 });
  const shortsM = new THREE.MeshStandardMaterial({ color: shorts, roughness: 0.7 });
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x20315c, roughness: 0.6 });

  // legs
  for (const sx of [-0.16, 0.16]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.35, 3, 8), shortsM);
    leg.position.set(sx, 0.42, 0);
    g.add(leg);
    const boot = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), dark);
    boot.position.set(sx, 0.12, 0.04);
    boot.scale.set(1, 0.7, 1.3);
    g.add(boot);
  }
  // body
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.5, 4, 10), shirtM);
  body.position.y = 1.0;
  g.add(body);
  // arms
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.42, 3, 8), shirtM);
    if (keeper) {
      arm.position.set(sx * 0.58, 1.25, 0);
      arm.rotation.z = sx * Math.PI / 2.4; // arms up-and-out, ready to save
    } else {
      arm.position.set(sx * 0.44, 1.0, 0);
      arm.rotation.z = sx * 0.35;
    }
    g.add(arm);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(keeper ? 0.16 : 0.11, 8, 6), keeper ? white : skin);
    glove.position.set(sx * (keeper ? 0.92 : 0.55), keeper ? 1.52 : 0.72, 0);
    g.add(glove);
  }
  // head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), skin);
  head.position.y = 1.75;
  g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), dark);
  hair.position.y = 1.78;
  g.add(hair);
  // eyes (facing +z)
  for (const sx of [-0.11, 0.11]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), white);
    eye.position.set(sx, 1.78, 0.26);
    g.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.024, 5, 4), dark);
    pupil.position.set(sx, 1.78, 0.3);
    g.add(pupil);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------- scene assembly ----------

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x7ed4f2);
  scene.fog = new THREE.Fog(0x7ed4f2, 55, 95);

  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);

  // lights
  scene.add(new THREE.HemisphereLight(0xcfeeff, 0x2f9a3c, 0.9));
  const sun = new THREE.DirectionalLight(0xfff4d6, 1.6);
  sun.position.set(-14, 24, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -20; sun.shadow.camera.right = 20;
  sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -6;
  sun.shadow.camera.far = 80;
  scene.add(sun);

  // pitch
  const pitchTex = canvasTexture(1024, (g, s) => {
    g.fillStyle = '#43b649'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#3daa43';
    for (let i = 0; i < 8; i++) if (i % 2) g.fillRect(0, (i / 8) * s, s, s / 8);
    g.strokeStyle = '#ffffff'; g.lineWidth = 7;
    g.strokeRect(s * 0.06, s * 0.02, s * 0.88, s * 0.96);        // touchlines
    const gw = s * 0.5, gd = s * 0.2;                            // penalty box (goal at top)
    g.strokeRect((s - gw) / 2, s * 0.02, gw, gd);
    g.strokeRect((s - gw * 0.5) / 2, s * 0.02, gw * 0.5, gd * 0.45);
    g.beginPath(); g.arc(s / 2, s * 0.02 + gd, s * 0.09, 0, Math.PI); g.stroke();
    g.beginPath(); g.arc(s / 2, s * 0.98, s * 0.14, Math.PI, 2 * Math.PI); g.stroke();
  });
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(38, 46),
    new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.95 })
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.set(0, 0, 14);   // pitch spans z -9..37
  pitch.receiveShadow = true;
  scene.add(pitch);

  // apron around pitch
  const apron = new THREE.Mesh(
    new THREE.CircleGeometry(90, 24),
    new THREE.MeshStandardMaterial({ color: 0x37984d, roughness: 1 })
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.02, 12);
  scene.add(apron);

  // goal
  const goalGroup = new THREE.Group();
  const postM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  for (const px of [-GOAL_W / 2, GOAL_W / 2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(POST_R, POST_R, GOAL_H, 10), postM);
    post.position.set(px, GOAL_H / 2, 0);
    post.castShadow = true;
    goalGroup.add(post);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, GOAL_H * 0.8, 8), postM);
    back.position.set(px, GOAL_H * 0.4, -1.7);
    back.rotation.x = 0.25;
    goalGroup.add(back);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(POST_R, POST_R, GOAL_W + POST_R * 2, 10), postM);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, GOAL_H, 0);
  bar.castShadow = true;
  goalGroup.add(bar);
  // net
  const netTex = canvasTexture(128, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2;
    for (let i = 0; i <= 8; i++) {
      g.beginPath(); g.moveTo((i / 8) * s, 0); g.lineTo((i / 8) * s, s); g.stroke();
      g.beginPath(); g.moveTo(0, (i / 8) * s); g.lineTo(s, (i / 8) * s); g.stroke();
    }
  });
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  const netM = new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const mkNet = (w, h, reps) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), netM.clone());
    m.material.map = netTex.clone();
    m.material.map.repeat.set(reps[0], reps[1]);
    return m;
  };
  const backNet = mkNet(GOAL_W, GOAL_H * 0.9, [7, 3]);
  backNet.position.set(0, GOAL_H * 0.38, -1.75);
  backNet.rotation.x = -0.22;
  goalGroup.add(backNet);
  const topNet = mkNet(GOAL_W, 1.8, [7, 2]);
  topNet.position.set(0, GOAL_H - 0.12, -0.9);
  topNet.rotation.x = -Math.PI / 2 + 0.28;
  goalGroup.add(topNet);
  for (const sx of [-1, 1]) {
    const sideNet = mkNet(1.8, GOAL_H * 0.92, [2, 3]);
    sideNet.position.set(sx * GOAL_W / 2, GOAL_H * 0.42, -0.88);
    sideNet.rotation.y = Math.PI / 2;
    goalGroup.add(sideNet);
  }
  scene.add(goalGroup);

  // stadium crowd: instanced colorful blocks on three stands
  const CROWD_N = 420;
  const crowdGeo = new THREE.BoxGeometry(0.7, 0.9, 0.7);
  const crowdMat = new THREE.MeshLambertMaterial();
  const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, CROWD_N);
  const crowdBase = [];
  const crowdPhase = [];
  const col = new THREE.Color();
  const bright = [0xff5a5a, 0xffc63a, 0x2f6df6, 0x6ef0a2, 0xff9f40, 0xb06ef0, 0xffffff, 0x38f2c8];
  {
    const dummy = new THREE.Object3D();
    let i = 0;
    const placeBank = (count, fn) => {
      for (let k = 0; k < count && i < CROWD_N; k++, i++) {
        const [x, y, z] = fn(k);
        crowdBase.push({ x, y, z });
        crowdPhase.push(Math.random() * Math.PI * 2);
        dummy.position.set(x, y, z);
        dummy.rotation.y = Math.random() * 0.4 - 0.2;
        dummy.updateMatrix();
        crowd.setMatrixAt(i, dummy.matrix);
        crowd.setColorAt(i, col.setHex(bright[Math.floor(Math.random() * bright.length)]));
      }
    };
    // behind goal
    placeBank(180, (k) => {
      const row = Math.floor(k / 30), c = k % 30;
      return [(c - 14.5) * 1.05 + (Math.random() - 0.5) * 0.3, 1.4 + row * 1.15, -6 - row * 1.1];
    });
    // left + right banks
    placeBank(120, (k) => {
      const row = Math.floor(k / 24), c = k % 24;
      return [-21 - row * 1.1, 1.4 + row * 1.15, 2 + c * 1.15];
    });
    placeBank(120, (k) => {
      const row = Math.floor(k / 24), c = k % 24;
      return [21 + row * 1.1, 1.4 + row * 1.15, 2 + c * 1.15];
    });
  }
  crowd.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(crowd);
  // stand slabs under the crowd
  const slabM = new THREE.MeshLambertMaterial({ color: 0x5f77b5 });
  const mkSlab = (w, d, x, z, ry = 0) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(w, 8, d), slabM);
    s.position.set(x, 3.2, z); s.rotation.y = ry;
    s.geometry.translate(0, 0, 0);
    scene.add(s);
    return s;
  };
  mkSlab(36, 9, 0, -10.4);
  mkSlab(9, 30, -24.4, 16);
  mkSlab(9, 30, 24.4, 16);

  // clouds
  const cloudM = new THREE.SpriteMaterial({
    map: canvasTexture(128, (g, s) => {
      g.clearRect(0, 0, s, s);
      g.fillStyle = 'rgba(255,255,255,0.92)';
      for (const [x, y, r] of [[40, 76, 26], [64, 62, 30], [90, 76, 24], [64, 82, 30]]) {
        g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    }),
    transparent: true, depthWrite: false,
  });
  for (const [x, y, z, s] of [[-24, 20, -28, 14], [20, 26, -34, 18], [4, 30, -40, 22], [-34, 24, -10, 12]]) {
    const cl = new THREE.Sprite(cloudM);
    cl.position.set(x, y, z);
    cl.scale.set(s, s * 0.6, 1);
    scene.add(cl);
  }

  // ball
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 22, 16), skinMaterial('classic'));
  ballMesh.castShadow = true;
  scene.add(ballMesh);
  const skinCache = { classic: ballMesh.material };
  let currentSkin = 'classic';

  // trail: instanced fading spheres
  const TRAIL_N = 26;
  const trailMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(BALL_R * 0.75, 8, 6),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    TRAIL_N
  );
  trailMesh.count = 0;
  trailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(trailMesh);
  const trailPts = [];

  // aim guide: white dots along the real 3D arc, plus dark shadow discs
  // on the grass below each one — the widening gap between a dot and its
  // shadow is what tells the player "this shot climbs".
  const DOTS_N = 34;
  const dotsMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.14, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }),
    DOTS_N
  );
  dotsMesh.count = 0;
  dotsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(dotsMesh);
  const shadowDotGeo = new THREE.CircleGeometry(0.16, 10);
  shadowDotGeo.rotateX(-Math.PI / 2);
  const shadowDotsMesh = new THREE.InstancedMesh(
    shadowDotGeo,
    new THREE.MeshBasicMaterial({ color: 0x134a1c, transparent: true, opacity: 0.4, depthWrite: false }),
    DOTS_N
  );
  shadowDotsMesh.count = 0;
  shadowDotsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(shadowDotsMesh);

  // confetti
  const CONF_N = 200;
  const confMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.22, 0.32),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.95 }),
    CONF_N
  );
  confMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  confMesh.visible = false;
  scene.add(confMesh);
  const confetti = [];
  for (let i = 0; i < CONF_N; i++) {
    confetti.push({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rs: 0 });
    confMesh.setColorAt(i, col.setHex(bright[i % bright.length]));
  }
  let confettiTime = 0;

  // dynamic level objects
  const levelGroup = new THREE.Group();
  scene.add(levelGroup);

  const dummy = new THREE.Object3D();
  let celebrating = 0;

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Portrait phones need a wider vertical view to frame ball + goal.
    camera.fov = camera.aspect < 0.8 ? 64 : camera.aspect < 1.3 ? 55 : 46;
    camera.updateProjectionMatrix();
  }

  function buildLevel(level) {
    levelGroup.clear();
    const refs = { defenders: [], teammates: [], keeper: null, player: null, walls: [] };

    for (const d of level.defenders) {
      const p = makePerson({ shirt: 0xff5a5a, shorts: 0xffffff });
      p.position.set(d.x, 0, d.z);
      levelGroup.add(p);
      refs.defenders.push(p);
    }
    for (const t of level.teammates) {
      const p = makePerson({ shirt: 0x6fb1ff, shorts: 0x20315c });
      p.position.set(t.x, 0, t.z);
      p.rotation.y = Math.PI + Math.atan2(-t.x, -t.z); // face the goal
      levelGroup.add(p);
      refs.teammates.push(p);
    }
    if (level.keeper) {
      const p = makePerson({ shirt: 0xffc63a, shorts: 0x20315c, keeper: true });
      p.position.set(level.keeper.x, 0, level.keeper.z);
      levelGroup.add(p);
      refs.keeper = p;
    }
    for (const w of level.walls) {
      const wallTex = canvasTexture(128, (g, s) => {
        g.fillStyle = '#ffb03a'; g.fillRect(0, 0, s, s);
        g.fillStyle = '#ff8830';
        g.fillRect(0, 0, s, 14); g.fillRect(0, s - 14, s, 14);
        g.fillStyle = '#ffffff';
        g.font = 'bold 60px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('★', s / 2, s / 2);
      });
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w.w, w.h || 1.6, w.d || 0.5),
        new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.8 })
      );
      mesh.position.set(w.x, (w.h || 1.6) / 2, w.z);
      mesh.rotation.y = w.ry || 0;
      mesh.castShadow = true;
      levelGroup.add(mesh);
      refs.walls.push(mesh);
    }
    // the kicker, standing just behind the ball
    const kicker = makePerson({ shirt: 0x2f6df6, shorts: 0xffffff });
    kicker.position.set(level.ball[0] + 0.55, 0, level.ball[1] + 0.9);
    kicker.rotation.y = Math.PI + Math.atan2(-level.ball[0] * 0.05, -1); // face goal
    levelGroup.add(kicker);
    refs.player = kicker;

    return refs;
  }

  function setSkin(id) {
    currentSkin = id;
    if (!skinCache[id]) skinCache[id] = skinMaterial(id);
    ballMesh.material = skinCache[id];
    trailMesh.material.color.setHex(SKINS.find((s) => s.id === id)?.trail ?? 0xffffff);
  }

  const trail = {
    push(x, y, z) {
      trailPts.push({ x, y, z });
      if (trailPts.length > TRAIL_N) trailPts.shift();
    },
    clear() { trailPts.length = 0; trailMesh.count = 0; },
    update() {
      trailMesh.count = trailPts.length;
      for (let i = 0; i < trailPts.length; i++) {
        const p = trailPts[i];
        const f = (i + 1) / trailPts.length; // older = smaller
        dummy.position.set(p.x, p.y, p.z);
        dummy.scale.setScalar(f * 0.85);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        trailMesh.setMatrixAt(i, dummy.matrix);
      }
      if (trailPts.length) trailMesh.instanceMatrix.needsUpdate = true;
    },
  };

  const dots = {
    show(path) {
      const n = Math.min(path.length, DOTS_N);
      dotsMesh.count = n;
      shadowDotsMesh.count = n;
      for (let i = 0; i < n; i++) {
        const p = path[i];
        const shrink = 1 - (i / n) * 0.6;
        dummy.position.set(p.x, Math.max(p.y, 0.12), p.z);
        dummy.scale.setScalar(shrink);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        dotsMesh.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x, 0.03, p.z);
        dummy.updateMatrix();
        shadowDotsMesh.setMatrixAt(i, dummy.matrix);
      }
      if (n) {
        dotsMesh.instanceMatrix.needsUpdate = true;
        shadowDotsMesh.instanceMatrix.needsUpdate = true;
      }
    },
    hide() { dotsMesh.count = 0; shadowDotsMesh.count = 0; },
  };

  function confettiBurst(x, y, z) {
    confettiTime = 3.2;
    confMesh.visible = true;
    for (const c of confetti) {
      c.x = x + (Math.random() - 0.5) * 3;
      c.y = y + Math.random() * 2;
      c.z = z + (Math.random() - 0.5) * 2;
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 6;
      c.vx = Math.cos(a) * sp;
      c.vy = 5 + Math.random() * 7;
      c.vz = Math.sin(a) * sp * 0.6;
      c.rx = Math.random() * Math.PI;
      c.ry = Math.random() * Math.PI;
      c.rs = (Math.random() - 0.5) * 10;
    }
  }

  function update(dt, time) {
    // crowd idle sway / celebration bounce
    const amp = celebrating > 0 ? 0.45 : 0.06;
    if (celebrating > 0) celebrating -= dt;
    for (let i = 0; i < CROWD_N; i++) {
      const b = crowdBase[i];
      dummy.position.set(b.x, b.y + Math.abs(Math.sin(time * (celebrating > 0 ? 7 : 1.4) + crowdPhase[i])) * amp, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      crowd.setMatrixAt(i, dummy.matrix);
    }
    crowd.instanceMatrix.needsUpdate = true;

    // confetti
    if (confettiTime > 0) {
      confettiTime -= dt;
      for (let i = 0; i < CONF_N; i++) {
        const c = confetti[i];
        c.vy -= 9 * dt;
        c.vy *= 0.995; c.vx *= 0.99; c.vz *= 0.99;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        c.rx += c.rs * dt; c.ry += c.rs * 0.7 * dt;
        if (c.y < 0.05) { c.y = 0.05; c.vy = 0; c.vx *= 0.9; c.vz *= 0.9; c.rs *= 0.9; }
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(c.rx, c.ry, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        confMesh.setMatrixAt(i, dummy.matrix);
      }
      confMesh.instanceMatrix.needsUpdate = true;
      if (confettiTime <= 0) confMesh.visible = false;
    }

    trail.update();
  }

  function worldToScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return {
      x: (v.x * 0.5 + 0.5) * (canvas.clientWidth || window.innerWidth),
      y: (-v.y * 0.5 + 0.5) * (canvas.clientHeight || window.innerHeight),
    };
  }

  resize();

  return {
    renderer, scene, camera, resize,
    buildLevel, setSkin,
    get skin() { return currentSkin; },
    ballMesh, trail, dots,
    confettiBurst,
    celebrate(seconds = 3) { celebrating = seconds; },
    update, worldToScreen,
    render() { renderer.render(scene, camera); },
  };
}
