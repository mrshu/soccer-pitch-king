// DOM UI: title, level map, skins, HUD, banners, ghost-finger tutorial.
// Icons over words; every label is 1-3 short words.

import { LEVELS } from './levels.js';
import { SKINS } from './scene.js';
import { save } from './save.js';
import { sfx, setMuted, isMuted, unlockAudio } from './audio.js';

const $ = (id) => document.getElementById(id);

export function createUI(handlers) {
  // handlers: { onPlay, onSelectLevel(i), onHome, onRetry, onSkin(id) }
  const el = {
    title: $('title'), map: $('map'), skins: $('skins'), hud: $('hud'),
    banner: $('banner'), bannerText: $('banner-text'), subbanner: $('subbanner'),
    ghost: $('ghost'), levelGrid: $('level-grid'), skinGrid: $('skin-grid'),
    hudLevel: $('hud-level'), hudStars: $('hud-stars'), crownCount: $('crown-count'),
    muteBtn: $('btn-mute-title'),
  };

  const flash = document.createElement('div');
  flash.className = 'flash';
  $('app').appendChild(flash);

  function syncMute() { el.muteBtn.textContent = isMuted() ? '🔇' : '🔊'; }
  syncMute();

  el.muteBtn.addEventListener('click', () => {
    unlockAudio();
    setMuted(!isMuted());
    syncMute();
    sfx.tap();
  });

  $('btn-play').addEventListener('click', () => { unlockAudio(); sfx.tap(); handlers.onPlay(); });
  $('btn-home').addEventListener('click', () => { sfx.tap(); show('title'); });
  $('btn-back').addEventListener('click', () => { sfx.tap(); handlers.onHome(); });
  $('btn-retry').addEventListener('click', () => { sfx.tap(); handlers.onRetry(); });
  $('btn-skins').addEventListener('click', () => { sfx.tap(); openSkins(); });
  $('btn-skins-close').addEventListener('click', () => { sfx.tap(); el.skins.classList.add('hidden'); });

  function show(screen) {
    // screens: 'title' | 'map' | 'game'
    el.title.classList.toggle('hidden', screen !== 'title');
    el.map.classList.toggle('hidden', screen !== 'map');
    el.hud.classList.toggle('hidden', screen !== 'game');
    if (screen !== 'game') { hideBanner(); hideGhost(); }
    if (screen === 'map') buildMap();
  }

  const BAND_TAGS = { 6: '🌀', 11: '🤝', 16: '🧤', 21: '🧱', 26: '👑' };

  function buildMap() {
    el.crownCount.textContent = String(save.totalStars());
    el.levelGrid.innerHTML = '';
    const unlockedIdx = save.unlockedIndex(LEVELS.length);
    LEVELS.forEach((lvl, i) => {
      const btn = document.createElement('button');
      const stars = save.starsFor(lvl.id);
      const locked = i > unlockedIdx;
      btn.className = 'lvl-btn' + (locked ? ' locked' : stars > 0 ? ' done' : '');
      if (locked) {
        btn.innerHTML = '🔒';
      } else {
        btn.innerHTML = `<span>${lvl.id}</span><span class="mini-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>`;
        btn.addEventListener('click', () => { sfx.tap(); handlers.onSelectLevel(i); });
      }
      if (BAND_TAGS[lvl.id]) btn.insertAdjacentHTML('beforeend', `<span class="band-tag">${BAND_TAGS[lvl.id]}</span>`);
      el.levelGrid.appendChild(btn);
    });
  }

  function openSkins() {
    el.skinGrid.innerHTML = '';
    const done = save.completedCount();
    for (const skin of SKINS) {
      const locked = done < skin.unlockAt;
      const btn = document.createElement('button');
      btn.className = 'skin-btn' + (locked ? ' locked' : '') + (save.skin === skin.id ? ' selected' : '');
      btn.innerHTML = locked
        ? `<span>${skin.emoji}</span><span class="skin-lock">🔒 ${skin.unlockAt}</span>`
        : `<span>${skin.emoji}</span>`;
      if (!locked) {
        btn.addEventListener('click', () => {
          sfx.tap();
          save.skin = skin.id;
          handlers.onSkin(skin.id);
          openSkins(); // refresh selection ring
        });
      }
      el.skinGrid.appendChild(btn);
    }
    el.skins.classList.remove('hidden');
  }

  function setHUD(levelId, stars) {
    el.hudLevel.textContent = String(levelId);
    el.hudStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  }

  let bannerTimer = 0;
  function showBanner(text, cls = '', sub = null) {
    clearTimeout(bannerTimer);
    el.bannerText.textContent = text;
    el.banner.className = 'banner ' + cls;
    el.banner.classList.remove('hidden');
    if (sub) {
      el.subbanner.textContent = sub;
      el.subbanner.classList.remove('hidden');
    } else {
      el.subbanner.classList.add('hidden');
    }
  }
  function hideBanner() {
    el.banner.classList.add('hidden');
    el.subbanner.classList.add('hidden');
  }

  function flashScreen() {
    flash.classList.remove('on');
    void flash.offsetWidth; // restart animation
    flash.classList.add('on');
  }

  // ---------- ghost finger ----------
  let ghostRAF = 0;
  function showGhost(from, to, curved) {
    hideGhost();
    el.ghost.classList.remove('hidden');
    const t0 = performance.now();
    const tick = (now) => {
      const cycle = 1800;
      const t = ((now - t0) % cycle) / cycle;
      let p;
      if (t < 0.7) {
        const u = t / 0.7;
        const ease = u * u * (3 - 2 * u);
        const mx = (from.x + to.x) / 2 + (curved ? (to.y - from.y) * 0.35 : 0);
        const my = (from.y + to.y) / 2 + (curved ? (from.x - to.x) * 0.35 : 0);
        // quadratic bezier for curved hint, straight otherwise
        const a = 1 - ease;
        p = {
          x: a * a * from.x + 2 * a * ease * mx + ease * ease * to.x,
          y: a * a * from.y + 2 * a * ease * my + ease * ease * to.y,
        };
        el.ghost.style.opacity = '1';
      } else {
        p = to;
        el.ghost.style.opacity = String(Math.max(0, 1 - (t - 0.7) / 0.15));
      }
      el.ghost.style.transform = `translate(${p.x - 20}px, ${p.y - 12}px)`;
      ghostRAF = requestAnimationFrame(tick);
    };
    ghostRAF = requestAnimationFrame(tick);
  }
  function hideGhost() {
    cancelAnimationFrame(ghostRAF);
    ghostRAF = 0;
    el.ghost.classList.add('hidden');
  }

  return { show, setHUD, showBanner, hideBanner, flashScreen, showGhost, hideGhost, buildMap };
}
