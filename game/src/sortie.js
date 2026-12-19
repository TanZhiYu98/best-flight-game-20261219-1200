// sortie.js — one flight from launch to result: rings, delivery sites, crashes, touchdown, scoring.
// tickSortie owns the order of events inside a tick (action, crossing, crash, touchdown, timeout) and
// returns the sound cue names the tick produced. objective() is the single source of goal text.

import { DT, flyStep, landingFault, LOW_FUEL } from './flight.js';
import { channelX, LOSE_HALF, onStrip, shoreHeight, surfaceAt, windAt } from './terrain.js';
import { GATE_COUNT, SPRINT_HITS, SPRINT_TICKS, makeCourse } from './missions.js';

export const ROLL_TICKS = 90;
export const RIM_CLIP_DAMAGE = 25;
export const WIN_BONUS = 500;
export const DELIVERY_BONUS = 300;
export const PRECISION_BONUS = 200;

export const NO_INPUT = { steer: 0, climb: 0, power: 0, action: false };

export function launch(pick, seed) {
  const C = makeCourse(pick, seed);
  const S = {
    pick: { route: pick.route, plane: pick.plane, contract: pick.contract, mode: pick.mode },
    seed, tick: 0, phase: 'air',
    x: 0, z: 0, h: 90, v: 60, vx: 0, vz: 60, vs: 0,
    bank: 0, yaw: 0, heading: C.bearing,
    throttle: 0.65, fuel: 100, damage: 0, stalled: false,
    next: 0, hits: 0, centres: 0, lowHits: 0, clips: 0,
    served: [], missed: [],
    score: 0, flash: '', flashTicks: 0, effect: null,
    touchdown: null, reason: '', rollTicks: 0,
  };
  return { S, C };
}

function say(S, text, ticks) {
  S.flash = text;
  S.flashTicks = ticks || 90;
}

function lose(S, reason, cues, kind) {
  if (S.phase !== 'air') return;
  S.phase = 'lost';
  S.reason = reason;
  S.effect = { kind: kind || 'crash', site: 0, tick: S.tick };
  cues.push('crash');
}

// ---- delivery sites ---------------------------------------------------------------------------------

export function siteFor(S, C) {
  const rule = C.contract.window;
  if (!rule || S.pick.mode !== 0) return null;
  for (const site of C.sites) {
    if (S.served.includes(site.id) || S.missed.includes(site.id)) continue;
    if (S.z >= site.z - rule.len - 40 && S.z <= site.z + 1) return site;
  }
  return null;
}

// what stops a release right now: the site in reach, whether the window is open and every envelope fault
export function releaseCheck(S, C) {
  const rule = C.contract.window;
  const site = siteFor(S, C);
  if (!site) return { site: null, open: false, faults: [], ok: false };
  const open = S.z >= site.z - rule.len;
  const faults = [];
  if (Math.abs(S.x - site.x) > rule.lat) faults.push(S.x > site.x ? 'Steer left' : 'Steer right');
  if (S.h > rule.hMax) faults.push('Lower');
  if (S.h < rule.hMin) faults.push('Climb');
  if (S.v > rule.vMax) faults.push('Slow to ' + Math.round(rule.vMax * 3.6) + ' km/h');
  return { site, open, faults, ok: open && faults.length === 0 };
}

function releaseNow(S, C, cues) {
  const check = releaseCheck(S, C);
  if (!check.site || !check.open) {
    say(S, 'No site in reach', 50);
    return;
  }
  const site = check.site;
  const kind = C.contract.kind;
  if (check.ok) {
    S.served.push(site.id);
    S.score += DELIVERY_BONUS;
    S.effect = { kind: kind === 'rescue' ? 'line' : 'chute', site: site.id, tick: S.tick };
    say(S, kind === 'rescue' ? 'Line aboard raft ' + site.id + ' +300' : 'Mail down at depot ' + site.id + ' +300', 120);
    cues.push(kind === 'rescue' ? 'rescue' : 'drop');
  } else {
    S.missed.push(site.id);
    S.effect = { kind: 'miss', site: site.id, tick: S.tick };
    const what = kind === 'rescue' ? 'raft ' : 'depot ';
    lose(S, 'Missed ' + what + site.id + ': ' + check.faults.join(', ') + ' · retry the pass', cues, 'miss');
  }
}

function passedSites(S, C, cues) {
  if (S.pick.mode !== 0) return;
  for (const site of C.sites) {
    if (S.served.includes(site.id) || S.missed.includes(site.id)) continue;
    if (S.z > site.z + 1) {
      S.missed.push(site.id);
      const what = C.contract.kind === 'rescue' ? 'raft ' : 'depot ';
      lose(S, 'Flew past ' + what + site.id + ' without a release · retry the pass', cues, 'miss');
    }
  }
}

// ---- rings ------------------------------------------------------------------------------------------

function scoreRing(S, C, gate, cx, ch, cues) {
  const e = Math.hypot(cx - gate.x, ch - gate.h);
  const span = C.contract.span;
  if (e <= gate.r) {
    S.hits++;
    S.score += 100;
    if (span && gate.id >= span[0] && gate.id <= span[1] && ch <= C.contract.ceiling && S.v >= C.contract.minSpeed) S.lowHits++;
    if (e <= 12) {
      S.centres++;
      S.score += 50;
      say(S, 'Centre +150', 70);
      cues.push('chime2');
    } else {
      say(S, 'Ring +100', 70);
      cues.push('chime');
    }
  } else if (e <= gate.r + 7) {
    S.damage += RIM_CLIP_DAMAGE;
    S.clips++;
    S.effect = { kind: 'spark', site: gate.id, tick: S.tick };
    say(S, 'Rim clip -25% hull', 80);
    cues.push('clip');
  } else {
    say(S, 'Miss', 60);
    cues.push('miss');
  }
}

function quotaReason(S, C) {
  if (S.pick.mode === 2) return '';
  const left = GATE_COUNT - S.next;
  if (S.pick.mode === 1) {
    return S.hits + left < SPRINT_HITS ? 'Sprint quota out of reach: ' + S.hits + ' rings, ' + left + ' left, need ' + SPRINT_HITS : '';
  }
  const c = C.contract;
  if (c.kind === 'ring' && S.hits + left < c.need) return 'Quota out of reach: ' + S.hits + ' of ' + c.need + ' rings, only ' + left + ' left';
  if (c.kind === 'canyon') {
    const ahead = C.gates.filter((g) => g.id > S.next && g.id >= c.span[0] && g.id <= c.span[1]).length;
    if (S.lowHits + ahead < c.need) return 'Canyon quota out of reach: ' + S.lowHits + ' low rings, ' + ahead + ' left';
  }
  return '';
}

function crossGates(S, C, px, pz, ph, cues) {
  while (S.phase === 'air' && S.next < GATE_COUNT) {
    const gate = C.gates[S.next];
    if (!(pz < gate.z && S.z >= gate.z)) break;
    const t = (gate.z - pz) / (S.z - pz);
    scoreRing(S, C, gate, px + (S.x - px) * t, ph + (S.h - ph) * t, cues);
    S.next++;
    const why = quotaReason(S, C);
    if (why && S.damage < 100) lose(S, why, cues, 'miss');
  }
}

// ---- landing ----------------------------------------------------------------------------------------

export function jobFault(S, C) {
  const c = C.contract;
  if (S.pick.mode === 1) {
    if (S.hits < SPRINT_HITS) return 'Sprint needs ' + SPRINT_HITS + ' rings, you cleared ' + S.hits;
    return S.tick > SPRINT_TICKS ? 'Sprint clock ran out' : '';
  }
  if (S.pick.mode === 2) return '';
  if (c.kind === 'ring') return S.hits >= c.need ? '' : 'Ring mail short: ' + S.hits + ' of ' + c.need + ' rings';
  if (c.kind === 'canyon') return S.lowHits >= c.need ? '' : 'Canyon run short: ' + S.lowHits + ' of ' + c.need + ' low rings';
  if (c.kind === 'cargo' || c.kind === 'rescue') return S.served.length >= c.sites.length ? '' : 'Delivery incomplete: ' + S.served.length + ' of ' + c.sites.length;
  const off = Math.abs(S.touchdown.z - C.strip.aim);
  if (off > c.aimTol) return 'Aim error ' + Math.round(off) + ' m, limit ' + c.aimTol + ' m';
  if (Math.abs(S.touchdown.x) > c.latTol) return 'Lateral ' + Math.round(Math.abs(S.touchdown.x)) + ' m off, limit ' + c.latTol + ' m';
  if (Math.abs(S.touchdown.vs) > c.sinkTol) return 'Sink ' + Math.abs(S.touchdown.vs).toFixed(1) + ' m/s, limit ' + c.sinkTol.toFixed(1);
  return '';
}

function touchDown(S, C, cues) {
  S.touchdown = { z: S.z, x: S.x, v: S.v, vs: S.vs, bank: S.bank };
  const fault = landingFault(S, C);
  if (fault) {
    lose(S, fault, cues);
    S.h = 0;
    return;
  }
  const job = jobFault(S, C);
  if (job) {
    lose(S, 'Landed, job unmet: ' + job, cues, 'miss');
    S.h = 0;
    return;
  }
  const c = C.contract;
  let bonus = WIN_BONUS + 2 * Math.floor(S.fuel);
  if (S.pick.mode === 0 && c.kind === 'strip' && Math.abs(S.z - C.strip.aim) <= c.preciseTol) bonus += PRECISION_BONUS;
  S.score += bonus;
  S.h = 0;
  S.vs = 0;
  S.phase = 'roll';
  S.rollTicks = 0;
  S.reason = 'Landed';
  S.effect = { kind: 'puff', site: 0, tick: S.tick };
  say(S, 'Landed +' + bonus, 120);
  cues.push('touch');
}

function rollStep(S, C, cues) {
  S.tick++;
  S.rollTicks++;
  // brakes bite harder as the run slows, so the plane stops inside the 90-tick rollout
  S.v = Math.max(0, S.v * (0.972 - 0.012 * Math.min(1, S.rollTicks / 60)) - 0.05);
  S.bank *= 0.9;
  S.yaw *= 0.9;
  S.z = Math.min(C.strip.end, S.z + S.v * DT);
  S.vz = S.v;
  S.vx = 0;
  if (S.flashTicks > 0) S.flashTicks--;
  if (S.rollTicks >= ROLL_TICKS) {
    S.phase = 'won';
    cues.push('win');
  }
}

function resolveContact(S, C, cues) {
  if (S.damage >= 100) {
    lose(S, 'Hull broke apart after four rim clips · fly the centre', cues);
    return;
  }
  if (Math.abs(S.x - channelX(C, S.z)) > LOSE_HALF) {
    lose(S, 'Left the channel · stay between the cliffs', cues);
    return;
  }
  const ground = shoreHeight(C, S.x, S.z);
  if (S.h <= ground) {
    if (ground > 0) {
      const rim = surfaceAt(C, S.x, S.z) === 'plateau';
      lose(S, rim ? 'Clipped the cliff top · clear the rim by 100 m' : 'Hit the cliff wall · steer back over the channel', cues);
      S.h = Math.max(S.h, ground);
    } else if (onStrip(C, S.x, S.z) || (S.z >= C.strip.start && S.z <= C.strip.end && Math.abs(S.x) <= C.strip.halfWidth + 20)) {
      touchDown(S, C, cues);
    } else {
      lose(S, S.z > C.strip.end ? 'Overran the strip into the sea' : 'Splashed into the sea · the strip lies ahead', cues, 'splash');
      S.h = 0;
    }
    return;
  }
  if (S.z > C.strip.end) lose(S, 'Overflew the runway · start the descent sooner', cues);
}

// ---- the tick ---------------------------------------------------------------------------------------

export function tickSortie(S, C, U) {
  const cues = [];
  if (S.phase === 'roll') {
    rollStep(S, C, cues);
    return cues;
  }
  if (S.phase !== 'air') return cues;
  const px = S.x;
  const pz = S.z;
  const ph = S.h;
  const stalledBefore = S.stalled;
  const fuelBefore = S.fuel;
  S.tick++;
  if (S.flashTicks > 0) S.flashTicks--;
  flyStep(S, C, U);
  if (S.stalled && !stalledBefore) cues.push('stall');
  if (fuelBefore >= LOW_FUEL && S.fuel < LOW_FUEL) cues.push('lowfuel');
  if (U.action && S.phase === 'air') releaseNow(S, C, cues);
  if (S.phase === 'air') crossGates(S, C, px, pz, ph, cues);
  if (S.phase === 'air') passedSites(S, C, cues);
  if (S.phase === 'air') resolveContact(S, C, cues);
  if (S.phase === 'air' && S.pick.mode === 1 && S.tick > SPRINT_TICKS) lose(S, 'Sprint clock ran out at 80 s', cues);
  return cues;
}

// ---- goal text --------------------------------------------------------------------------------------

export function sortieAlerts(S, C) {
  const out = [];
  if (S.phase !== 'air') return out;
  if (S.stalled) out.push({ id: 'stall', text: 'Stall · level wings, add power' });
  else if (S.fuel <= 0 && S.pick.mode !== 2) out.push({ id: 'fuel', text: 'Tank dry · glide to the strip' });
  else if (S.fuel < LOW_FUEL && S.pick.mode !== 2) out.push({ id: 'fuel', text: 'Fuel reserve ' + Math.floor(S.fuel) + '%' });
  else if (S.damage >= 50) out.push({ id: 'damage', text: 'Hull ' + Math.round(S.damage) + '% damaged' });
  else {
    const wind = windAt(C, S.z);
    if (Math.abs(wind) >= 5) out.push({ id: 'wind', text: 'Crosswind · steer ' + (wind > 0 ? 'left' : 'right') });
  }
  return out;
}

export function objective(S, C) {
  const c = C.contract;
  const mode = S.pick.mode;
  const target = S.next < GATE_COUNT ? C.gates[S.next] : null;
  const remaining = Math.max(0, Math.round((target ? target.z : C.strip.aim) - S.z));
  let label;
  let progress;
  if (mode === 1) {
    label = 'Sprint dash';
    progress = S.hits + ' / ' + SPRINT_HITS + ' rings · ' + Math.max(0, Math.ceil((SPRINT_TICKS - S.tick) / 60)) + ' s';
  } else if (mode === 2) {
    label = 'Practice flight';
    progress = S.hits + ' rings cleared';
  } else if (c.kind === 'ring') {
    label = 'Ring mail';
    progress = S.hits + ' / ' + c.need + ' rings';
  } else if (c.kind === 'canyon') {
    label = 'Canyon run';
    progress = S.lowHits + ' / ' + c.need + ' low rings';
  } else if (c.kind === 'strip') {
    label = 'Short strip';
    progress = 'Aim ' + Math.max(0, Math.round(C.strip.aim - S.z)) + ' m ahead';
  } else {
    const open = c.sites.find((id) => !S.served.includes(id) && !S.missed.includes(id));
    label = open ? (c.kind === 'rescue' ? 'Sea rescue · raft ' : 'Cargo drop · depot ') + open : c.name;
    progress = S.served.length + ' / ' + c.sites.length + (c.kind === 'rescue' ? ' lines' : ' drops');
  }
  if (S.next === GATE_COUNT - 1) label = 'Final ring · Land';
  else if (S.next >= GATE_COUNT) label = 'Land on the strip';
  const check = releaseCheck(S, C);
  let hint = '';
  let ready = false;
  if (check.site) {
    ready = check.ok;
    if (!check.open) hint = 'Window opens in ' + Math.round(check.site.z - c.window.len - S.z) + ' m';
    else if (check.ok) hint = 'Space · ' + c.verb + ' now';
    else hint = check.faults.join(' · ');
  }
  return { label, progress, remaining, ready, hint, site: check.site ? check.site.id : 0 };
}
