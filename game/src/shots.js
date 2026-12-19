// shots.js — fixed, deterministic game states for the ?shot= captures: the same painter and the same
// sortie functions as live play, started from a staged position and advanced through tickSortie.
// snapshot(name) returns {ui, S, C}, or null for an unknown name. No input, no audio, no clocks.

import { defaultPick } from './missions.js';
import { launch, NO_INPUT, tickSortie } from './sortie.js';
import { wrapDegrees } from './flight.js';
import { windAt } from './terrain.js';

export const SHOT_NAMES = ['gull', 'copper', 'atlas', 'rescue', 'home'];
export const SHOT_SEED = 417;

// the seed a capture was asked for (?seed=), defaulting to 417; read by every staged position below
let shotSeed = SHOT_SEED;

export function snapshot(name, seed) {
  shotSeed = Number.isInteger(seed) && seed > 0 ? seed : SHOT_SEED;
  switch (name) {
    case 'gull': return finalRing({ route: 1, plane: 0, contract: 0, mode: 0 }, 2950, 0);
    case 'copper': return finalRing({ route: 7, plane: 0, contract: 0, mode: 0 }, 2916, -10);
    case 'atlas': return atlas();
    case 'rescue': return rescue();
    case 'home': return home();
    default: return null;
  }
}

export function shotUi(pick, layer) {
  return { pick, focus: 4, layer, backLayer: 'board', muted: true, hover: null };
}

// ---- staged positions -------------------------------------------------------------------------------

// keep derived velocity and heading consistent with the staged angles, as flyStep would
function settle(S, C) {
  const rad = Math.PI / 180;
  S.vx = S.v * Math.sin(S.yaw * rad) + windAt(C, S.z);
  S.vz = S.v * Math.cos(S.yaw * rad);
  S.heading = wrapDegrees(C.bearing + S.yaw);
}

// eleven centred rings behind, gate 12 ahead, 72 m up at 216 km/h
function finalRing(pick, z, x) {
  const { S, C } = launch(pick, shotSeed);
  Object.assign(S, {
    tick: 3000, next: 11, hits: 11, centres: 11, score: 1650,
    x, z, h: 72, v: 60, vs: 0, throttle: 0.643, fuel: 46, damage: 0, yaw: -6, bank: -9,
  });
  settle(S, C);
  return { ui: shotUi(pick, 'play'), S, C };
}

function atlas() {
  const pick = defaultPick();
  const { S, C } = launch(pick, shotSeed);
  const ui = shotUi(pick, 'board');
  ui.focus = 4;
  return { ui, S, C };
}

// Skiff over the first raft, line thrown through the real action path and left to run out
function rescue() {
  const pick = { route: 10, plane: 1, contract: 4, mode: 0 };
  const { S, C } = launch(pick, shotSeed);
  const site = C.sites[0];
  Object.assign(S, {
    tick: 1500, next: 3, hits: 3, centres: 3, score: 450,
    x: site.x + 24, z: site.z - 139, h: 52, v: 40, vs: 0, throttle: 0.333, fuel: 71, damage: 0,
  });
  settle(S, C);
  tickSortie(S, C, { ...NO_INPUT, action: true });
  for (let i = 0; i < 40; i++) tickSortie(S, C, NO_INPUT);
  return { ui: shotUi(pick, 'play'), S, C };
}

// Pearl short final flown with neutral controls until the real landing resolution finishes
function home() {
  const pick = { route: 0, plane: 0, contract: 2, mode: 0 };
  const { S, C } = launch(pick, shotSeed);
  Object.assign(S, {
    tick: 3300, next: 12, hits: 12, centres: 11, score: 1750,
    x: 0, z: 3120, h: 60, v: 48, vs: -2.88, throttle: 24 / 56, fuel: 62, damage: 0,
  });
  settle(S, C);
  let guard = 0;
  while ((S.phase === 'air' || S.phase === 'roll') && guard++ < 4000) tickSortie(S, C, NO_INPUT);
  return { ui: shotUi(pick, 'result'), S, C };
}
