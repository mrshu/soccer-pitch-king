// Bootstrap: scene + UI + game + input, and the render loop.

import { createScene } from './scene.js';
import { createUI } from './ui.js';
import { Game } from './game.js';
import { SwipeInput } from './input.js';
import { unlockAudio } from './audio.js';
import { save } from './save.js';
import { LEVELS } from './levels.js';

const canvas = document.getElementById('gl');
const sceneApi = createScene(canvas);

let game; // created below, after UI

const ui = createUI({
  onPlay() {
    ui.show('map');
  },
  onSelectLevel(i) {
    ui.show('game');
    game.loadLevel(i);
  },
  onHome() {
    ui.show('map');
  },
  onRetry() {
    game.resetAttempt();
  },
  onSkin(id) {
    sceneApi.setSkin(id);
  },
});

game = new Game(sceneApi, ui);
window.__game = game; // debug/testing hook
game.onFinishedAll = () => ui.show('map');

new SwipeInput(canvas, {
  onStart: (p) => game.onDragStart(p),
  onMove: (pts) => game.onDragMove(pts),
  onEnd: (pts) => game.onDragEnd(pts),
  onTap: () => game.onTap(),
});

// iOS needs a user gesture before audio can play.
document.addEventListener('pointerdown', unlockAudio, { once: true });

window.addEventListener('resize', () => sceneApi.resize());
window.addEventListener('orientationchange', () => setTimeout(() => sceneApi.resize(), 250));

ui.show('title');
sceneApi.setSkin(save.skin);
// pretty attract-mode backdrop behind the title: level 1 scene
game.loadLevel(Math.min(save.unlockedIndex(LEVELS.length), LEVELS.length - 1));
ui.hideGhost();

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const t = now / 1000;
  game.update(dt, t);
  sceneApi.update(dt, t);
  sceneApi.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
