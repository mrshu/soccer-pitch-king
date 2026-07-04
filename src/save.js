// Local save: stars per level, selected skin, mute. No accounts, no network.

const KEY = 'spk_save_v1';

const defaults = () => ({
  stars: {},        // { [levelId]: 0..3 }
  skin: 'classic',
  muted: false,
});

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw);
    return { ...defaults(), ...parsed, stars: parsed.stars || {} };
  } catch {
    return defaults();
  }
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: play without saving */ }
}

export const save = {
  starsFor(id) { return state.stars[id] || 0; },

  recordStars(id, stars) {
    if (stars > (state.stars[id] || 0)) {
      state.stars[id] = stars;
      persist();
    }
  },

  totalStars() {
    return Object.values(state.stars).reduce((a, b) => a + b, 0);
  },

  completedCount() {
    return Object.values(state.stars).filter((s) => s > 0).length;
  },

  // Highest unlocked level index (0-based): one past the last completed level.
  unlockedIndex(levelCount) {
    let last = -1;
    for (let i = 0; i < levelCount; i++) {
      if ((state.stars[i + 1] || 0) > 0) last = i;
    }
    return Math.min(last + 1, levelCount - 1);
  },

  get skin() { return state.skin; },
  set skin(v) { state.skin = v; persist(); },

  get muted() { return state.muted; },
  set muted(v) { state.muted = v; persist(); },
};
