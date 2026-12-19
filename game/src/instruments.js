// instruments.js — the flight HUD. The centre stays clear: three large tabular primaries (speed km/h,
// altitude m, score), a heading tape top centre, the goal and wind upper left, one named hazard at a
// time, and a 24 px sill with fuel, damage, power and the final-approach numbers.
// Colour carries meaning: white figures, mint guidance, amber for the one live hazard, red for failure.

import { finalApproach, landingBand, neutralSink, predictedOffset, LAND_SPEED_MAX } from './flight.js';
import { sortieAlerts } from './sortie.js';
import { contractRules } from './missions.js';
import { project } from './scene.js';
import { windAt } from './terrain.js';

export const MONO = '"DejaVu Sans Mono","Liberation Mono",Menlo,Consolas,monospace';
export const SANS = '"DejaVu Sans","Helvetica Neue",Helvetica,Arial,sans-serif';
export const PALETTE = { ink: '#102C42', chalk: '#F5FBF3', mint: '#64FFDC', amber: '#FFC04C', red: '#FF6B5E' };

export function drawInstruments(ctx, S, C, goal) {
  const hazard = chooseHazard(S, C);
  drawGoal(ctx, S, C, goal);
  drawWind(ctx, S, C);
  drawRules(ctx, S, C);
  drawHeading(ctx, S);
  drawPrimary(ctx, 24, 628, 'Speed km/h', String(Math.round(S.v * 3.6)), S.v * 3.6, 10, speedBand(S, C));
  drawPrimary(ctx, 956, 628, 'Altitude m', String(Math.round(S.h)), S.h, 5, null);
  drawScore(ctx, S);
  drawSill(ctx, S, C);
  if (hazard) drawHazard(ctx, hazard);
  drawFlash(ctx, S);
  drawTargetArrow(ctx, S, C);
}

// the single hazard to name now: stall, fuel, damage, speed over the landing limit, then crosswind
export function chooseHazard(S, C) {
  const alerts = sortieAlerts(S, C);
  const first = alerts.find((a) => a.id !== 'wind');
  if (first) return first;
  if (finalApproach(S, C) && S.v > LAND_SPEED_MAX) return { id: 'speed', text: 'Ease throttle · ' + Math.round(LAND_SPEED_MAX * 3.6) + ' km/h max' };
  return alerts[0] || null;
}

export function windLine(S, C) {
  const w = windAt(C, S.z);
  const mag = Math.abs(w);
  if (mag < 0.5) return 'Calm air · 0 m/s';
  return 'Crosswind ' + (w > 0 ? '→' : '←') + ' ' + Math.round(mag) + ' m/s';
}

// ---- helpers ----------------------------------------------------------------------------------------

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = alpha === undefined ? PALETTE.ink : 'rgba(16,44,66,' + alpha + ')';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245,251,243,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align, mono, weight) {
  ctx.font = (weight || '700') + ' ' + size + 'px ' + (mono ? MONO : SANS);
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function drawGoal(ctx, S, C, goal) {
  panel(ctx, 24, 16, 380, 114);
  text(ctx, goal.label, 40, 52, 28, PALETTE.chalk);
  text(ctx, goal.progress, 40, 84, 24, PALETTE.mint, 'left', false, '600');
  const line = goal.ready || goal.hint ? goal.hint : S.next >= C.gates.length ? 'Aim bars ' + goal.remaining + ' m ahead' : 'Ring ' + (S.next + 1) + ' · ' + goal.remaining + ' m ahead';
  text(ctx, line, 40, 114, 24, goal.ready ? PALETTE.mint : PALETTE.chalk, 'left', false, '600');
}

// the live numeric limits of Canyon run and Short strip, under the wind panel (Dispatch only: no job in Sprint/Practice).
// Canyon figures turn mint while the plane is inside the limit; the strip limits stay chalk, the sill shows the live values.
export function hasRulePanel(S, C) {
  return S.pick.mode === 0 && contractRules(C.contract).length > 0;
}

function drawRules(ctx, S, C) {
  if (!hasRulePanel(S, C)) return;
  const rules = contractRules(C.contract);
  panel(ctx, 24, 194, 380, 76);
  const kind = C.contract.kind;
  const ok = [kind === 'canyon' && S.h <= C.contract.ceiling, kind === 'canyon' && S.v >= C.contract.minSpeed];
  rules.forEach((r, i) => {
    let size = 24;
    ctx.font = '600 ' + size + 'px ' + SANS;
    while (size > 17 && ctx.measureText(r).width > 348) {
      size -= 1;
      ctx.font = '600 ' + size + 'px ' + SANS;
    }
    text(ctx, r, 40, 226 + i * 32, size, ok[i] ? PALETTE.mint : PALETTE.chalk, 'left', false, '600');
  });
}

function drawWind(ctx, S, C) {
  panel(ctx, 24, 138, 380, 48);
  const w = windAt(C, S.z);
  ctx.save();
  ctx.translate(58, 162);
  const dir = w >= 0 ? 1 : -1;
  ctx.fillStyle = PALETTE.chalk;
  if (Math.abs(w) >= 0.5) {
    ctx.beginPath();
    ctx.moveTo(dir * 18, 0);
    ctx.lineTo(dir * 4, -12);
    ctx.lineTo(dir * 4, -5);
    ctx.lineTo(dir * -18, -5);
    ctx.lineTo(dir * -18, 5);
    ctx.lineTo(dir * 4, 5);
    ctx.lineTo(dir * 4, 12);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillRect(-14, -3, 28, 6);
  }
  ctx.restore();
  text(ctx, windLine(S, C), 90, 171, 24, PALETTE.chalk, 'left', false, '600');
}

function drawHeading(ctx, S) {
  const x = 464;
  const w = 352;
  panel(ctx, x, 14, w, 82);
  const deg = Math.round(S.heading) % 360;
  text(ctx, String(deg).padStart(3, '0') + '°', 640, 52, 36, PALETTE.chalk, 'center', true);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 6, 58, w - 12, 34);
  ctx.clip();
  const px = 2.2;
  for (let d = Math.floor(S.heading - 80); d <= S.heading + 80; d++) {
    if (d % 5 !== 0) continue;
    const sx = 640 + (d - S.heading) * px;
    const major = d % 10 === 0;
    ctx.fillStyle = PALETTE.chalk;
    ctx.fillRect(sx - 1, 60, 2, major ? 14 : 8);
    if (d % 30 === 0) {
      const v = ((d % 360) + 360) % 360;
      text(ctx, v === 0 ? 'N' : String(v).padStart(3, '0'), sx, 90, 16, PALETTE.mint, 'center', true);
    }
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.mint;
  ctx.beginPath();
  ctx.moveTo(640, 60);
  ctx.lineTo(633, 52);
  ctx.lineTo(647, 52);
  ctx.closePath();
  ctx.fill();
}

function speedBand(S, C) {
  if (S.next < C.gates.length - 1) return null;
  const b = landingBand(C);
  return { lo: b.lo * 3.6, hi: b.hi * 3.6 };
}

// a primary readout: label, 60 px bold figure on solid ink, and a moving tick tape at the outer edge
function drawPrimary(ctx, x, y, label, value, raw, step, band) {
  const w = 300;
  const h = 114;
  panel(ctx, x, y, w, h);
  text(ctx, label, x + 18, y + 34, 26, PALETTE.chalk, 'left', false, '600');
  text(ctx, value, x + 18, y + 98, 60, PALETTE.chalk, 'left', true);
  const tx = x + w - 46;
  ctx.save();
  ctx.beginPath();
  ctx.rect(tx, y + 8, 38, h - 16);
  ctx.clip();
  // one tick every `step` units, 14 px apart, a long tick on every other one
  const per = 14 / step;
  const mid = y + h / 2;
  const lo = Math.floor((raw - 60 / per) / step) * step;
  if (band) {
    const yHi = mid - (band.hi - raw) * per;
    const yLo = mid - (band.lo - raw) * per;
    ctx.fillStyle = 'rgba(100,255,220,0.38)';
    ctx.fillRect(tx, yHi, 38, yLo - yHi);
  }
  for (let v = lo; v <= raw + 60 / per; v += step) {
    const ty = mid - (v - raw) * per;
    const long = Math.round(v / step) % 2 === 0;
    ctx.fillStyle = PALETTE.chalk;
    ctx.fillRect(tx + (long ? 10 : 22), ty - 1, long ? 28 : 16, 2);
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.mint;
  ctx.beginPath();
  ctx.moveTo(tx - 2, y + h / 2);
  ctx.lineTo(tx - 12, y + h / 2 - 8);
  ctx.lineTo(tx - 12, y + h / 2 + 8);
  ctx.closePath();
  ctx.fill();
}

function drawScore(ctx, S) {
  panel(ctx, 956, 16, 300, 112);
  text(ctx, 'Score', 974, 50, 26, PALETTE.chalk, 'left', false, '600');
  text(ctx, String(S.score), 974, 112, 60, PALETTE.chalk, 'left', true);
}

function drawSill(ctx, S, C) {
  panel(ctx, 24, 752, 1232, 40, 0.94);
  const dry = S.fuel <= 0 && S.pick.mode !== 2;
  const lowFuel = S.fuel < 20 && S.pick.mode !== 2;
  const fuelText = S.pick.mode === 2 ? 'Fuel ∞' : 'Fuel ' + Math.floor(S.fuel) + '%';
  // six fixed columns; every cell is clamped to its own column (and so to the 1232 px panel) by sillText
  sillText(ctx, fuelText, 44, 170, dry || lowFuel ? PALETTE.amber : PALETTE.chalk);
  sillText(ctx, 'Damage ' + clampInt(S.damage, 0, 100) + '%', 224, 190, S.damage >= 50 ? PALETTE.amber : PALETTE.chalk);
  sillText(ctx, 'Power ' + clampInt(S.throttle * 100, 0, 100) + '%', 434, 160, PALETTE.chalk);
  if (finalApproach(S, C) || S.next >= C.gates.length - 1) {
    sillText(ctx, 'Sink ' + Math.min(99.9, Math.abs(S.vs)).toFixed(1) + ' m/s', 614, 190, PALETTE.mint);
    sillText(ctx, 'Lat ' + clampInt(Math.abs(S.x), 0, 999) + ' m', 824, 130, PALETTE.mint);
    if (S.next >= C.gates.length) sillText(ctx, 'Touch ' + touchLabel(S, C), 974, 262, PALETTE.mint);
  } else {
    sillText(ctx, 'Target sink ' + neutralSink(S, C).toFixed(1) + ' m/s', 614, 330, PALETTE.chalk);
  }
}

function clampInt(v, lo, hi) {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

// predicted touchdown offset, only once the plane is on the final and actually descending; otherwise a dash.
// Clamped to ±999 m so a long flat float never prints a wide number.
function touchLabel(S, C) {
  if (S.h <= 0 || S.vs > -0.3) return '-- m';
  const off = Math.round(predictedOffset(S, C));
  if (off > 999) return '>+999 m';
  if (off < -999) return '<-999 m';
  return (off >= 0 ? '+' : '') + off + ' m';
}

// one sill cell: 24 px mono in a column of `colW` px starting at x; the font shrinks (never below 16 px) until it fits
function sillText(ctx, str, x, colW, color) {
  let size = 24;
  ctx.font = '600 ' + size + 'px ' + MONO;
  while (size > 16 && ctx.measureText(str).width > colW) {
    size -= 1;
    ctx.font = '600 ' + size + 'px ' + MONO;
  }
  text(ctx, str, x, 780, size, color, 'left', true, '600');
}

function drawHazard(ctx, hazard) {
  ctx.font = '700 30px ' + SANS;
  const w = ctx.measureText(hazard.text).width + 78;
  const x = 640 - w / 2;
  panel(ctx, x, 104, w, 46);
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.moveTo(x + 24, 114);
  ctx.lineTo(x + 38, 140);
  ctx.lineTo(x + 10, 140);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(x + 23, 122, 2.5, 9);
  ctx.fillRect(x + 23, 133, 2.5, 3);
  text(ctx, hazard.text, x + 54, 137, 30, PALETTE.amber, 'left', false, '700');
}

function drawFlash(ctx, S) {
  if (!S.flash || S.flashTicks <= 0) return;
  panel(ctx, 956, 136, 300, 46);
  let size = 26;
  ctx.font = '700 ' + size + 'px ' + SANS;
  while (size > 20 && ctx.measureText(S.flash).width > 272) {
    size -= 1;
    ctx.font = '700 ' + size + 'px ' + SANS;
  }
  text(ctx, S.flash, 1106, 166, size, PALETTE.mint, 'center', false, '700');
}

// off-axis guidance: an arrow at the screen edge only when the target ring leaves the view
function drawTargetArrow(ctx, S, C) {
  if (S.next >= C.gates.length) return;
  const g = C.gates[S.next];
  const p = project(S, g.x, g.h, g.z);
  if (p.d <= 4) return;
  const inside = p.x > 80 && p.x < 1200 && p.y > 200 && p.y < 620;
  if (inside) return;
  const cx = Math.max(60, Math.min(1220, p.x));
  const cy = Math.max(hasRulePanel(S, C) ? 292 : 210, Math.min(610, p.y));
  const a = Math.atan2(p.y - cy, p.x - cx);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Number.isFinite(a) && (p.x !== cx || p.y !== cy) ? a : p.x < 640 ? Math.PI : 0);
  ctx.fillStyle = PALETTE.mint;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(-12, -22);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-12, 22);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}
