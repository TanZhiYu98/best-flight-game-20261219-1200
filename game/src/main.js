// main.js — owns the game loop and every UI transition: handleAction, frame, paint, the 60 Hz tick
// accumulator, audio hand-off, the ?shot= capture path and the two test hooks
// window.render_game_to_text() and window.advanceTime(ms).

import { CONTRACTS, DEFAULT_SEED, cyclePick, defaultPick, makeCourse, missionKey, missionTitle, nextPick } from './missions.js';
import { DT, landingBand, predictedOffset, LAND_SINK_MAX } from './flight.js';
import { launch, objective, tickSortie } from './sortie.js';
import { channelX, shoreHeight, windAt } from './terrain.js';
import { drawApproach, view } from './scene.js';
import { drawInstruments } from './instruments.js';
import { BOARD_ROWS, drawBoard, drawOverlay, hitAt } from './dispatch.js';
import { bindControls } from './input.js';
import { silence, soundStep, unlockSound } from './audio.js';
import { snapshot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

const records = loadRecords();
const ui = { pick: defaultPick(), focus: 4, layer: 'board', backLayer: 'board', muted: false, hover: null };
let { S, C } = launch(ui.pick, DEFAULT_SEED);
let boardCourse = { key: '', C };
let hits = [];
let cues = [];
let accumulator = 0;
let lastStamp = null;
let manual = false;
let frozen = false;
let input = null;

export function handleAction(action) {
  if (frozen) return;
  if (typeof action === 'object') return pointerAction(action);
  if (action === 'blur') return loseFocus();
  if (action === 'mute') return toggleMute();
  switch (ui.layer) {
    case 'board': return boardAction(action);
    case 'play': return playAction(action);
    case 'pause': return pauseAction(action);
    case 'help': return helpAction(action);
    case 'result': return resultAction(action);
    default: return undefined;
  }
}

export function frame(stamp) {
  if (!manual) {
    const elapsed = lastStamp === null ? 0 : Math.min(0.1, (stamp - lastStamp) / 1000);
    lastStamp = stamp;
    runTicks(elapsed);
    paint();
    window.requestAnimationFrame(frame);
  }
}

export function paint() {
  ctx.clearRect(0, 0, 1280, 800);
  const layer = ui.layer;
  if (layer === 'board' || (layer === 'help' && ui.backLayer === 'board')) {
    hits = drawBoard(ctx, ui, boardPreview(), records);
    if (layer === 'help') hits = drawOverlay(ctx, ui, S, C, records);
    return;
  }
  drawApproach(ctx, S, C);
  if (layer !== 'result') drawInstruments(ctx, S, C, objective(S, C));
  hits = drawOverlay(ctx, ui, S, C, records);
}

// ---- transitions --------------------------------------------------------------------------------------

function announce(text) {
  statusEl.textContent = text;
}

function boardAction(action) {
  const n = BOARD_ROWS.length;
  if (action === 'up') ui.focus = (ui.focus + n - 1) % n;
  else if (action === 'down') ui.focus = (ui.focus + 1) % n;
  else if (action === 'left' || action === 'right') {
    if (ui.focus < 4) stepField(BOARD_ROWS[ui.focus], action === 'left' ? -1 : 1);
  } else if (action === 'enter' || action === 'fly') startSortie();
  else if (action === 'help') openHelp('board');
  else if (typeof action === 'string' && action.startsWith('route:')) {
    ui.pick = { ...ui.pick, route: Number(action.slice(6)) };
    ui.focus = 0;
    announce('Route ' + boardPreview().route.name);
  } else if (typeof action === 'string' && action.startsWith('step:')) {
    const [, field, dir] = action.split(':');
    stepField(field, Number(dir));
    ui.focus = Math.max(0, BOARD_ROWS.indexOf(field));
  } else if (typeof action === 'string' && action.startsWith('focus:')) ui.focus = Number(action.slice(6));
}

function stepField(field, dir) {
  ui.pick = cyclePick(ui.pick, field, dir);
  const p = boardPreview();
  announce(field + ': ' + (field === 'route' ? p.route.name : field === 'plane' ? p.plane.name : field === 'mode' ? p.mode.name : p.contract.name));
}

function startSortie() {
  ({ S, C } = launch(ui.pick, DEFAULT_SEED));
  ui.layer = 'play';
  ui.hover = null;
  canvas.style.cursor = 'default';
  records.flown++;
  clearHeld();
  accumulator = 0;
  cues = [];
  announce('Flight started: ' + missionTitle(ui.pick) + '. ' + C.goal);
}

function playAction(action) {
  if (S.phase === 'roll') return;
  if (action === 'pause' || action === 'back') pauseGame();
  else if (action === 'help') openHelp('play');
  else if (action === 'retry') startSortie();
  else if (action === 'board') toBoard();
}

function pauseGame() {
  ui.layer = 'pause';
  clearHeld();
  silence();
  announce('Paused');
}

function pauseAction(action) {
  if (action === 'pause' || action === 'back' || action === 'resume') {
    ui.layer = 'play';
    announce('Resumed');
  } else if (action === 'retry') startSortie();
  else if (action === 'board') toBoard();
  else if (action === 'help') openHelp('pause');
}

function openHelp(from) {
  ui.backLayer = from;
  ui.layer = 'help';
  clearHeld();
  if (from !== 'board') silence();
  announce('Help: controls and landing limits');
}

function helpAction(action) {
  if (action === 'help' || action === 'back' || action === 'close' || action === 'enter') {
    ui.layer = ui.backLayer;
    if (ui.layer === 'play') pauseGame();
  }
}

function resultAction(action) {
  if (action === 'retry') startSortie();
  else if (action === 'board' || action === 'back') toBoard();
  else if (action === 'next' || action === 'enter') {
    if (S.phase === 'won') {
      ui.pick = nextPick(ui.pick);
      startSortie();
    } else startSortie();
  }
}

function toBoard() {
  ui.layer = 'board';
  clearHeld();
  silence();
  announce('Dispatch board');
}

function toggleMute() {
  ui.muted = !ui.muted;
  if (ui.muted) silence();
  announce(ui.muted ? 'Sound muted' : 'Sound on');
}

function loseFocus() {
  if (ui.layer === 'play' && S.phase === 'air') pauseGame();
}

function pointerAction(ev) {
  if (ev.kind === 'hover') {
    ui.hover = { x: ev.x, y: ev.y };
    canvas.style.cursor = hitAt(hits, ev.x, ev.y) ? 'pointer' : 'default';
    if (manual || ui.layer !== 'play') paintIfIdle();
    return;
  }
  if (ev.kind === 'click') {
    unlockSound();
    const hit = hitAt(hits, ev.x, ev.y);
    if (hit) handleAction(hit.action);
    paintIfIdle();
  }
}

function paintIfIdle() {
  if (manual) paint();
}

function clearHeld() {
  if (input) input.clear();
}

// ---- ticks ----------------------------------------------------------------------------------------------

function runTicks(seconds) {
  if (ui.layer !== 'play') {
    accumulator = 0;
    soundStep(S, [], true);
    return;
  }
  accumulator += seconds;
  let guard = 0;
  while (accumulator + 1e-9 >= DT && ui.layer === 'play' && guard++ < 24) {
    accumulator -= DT;
    stepOnce();
  }
  soundStep(S, cues, ui.muted);
  cues = [];
}

function stepOnce() {
  const U = input.sample();
  const flashBefore = S.flash + S.flashTicks;
  const made = tickSortie(S, C, U);
  for (const cue of made) cues.push(cue);
  if (made.length > 0 && S.flash && S.flash + S.flashTicks !== flashBefore) announce(S.flash);
  if (made.includes('stall')) announce('Stall. Level the wings and add power.');
  if (S.phase === 'won' || S.phase === 'lost') finishSortie();
}

function finishSortie() {
  ui.layer = 'result';
  clearHeld();
  const key = missionKey(ui.pick);
  if (S.phase === 'won') {
    if (!records.bests[key] || S.score > records.bests[key]) records.bests[key] = S.score;
    saveRecords();
    announce('Landed. Score ' + S.score + '. Enter for the next contract, R to retry, B for the board.');
  } else {
    announce('Sortie lost: ' + S.reason + ' Enter or R to retry, B for the board.');
  }
}

function boardPreview() {
  const key = missionKey(ui.pick);
  if (boardCourse.key !== key) boardCourse = { key, C: makeCourse(ui.pick, DEFAULT_SEED) };
  return boardCourse.C;
}

// ---- records, kept outside the simulation -------------------------------------------------------------

function loadRecords() {
  const out = { bests: {}, flown: 0 };
  try {
    const raw = window.localStorage.getItem('tidewing-express.bests');
    if (raw) Object.assign(out.bests, JSON.parse(raw));
  } catch (err) {
    // storage may be blocked on a hosted page: keep bests for the session only
  }
  return out;
}

function saveRecords() {
  try {
    window.localStorage.setItem('tidewing-express.bests', JSON.stringify(records.bests));
  } catch (err) {
    // session only
  }
}

// ---- test hooks ---------------------------------------------------------------------------------------

export function renderGameToText() {
  const next = S.next < C.gates.length ? C.gates[S.next] : null;
  const goal = objective(S, C);
  const band = landingBand(C);
  const text = {
    note: 'Metres, seconds, degrees. +z is the runway direction, +x is right, h is height above water or strip.',
    ui: { layer: ui.layer, backLayer: ui.backLayer, focus: ui.focus, pick: ui.pick, muted: ui.muted, mission: missionTitle(ui.pick) },
    state: S,
    hud: { speedKmh: Math.round(S.v * 3.6), altitudeM: Math.round(S.h), score: S.score, headingDeg: Math.round(S.heading) % 360, fuelPct: Math.floor(S.fuel), damagePct: Math.round(S.damage), powerPct: Math.round(S.throttle * 100) },
    goal,
    nextTarget: next ? { id: next.id, x: next.x, z: next.z, h: next.h, radius: next.r, rangeM: Math.round(next.z - S.z) } : { id: 0, x: 0, z: C.strip.aim, h: 0, radius: 0, rangeM: Math.round(C.strip.aim - S.z) },
    groundClearanceM: Number((S.h - shoreHeight(C, S.x, S.z)).toFixed(2)),
    channelCentreX: Number(channelX(C, S.z).toFixed(2)),
    windMs: Number(windAt(C, S.z).toFixed(2)),
    strip: { ...C.strip, runway: C.runway },
    landingLimits: { speedMinMs: band.lo, speedMaxMs: band.hi, sinkMaxMs: LAND_SINK_MAX, bankMaxDeg: 12, yawMaxDeg: 8, lateralMaxM: 36 },
    predictedTouchdownOffsetM: Math.round(predictedOffset(S, C)),
    contracts: CONTRACTS.length,
  };
  return JSON.stringify(text);
}

export function advanceTime(ms) {
  manual = true;
  accumulator += Math.max(0, ms) / 1000;
  if (ui.layer === 'play') {
    let guard = 0;
    while (accumulator + 1e-9 >= DT && ui.layer === 'play' && guard++ < 100000) {
      accumulator -= DT;
      stepOnce();
    }
  } else accumulator = 0;
  paint();
}

// ---- start ------------------------------------------------------------------------------------------------

function start() {
  view.reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  window.render_game_to_text = renderGameToText;
  window.advanceTime = advanceTime;
  if (shotName) {
    const shot = snapshot(shotName, Number(params.get('seed')) || undefined);
    if (shot) {
      frozen = true;
      manual = true;
      Object.assign(ui, shot.ui);
      S = shot.S;
      C = shot.C;
      boardCourse = { key: missionKey(ui.pick), C };
      paint();
      announce('Capture view: ' + shotName);
      return;
    }
  }
  input = bindControls(canvas, handleAction);
  const unlock = () => unlockSound();
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) loseFocus();
  });
  announce('Dispatch board. Up and down choose a row, left and right change it, Enter flies.');
  paint();
  window.requestAnimationFrame(frame);
}

start();
