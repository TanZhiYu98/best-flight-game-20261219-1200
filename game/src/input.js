// input.js — keyboard, mouse and wheel into one control sample per tick, plus UI edges sent as actions.
// bindControls returns {sample, clear}: sample() is the pilot's U (steer, climb, power in -1..1 and a one-shot
// action edge); clear() drops every held control (focus loss, pause, layer change).

export const DRAG_RADIUS = 120;
export const DRAG_DEADZONE = 5;
export const WHEEL_NOTCH = 0.05;
export const THROTTLE_PER_TICK = 0.4 / 60;

export function bindControls(canvas, send) {
  const held = new Set();
  const state = { actionEdge: false, wheel: 0, drag: null };

  const toLogical = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * 1280) / r.width, y: ((e.clientY - r.top) * 800) / r.height };
  };

  const onKeyDown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const code = e.code;
    if (SUPPRESSED.has(code)) e.preventDefault();
    if (e.repeat) {
      if (NAV_REPEAT.has(code)) send(UI_KEYS[code]);
      return;
    }
    held.add(code);
    if (code === 'Space') state.actionEdge = true;
    if (UI_KEYS[code]) send(UI_KEYS[code]);
  };
  const onKeyUp = (e) => {
    held.delete(e.code);
  };
  const clear = () => {
    held.clear();
    state.drag = null;
    state.wheel = 0;
    state.actionEdge = false;
  };
  const onBlur = () => {
    clear();
    send('blur');
  };
  const onDown = (e) => {
    const p = toLogical(e);
    if (e.button === 2) {
      state.actionEdge = true;
      return;
    }
    if (e.button !== 0) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {
      // pointer capture is a nicety, not a requirement
    }
    state.drag = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y, moved: 0 };
    send({ kind: 'press', x: p.x, y: p.y });
  };
  const onMove = (e) => {
    const p = toLogical(e);
    const d = state.drag;
    if (d && d.id === e.pointerId) {
      d.x = p.x;
      d.y = p.y;
      d.moved = Math.max(d.moved, Math.hypot(p.x - d.ox, p.y - d.oy));
    } else {
      send({ kind: 'hover', x: p.x, y: p.y });
    }
  };
  const onUp = (e) => {
    const d = state.drag;
    if (!d || d.id !== e.pointerId) return;
    state.drag = null;
    if (d.moved < 8) send({ kind: 'click', x: d.x, y: d.y });
  };
  const onCancel = () => {
    state.drag = null;
  };
  const onWheel = (e) => {
    e.preventDefault();
    // one mouse notch reports ~100 px (or 3 lines); trackpads send many small deltas that add up to the same notch
    const unit = e.deltaMode === 1 ? 3 : e.deltaMode === 2 ? 1 : 100;
    const notches = Math.max(-3, Math.min(3, -e.deltaY / unit));
    state.wheel = Math.max(-0.4, Math.min(0.4, state.wheel + notches * WHEEL_NOTCH));
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('lostpointercapture', onCancel);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const axis = (neg, pos) => (held.has(pos[0]) || held.has(pos[1]) ? 1 : 0) - (held.has(neg[0]) || held.has(neg[1]) ? 1 : 0);

  function sample() {
    let steer = axis(['ArrowLeft', 'KeyA'], ['ArrowRight', 'KeyD']);
    let climb = axis(['ArrowDown', 'ArrowDown'], ['ArrowUp', 'ArrowUp']);
    let power = axis(['KeyS', 'KeyS'], ['KeyW', 'KeyW']);
    const d = state.drag;
    // a press only becomes a steering drag after DRAG_DEADZONE px, so tapping a button never banks the plane
    if (d && d.moved >= DRAG_DEADZONE) {
      steer += clampUnit((d.x - d.ox) / DRAG_RADIUS);
      climb += clampUnit((d.oy - d.y) / DRAG_RADIUS);
    }
    if (state.wheel !== 0) {
      const take = Math.max(-THROTTLE_PER_TICK, Math.min(THROTTLE_PER_TICK, state.wheel));
      state.wheel -= take;
      if (Math.abs(state.wheel) < 1e-9) state.wheel = 0;
      power += take / THROTTLE_PER_TICK;
    }
    const U = { steer: clampUnit(steer), climb: clampUnit(climb), power: clampUnit(power), action: state.actionEdge };
    state.actionEdge = false;
    return U;
  }

  return { sample, clear };
}

function clampUnit(v) {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}

const SUPPRESSED = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter', 'Tab']);
const NAV_REPEAT = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
const UI_KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyA: 'left', KeyD: 'right',
  Enter: 'enter', Escape: 'back', KeyP: 'pause', KeyH: 'help', KeyR: 'retry', KeyB: 'board', KeyM: 'mute',
};
