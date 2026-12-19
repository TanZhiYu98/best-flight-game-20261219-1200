// flight.js — fixed-step kinematics: bank, yaw, throttle, speed, stall, fuel and the glide assist.
// flyStep advances a plain-JSON state S by 1/60 s; landingFault reports the first reason a contact is unsafe.

import { windAt } from './terrain.js';

export const DT = 1 / 60;
export const MAX_ALTITUDE = 200;
export const LOW_FUEL = 20;
export const LAND_SPEED_MAX = 52;
export const LAND_SINK_MAX = 4;
export const LAND_BANK_MAX = 12;
export const LAND_YAW_MAX = 8;
export const LAND_X_MAX = 36;

const rad = Math.PI / 180;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function approach(value, target, rate, agility) {
  return value + (target - value) * Math.min(1, (rate * agility) / 60);
}

export function wrapDegrees(d) {
  return ((d % 360) + 360) % 360;
}

export function stallLimit(S, C) {
  const b = S.bank / 36;
  return C.plane.stall + 4 * b * b;
}

// speed the engine is asking for (m/s); the HUD target band reads the same function
export function targetSpeed(S, C, climb) {
  const p = C.plane;
  if (S.fuel <= 0) return p.stall + 6;
  const b = S.bank / 36;
  return 24 + (p.top - 24) * S.throttle - 7 * b * b - 0.06 * S.damage - 4 * Math.max(0, climb);
}

export function landingBand(C) {
  return { lo: C.plane.stall + 2, hi: LAND_SPEED_MAX };
}

export function finalApproach(S, C) {
  return S.next >= C.gates.length && S.fuel > 0 && !S.stalled;
}

// descent rate (positive down) that would arrive at the aim point at the present ground speed
export function neutralSink(S, C) {
  return clamp((S.h * S.vz) / Math.max(1, C.strip.aim - S.z), 1, 4.5);
}

// metres past (+) or short of (-) the aim point where the plane would touch down if the sink held
export function predictedOffset(S, C) {
  const sink = Math.max(0.5, -S.vs);
  return S.z + (S.vz * Math.max(0, S.h)) / sink - C.strip.aim;
}

export function flyStep(S, C, U) {
  const p = C.plane;
  const a = p.agility;
  const practice = S.pick.mode === 2;
  const dry = S.fuel <= 0 && !practice;

  if (dry) S.throttle = 0;
  else S.throttle = clamp(S.throttle + 0.4 * U.power * DT, 0, 1);

  S.bank = approach(S.bank, 36 * U.steer, 5, a);
  S.yaw = approach(S.yaw, 0.65 * S.bank, 4, a);

  S.v = approach(S.v, targetSpeed(S, C, U.climb), 0.55, a);

  const limit = stallLimit(S, C);
  if (!S.stalled && S.v < limit) S.stalled = true;
  else if (S.stalled && S.v >= limit + 3) S.stalled = false;

  let sinkTarget;
  if (S.stalled) sinkTarget = -11 + 3 * U.climb;
  else if (dry) sinkTarget = -4 + U.climb;
  else if (finalApproach(S, C)) sinkTarget = -neutralSink(S, C) + 6 * U.climb;
  else sinkTarget = 10 * U.climb;
  S.vs = approach(S.vs, sinkTarget, 5, a);
  S.h = Math.min(MAX_ALTITUDE, S.h + S.vs * DT);

  const wind = windAt(C, S.z);
  S.vx = S.v * Math.sin(S.yaw * rad) + wind;
  S.vz = S.v * Math.cos(S.yaw * rad);
  S.x += S.vx * DT;
  S.z += S.vz * DT;
  S.heading = wrapDegrees(C.bearing + S.yaw);

  if (!practice && !dry) {
    const burn = (0.42 + 1.65 * S.throttle * S.throttle) * p.burn * DT;
    S.fuel = Math.max(0, S.fuel - burn);
  }
}

// first reason this contact is unsafe, with the measured value and what to do about it; '' when safe
export function landingFault(S, C) {
  const p = C.plane;
  const strip = C.strip;
  if (S.stalled) return 'Stalled on contact · keep speed above ' + Math.round((p.stall + 2) * 3.6) + ' km/h';
  if (S.z < strip.start || S.z > strip.end) return 'Touched down off the runway · aim for the bars';
  if (Math.abs(S.x) > LAND_X_MAX) return 'Off the centre line by ' + Math.round(Math.abs(S.x)) + ' m · limit ' + LAND_X_MAX + ' m';
  const lo = p.stall + 2;
  if (S.v < lo) return 'Too slow: ' + Math.round(S.v * 3.6) + ' km/h · add power above ' + Math.round(lo * 3.6);
  if (S.v > LAND_SPEED_MAX) return 'Too fast: ' + Math.round(S.v * 3.6) + ' km/h · ease throttle below ' + Math.round(LAND_SPEED_MAX * 3.6);
  if (Math.abs(S.vs) > LAND_SINK_MAX) return 'Sink ' + Math.abs(S.vs).toFixed(1) + ' m/s · flare earlier, limit ' + LAND_SINK_MAX.toFixed(1);
  if (Math.abs(S.bank) > LAND_BANK_MAX) return 'Wings tilted ' + Math.round(Math.abs(S.bank)) + '° · level to ' + LAND_BANK_MAX + '°';
  if (Math.abs(S.yaw) > LAND_YAW_MAX) return 'Crabbed ' + Math.round(Math.abs(S.yaw)) + '° · straighten to ' + LAND_YAW_MAX + '°';
  return '';
}
