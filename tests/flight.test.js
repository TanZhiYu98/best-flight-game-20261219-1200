// flight.test.js — probes for the pure modules (missions, terrain, flight, sortie) in bare Node, no DOM.
// Run: node --test tests/flight.test.js

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTRACTS, GATE_COUNT, MODES, PLANES, ROUTES, WEATHERS, cyclePick, defaultPick, gateOffset, landmarkCount,
  makeCourse, missionCount, nextPick, ringCount,
} from '../game/src/missions.js';
import { channelX, cliffScale, shoreHeight, surfaceAt, windAt } from '../game/src/terrain.js';
import { flyStep, landingFault, predictedOffset, stallLimit } from '../game/src/flight.js';
import { NO_INPUT, jobFault, launch, objective, releaseCheck, tickSortie } from '../game/src/sortie.js';

const rig = (over) => launch({ ...defaultPick(), ...over }, 417);
const hold = (patch) => ({ ...NO_INPUT, ...patch });

// park the plane half a metre short of a gate so the next tick crosses it with the given offsets
function aimAt(S, C, id, dx, dh) {
  const g = C.gates[id - 1];
  S.next = id - 1;
  S.z = g.z - 0.5;
  S.x = g.x + dx;
  S.h = g.h + dh;
  S.vs = 0;
}

test('tables: counts come from the arrays and ids are unique', () => {
  assert.equal(ROUTES.length, 12);
  assert.equal(CONTRACTS.length, 5);
  assert.equal(PLANES.length, 6);
  assert.equal(WEATHERS.length, 6);
  assert.equal(MODES.length, 3);
  assert.equal(missionCount(), 60);
  assert.equal(ringCount(), 144);
  assert.equal(landmarkCount(), 36);
  for (const table of [ROUTES, CONTRACTS, PLANES, WEATHERS, MODES]) {
    assert.equal(new Set(table.map((r) => r.id)).size, table.length);
  }
  for (const r of ROUTES) assert.equal(r.knots.length, 9);
  const dirs = new Set(ROUTES.map((r) => r.bearing));
  assert.equal(dirs.size, 12);
});

test('every pick builds a course with 12 gates, 3 marks and ordered sites', () => {
  let n = 0;
  for (let r = 0; r < ROUTES.length; r++) for (let c = 0; c < CONTRACTS.length; c++) {
    const C = makeCourse({ route: r, plane: 0, contract: c, mode: 0 }, 417);
    assert.equal(C.gates.length, GATE_COUNT);
    assert.equal(C.marks.length, 3);
    assert.deepEqual(C.marks.map((m) => m.z), [780, 1820, 3310]);
    assert.deepEqual(C.sites.map((s) => s.id), CONTRACTS[c].sites);
    n++;
  }
  assert.equal(n, 60);
  const pearl = makeCourse(defaultPick(), 417);
  assert.deepEqual(pearl.gates.map((g) => g.x), [0, 0, 0, 0, 24, 24, 0, -24, 0, 0, 0, 0]);
  assert.deepEqual(pearl.gates.map((g) => g.h), [90, 90, 78, 60, 55, 55, 60, 65, 76, 70, 60, 60]);
  assert.equal(pearl.gates[11].z, 3120);
});

test('selection: stepping the pick reaches every route, plane, contract and mode; Next cycles contracts then routes', () => {
  for (const [field, size] of [['route', 12], ['plane', 6], ['contract', 5], ['mode', 3]]) {
    let p = defaultPick();
    const seen = new Set();
    for (let i = 0; i < size; i++) { seen.add(p[field]); p = cyclePick(p, field, 1); }
    assert.equal(seen.size, size);
    assert.equal(cyclePick(defaultPick(), field, -1)[field], size - 1);
  }
  let p = defaultPick();
  const ids = new Set();
  for (let i = 0; i < 60; i++) { ids.add(p.route * 5 + p.contract); p = nextPick(p); }
  assert.equal(ids.size, 60);
  assert.deepEqual(p, defaultPick());
});

test('terrain: channel follows gates, wind tapers to zero, shore shares one surface', () => {
  const C = makeCourse({ route: 1, plane: 0, contract: 0, mode: 0 }, 417);
  assert.equal(channelX(C, 0 - 500), 0);
  assert.equal(channelX(C, C.gates[4].z), C.gates[4].x);
  assert.equal(channelX(C, 4000), 0);
  assert.equal(windAt(C, 100), 6);
  assert.equal(windAt(C, 3120), 6);
  assert.ok(Math.abs(windAt(C, 3520) - 3) < 1e-9);
  assert.equal(windAt(C, 3920), 0);
  const mid = channelX(C, 1000);
  assert.equal(shoreHeight(C, mid, 1000), 0);
  assert.equal(shoreHeight(C, mid + 105, 1000), 0);
  assert.equal(shoreHeight(C, mid + 135, 1000), 47.5);
  assert.equal(shoreHeight(C, mid + 165, 1000), 95);
  assert.equal(shoreHeight(C, mid - 200, 1000), 95);
  assert.equal(shoreHeight(C, 200, 4100), 0);
  assert.equal(cliffScale(3650), 0.5);
});

test('terrain: surfaces are classified, and a cliff contact names the wall or the rim', () => {
  const C = makeCourse({ route: 2, plane: 0, contract: 0, mode: 0 }, 417);
  const mid = channelX(C, 1500);
  assert.equal(surfaceAt(C, mid, 1500), 'water');
  assert.equal(surfaceAt(C, mid + 140, 1500), 'slope');
  assert.equal(surfaceAt(C, mid - 190, 1500), 'plateau');
  assert.equal(surfaceAt(C, 0, 4100), 'strip');
  const wall = rig({ route: 2 });
  Object.assign(wall.S, { z: 1499.5, h: 20 });
  wall.S.x = channelX(wall.C, 1500) + 140;
  tickSortie(wall.S, wall.C, NO_INPUT);
  assert.equal(wall.S.phase, 'lost');
  assert.match(wall.S.reason, /cliff wall/);
  const rim = rig({ route: 2 });
  Object.assign(rim.S, { z: 1499.5, h: 20 });
  rim.S.x = channelX(rim.C, 1500) - 190;
  tickSortie(rim.S, rim.C, NO_INPUT);
  assert.match(rim.S.reason, /cliff top/);
});

test('determinism: 600 identical ticks replay to identical serialised state', () => {
  const script = (i) => hold({ steer: Math.sin(i / 40), climb: Math.cos(i / 55) * 0.4, power: i % 90 < 10 ? 1 : 0 });
  const run = () => {
    const { S, C } = rig({ route: 1 });
    for (let i = 0; i < 600; i++) tickSortie(S, C, script(i));
    return JSON.stringify(S);
  };
  assert.equal(run(), run());
});

test('state round-trips through JSON and the next tick is identical', () => {
  const { S, C } = rig({ route: 3, plane: 2 });
  for (let i = 0; i < 200; i++) tickSortie(S, C, hold({ steer: 0.3, climb: -0.1 }));
  const copy = JSON.parse(JSON.stringify(S));
  tickSortie(S, C, hold({ steer: -0.2 }));
  tickSortie(copy, C, hold({ steer: -0.2 }));
  assert.equal(JSON.stringify(copy), JSON.stringify(S));
});

test('fuel: level Tern at half throttle burns 0.8325 in 60 ticks', () => {
  const { S, C } = rig();
  S.throttle = 0.5;
  for (let i = 0; i < 60; i++) flyStep(S, C, NO_INPUT);
  assert.ok(Math.abs(100 - S.fuel - 0.8325) < 1e-6, 'burned ' + (100 - S.fuel));
});

test('fuel: Practice never burns, a dry tank glides toward stall speed plus six', () => {
  const p = rig({ mode: 2 });
  for (let i = 0; i < 300; i++) flyStep(p.S, p.C, NO_INPUT);
  assert.equal(p.S.fuel, 100);
  const { S, C } = rig();
  S.fuel = 0;
  S.v = 60;
  const h0 = S.h;
  for (let i = 0; i < 900; i++) flyStep(S, C, hold({ power: 1 }));
  assert.equal(S.throttle, 0);
  assert.ok(Math.abs(S.v - (C.plane.stall + 6)) < 0.5, 'glide speed ' + S.v);
  assert.ok(S.h < h0 - 20);
});

test('handling: full bank is slower than level, agility differs between planes', () => {
  const lvl = rig();
  const bnk = rig();
  for (let i = 0; i < 300; i++) { flyStep(lvl.S, lvl.C, NO_INPUT); flyStep(bnk.S, bnk.C, hold({ steer: 1 })); }
  assert.ok(bnk.S.v < lvl.S.v - 3, bnk.S.v + ' vs ' + lvl.S.v);
  assert.ok(Math.abs(bnk.S.bank - 36) < 1);
  const rates = PLANES.map((pl) => {
    const t = rig({ plane: PLANES.indexOf(pl) });
    for (let i = 0; i < 20; i++) flyStep(t.S, t.C, hold({ steer: 1 }));
    return t.S.bank;
  });
  assert.equal(new Set(rates.map((b) => b.toFixed(4))).size, 6);
  assert.ok(rates[PLANES.findIndex((p) => p.id === 'petrel')] > rates[PLANES.findIndex((p) => p.id === 'parcel')]);
});

test('stall: enters at 31, holds at 34, recovers at 36 with wings level', () => {
  const { S, C } = rig();
  S.throttle = 0.65;
  assert.equal(stallLimit(S, C), 32);
  S.v = 31; flyStep(S, C, NO_INPUT);
  assert.equal(S.stalled, true);
  S.v = 34; flyStep(S, C, NO_INPUT);
  assert.equal(S.stalled, true);
  S.v = 36; flyStep(S, C, NO_INPUT);
  assert.equal(S.stalled, false);
  S.bank = 36; S.v = 35; S.stalled = false; flyStep(S, C, NO_INPUT);
  assert.equal(S.stalled, true);
});

test('rings: Practice errors 0/20/35/42 m score 150/100/0/0 with damage 0/0/25/0', () => {
  const expect = [[0, 150, 0], [20, 100, 0], [35, 0, 25], [42, 0, 0]];
  for (const [err, score, damage] of expect) {
    const { S, C } = rig({ mode: 2 });
    aimAt(S, C, 1, err, 0);
    const cues = tickSortie(S, C, NO_INPUT);
    assert.equal(S.score, score, 'score at ' + err);
    assert.equal(S.damage, damage, 'damage at ' + err);
    assert.equal(S.next, 1);
    if (err === 0) assert.ok(cues.includes('chime2'));
    if (err === 35) assert.ok(cues.includes('clip') && S.effect.kind === 'spark');
  }
});

test('rings: the fourth rim clip destroys the hull; each gate scores once', () => {
  const { S, C } = rig({ mode: 2 });
  for (let id = 1; id <= 4; id++) {
    aimAt(S, C, id, 35, 0);
    assert.equal(S.phase, 'air');
    tickSortie(S, C, NO_INPUT);
  }
  assert.equal(S.damage, 100);
  assert.equal(S.phase, 'lost');
  assert.match(S.reason, /rim clips/);
  const again = tickSortie(S, C, NO_INPUT);
  assert.deepEqual(again, []);
  const fresh = rig({ mode: 2 });
  aimAt(fresh.S, fresh.C, 1, 0, 0);
  tickSortie(fresh.S, fresh.C, NO_INPUT);
  for (let i = 0; i < 10; i++) tickSortie(fresh.S, fresh.C, NO_INPUT);
  assert.equal(fresh.S.score, 150);
});

test('cargo: early, valid, repeated and fast releases', () => {
  const { S, C } = rig({ contract: 1 });
  const site = C.sites[0];
  S.next = 3; S.z = site.z - 300; S.x = site.x; S.h = 60; S.v = 55;
  tickSortie(S, C, hold({ action: true }));
  assert.deepEqual(S.served, [], 'early press does nothing');
  assert.equal(S.phase, 'air');
  S.z = site.z - 100; S.next = 4;
  assert.equal(releaseCheck(S, C).ok, true);
  const cues = tickSortie(S, C, hold({ action: true }));
  assert.deepEqual(S.served, [5]);
  assert.equal(S.score, 300);
  assert.ok(cues.includes('drop') && S.effect.kind === 'chute');
  S.z = site.z - 90;
  tickSortie(S, C, hold({ action: true }));
  assert.equal(S.score, 300, 'a second press adds nothing');
  const fast = rig({ contract: 1 });
  fast.S.next = 3; fast.S.z = site.z - 100; fast.S.h = 60; fast.S.v = 70; fast.S.throttle = 1;
  tickSortie(fast.S, fast.C, hold({ action: true }));
  assert.equal(fast.S.phase, 'lost');
  assert.match(fast.S.reason, /Missed depot 5/);
});

test('rescue: too fast loses, a slow low pass lands the line', () => {
  const ok = rig({ route: 10, plane: 1, contract: 4 });
  const site = ok.C.sites[0];
  ok.S.next = 3; ok.S.z = site.z - 60; ok.S.x = site.x + 10; ok.S.h = 40; ok.S.v = 40; ok.S.throttle = 0.4;
  const cues = tickSortie(ok.S, ok.C, hold({ action: true }));
  assert.deepEqual(ok.S.served, [4]);
  assert.ok(cues.includes('rescue') && ok.S.effect.kind === 'line');
  const fast = rig({ route: 10, plane: 1, contract: 4 });
  fast.S.next = 3; fast.S.z = site.z - 60; fast.S.h = 40; fast.S.v = 60; fast.S.throttle = 1;
  tickSortie(fast.S, fast.C, hold({ action: true }));
  assert.equal(fast.S.phase, 'lost');
  const skip = rig({ route: 10, plane: 1, contract: 4 });
  skip.S.next = 3; skip.S.z = site.z + 0.5; skip.S.h = 40;
  tickSortie(skip.S, skip.C, NO_INPUT);
  assert.equal(skip.S.phase, 'lost');
  assert.match(skip.S.reason, /Flew past raft 4/);
});

test('canyon: a ring above the ceiling is not low; an out-of-reach quota fails with a reason', () => {
  const { S, C } = rig({ contract: 3 });
  S.v = 60;
  aimAt(S, C, 4, 0, 0); tickSortie(S, C, NO_INPUT);
  assert.equal(S.lowHits, 1);
  aimAt(S, C, 5, 0, 30); tickSortie(S, C, NO_INPUT);
  assert.equal(S.hits, 2);
  assert.equal(S.lowHits, 1, 'h=85 is above the 65 m ceiling');
  assert.equal(S.phase, 'air', 'rings 6 and 7 still allow three low hits');
  aimAt(S, C, 6, 0, 30); tickSortie(S, C, NO_INPUT);
  assert.equal(S.phase, 'lost', 'only ring 7 left cannot reach three');
  assert.match(S.reason, /Canyon quota out of reach/);
});

test('sprint: eight rings and a landing before 4800 ticks, timeout otherwise', () => {
  const { S, C } = rig({ mode: 1 });
  S.tick = 4799;
  tickSortie(S, C, NO_INPUT);
  assert.equal(S.phase, 'air');
  tickSortie(S, C, NO_INPUT);
  assert.equal(S.phase, 'lost');
  assert.match(S.reason, /Sprint clock/);
  const hit = rig({ mode: 1 });
  hit.S.hits = 8; hit.S.touchdown = { z: 4120, x: 0, v: 40, vs: -1, bank: 0 };
  assert.equal(jobFault(hit.S, hit.C), '');
  hit.S.hits = 7;
  assert.match(jobFault(hit.S, hit.C), /needs 8/);
});

test('landingFault: boundaries accepted, each excess rejected alone', () => {
  const { S, C } = rig();
  const safe = () => { Object.assign(S, { z: 4100, x: 36, v: 34, vs: -4, bank: 12, yaw: 8, stalled: false }); };
  safe();
  assert.equal(landingFault(S, C), '');
  S.v = 52; assert.equal(landingFault(S, C), '');
  safe(); S.v = 33.9; assert.match(landingFault(S, C), /Too slow/);
  safe(); S.v = 52.1; assert.match(landingFault(S, C), /Too fast/);
  safe(); S.vs = -4.1; assert.match(landingFault(S, C), /Sink/);
  safe(); S.bank = -12.1; assert.match(landingFault(S, C), /Wings tilted/);
  safe(); S.yaw = 8.1; assert.match(landingFault(S, C), /Crabbed/);
  safe(); S.x = -36.1; assert.match(landingFault(S, C), /centre line/);
  safe(); S.z = 3919; assert.match(landingFault(S, C), /off the runway/);
  safe(); S.z = 4601; assert.match(landingFault(S, C), /off the runway/);
  safe(); S.stalled = true; assert.match(landingFault(S, C), /Stalled/);
});

test('short strip: neutral glide from a cleared gate 12 lands and wins within 24 s', () => {
  const { S, C } = rig({ contract: 2 });
  Object.assign(S, { next: 12, hits: 12, centres: 12, score: 1800, z: 3120, x: 0, h: 60, v: 48, vz: 48, throttle: 24 / 56, vs: -2.88 });
  let ticks = 0;
  let touch = 0;
  while (S.phase === 'air' && ticks < 3000) { tickSortie(S, C, NO_INPUT); ticks++; }
  touch = ticks;
  assert.equal(S.phase, 'roll');
  assert.ok(touch <= 24 * 60, 'touched at tick ' + touch);
  while (S.phase === 'roll') tickSortie(S, C, NO_INPUT);
  assert.equal(S.phase, 'won');
  assert.ok(Math.abs(S.touchdown.z - C.strip.aim) <= 70);
  assert.ok(S.score >= 1800 + 500, 'score ' + S.score);
  assert.equal(JSON.stringify(S.touchdown).includes('NaN'), false);
});

test('landing: one result even when stall, fuel and crash coincide; a rough landing loses with the first fault', () => {
  const { S, C } = rig({ contract: 2 });
  Object.assign(S, { next: 12, z: 4100, x: 0, h: 0.05, v: 40, vs: -9, throttle: 0.3, stalled: false });
  const cues = tickSortie(S, C, NO_INPUT);
  assert.equal(S.phase, 'lost');
  assert.equal(cues.filter((c) => c === 'crash').length, 1);
  assert.match(S.reason, /Sink/);
  const sea = rig();
  Object.assign(sea.S, { z: 1000, h: 0.03, vs: -3 });
  tickSortie(sea.S, sea.C, NO_INPUT);
  assert.equal(sea.S.phase, 'lost');
  assert.match(sea.S.reason, /sea/);
});

test('objective and predictor read the same state the HUD does', () => {
  const { S, C } = rig({ route: 1 });
  Object.assign(S, { next: 11, hits: 11, centres: 11, score: 1650, z: 2950, h: 72 });
  const o = objective(S, C);
  assert.equal(o.label, 'Final ring · Land');
  assert.equal(o.remaining, 170);
  S.vs = -3;
  assert.ok(predictedOffset(S, C) > 0);
});
