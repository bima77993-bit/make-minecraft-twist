// The DOM layer: checklist, hotbar, counters, gravity badge, flip countdown,
// warnings, toasts and the title and end screens. It remembers the last values
// it wrote, so a per-frame update only touches the document when something
// actually changed.

import { BLOCK_TYPES, HOTBAR_TYPES, hotbarSlot } from './block-catalog.js';
import { CRYSTALS_TO_WIN, START_LIVES } from './settings.js';

const byId = (id) => document.getElementById(id);

function clockText(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function createHud() {
  const hotbar = byId('hotbar');
  const slots = [];

  HOTBAR_TYPES.forEach((type, index) => {
    const slot = document.createElement('div');
    slot.className = 'slot';

    const key = document.createElement('span');
    key.className = 'slot-key';
    key.textContent = String(index + 1);

    const swatch = document.createElement('span');
    swatch.className = 'slot-swatch';
    swatch.style.background = BLOCK_TYPES[type].swatch;

    const name = document.createElement('span');
    name.className = 'slot-name';
    name.textContent = BLOCK_TYPES[type].label;

    const count = document.createElement('span');
    count.className = 'slot-count';

    slot.append(key, swatch, name, count);
    hotbar.appendChild(slot);
    slots.push({ slot, count });
  });

  const el = {
    hud: byId('hud'),
    crystals: byId('crystal-count'),
    hearts: byId('hearts'),
    beaconCheck: byId('beacon-check'),
    beaconWord: byId('beacon-word'),
    gravityBadge: byId('gravity-badge'),
    gravityArrow: byId('gravity-arrow'),
    gravityWord: byId('gravity-word'),
    selectedName: byId('selected-name'),
    toast: byId('toast'),
    timer: byId('run-timer'),
    flipClock: byId('flip-clock'),
    flipPanel: byId('flip-panel'),
    brace: byId('brace'),
    hazard: byId('hazard'),
    flipFlash: byId('flip-flash'),
    title: byId('title-screen'),
    play: byId('play-button'),
    end: byId('end-screen'),
    endTitle: byId('end-title'),
    endText: byId('end-text'),
    endButton: byId('end-button'),
    pause: byId('pause-screen'),
  };

  const shown = {
    crystals: -1,
    lives: -1,
    selected: -1,
    gravity: '',
    beacon: '',
    flipIn: -1,
    brace: null,
    hazard: null,
    counts: new Map(),
  };
  let toastTimer = 0;
  let flashTimer = 0;

  function showToast(message, ms = 2600) {
    el.toast.textContent = message;
    el.toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('visible'), ms);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    el.toast.classList.remove('visible');
  }

  // A quick violet/teal wash across the screen, so the portal crossing reads
  // even when the player is looking at the sky during the hand-over.
  function flashFlip() {
    if (!el.flipFlash) return;
    el.flipFlash.classList.remove('active');
    // Force a reflow so the animation can restart on a second flip.
    void el.flipFlash.offsetWidth;
    el.flipFlash.classList.add('active');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => el.flipFlash.classList.remove('active'), 700);
  }

  function setVisible(node, visible) {
    node.classList.toggle('hidden', !visible);
  }

  function render(state) {
    // The counter never reads past the goal, even if the player collects more
    // of the seam than the beacon needs.
    const carried = Math.min(state.crystals, CRYSTALS_TO_WIN);
    if (carried !== shown.crystals) {
      shown.crystals = carried;
      el.crystals.textContent = String(carried);
    }

    if (state.lives !== shown.lives) {
      shown.lives = state.lives;
      const full = Math.max(0, Math.min(START_LIVES, state.lives));
      el.hearts.textContent = '♥'.repeat(full) + '♡'.repeat(START_LIVES - full);
    }

    if (state.gravity !== shown.gravity) {
      shown.gravity = state.gravity;
      const up = state.gravity === 'UP';
      el.gravityArrow.textContent = up ? '↑' : '↓';
      el.gravityWord.textContent = up ? 'GRAVITY: UP' : 'GRAVITY: DOWN';
      el.gravityBadge.classList.toggle('up', up);
      el.gravityBadge.classList.toggle('down', !up);
    }

    if (state.beacon !== shown.beacon) {
      shown.beacon = state.beacon;
      el.beaconWord.textContent = state.beacon;
      el.beaconCheck.classList.toggle('dormant', state.beacon === 'DORMANT');
      el.beaconCheck.classList.toggle('ready', state.beacon === 'READY');
      el.beaconCheck.classList.toggle('lit', state.beacon === 'LIT');
    }

    const flipIn = Math.max(0, Math.ceil(state.flipIn));
    if (flipIn !== shown.flipIn) {
      shown.flipIn = flipIn;
      el.flipClock.textContent = `FLIP IN ${flipIn}`;
      el.flipClock.classList.toggle('soon', flipIn <= 3);
    }

    if (state.brace !== shown.brace) {
      shown.brace = state.brace;
      setVisible(el.brace, state.brace);
    }

    if (state.hazard !== shown.hazard) {
      shown.hazard = state.hazard;
      setVisible(el.hazard, state.hazard);
    }

    if (state.selected !== shown.selected) {
      shown.selected = state.selected;
      const active = hotbarSlot(state.selected);
      slots.forEach((entry, index) => entry.slot.classList.toggle('selected', index === active));
      el.selectedName.textContent = BLOCK_TYPES[state.selected]?.label ?? '';
    }

    HOTBAR_TYPES.forEach((type, index) => {
      const amount = state.counts[type] ?? 0;
      if (shown.counts.get(type) === amount) return;
      shown.counts.set(type, amount);
      slots[index].count.textContent = amount > 0 ? String(amount) : '';
    });

    el.timer.textContent = clockText(state.time);
  }

  function showTitle() {
    el.title.classList.remove('hidden');
    el.hud.classList.add('hidden');
    el.end.classList.add('hidden');
    el.pause.classList.add('hidden');
  }

  function enterPlay() {
    el.title.classList.add('hidden');
    el.hud.classList.remove('hidden');
    el.pause.classList.add('hidden');
    shown.flipIn = -1;
    shown.brace = null;
    shown.hazard = null;
  }

  function showEnd(won, detail) {
    el.endTitle.textContent = won ? 'You lit the Beacon!' : 'The void took you…';
    el.endTitle.className = won ? 'won' : 'lost';
    el.endText.textContent = detail;
    el.endButton.textContent = won ? 'Play Again' : 'Restart';
    el.end.classList.remove('hidden');
    el.hud.classList.add('hidden');
    el.pause.classList.add('hidden');
    hideToast();
  }

  function hideEnd() {
    el.end.classList.add('hidden');
  }

  function showPause(visible) {
    el.pause.classList.toggle('hidden', !visible);
  }

  return {
    el,
    slots,
    render,
    showToast,
    hideToast,
    flashFlip,
    showTitle,
    enterPlay,
    showEnd,
    hideEnd,
    showPause,
  };
}
