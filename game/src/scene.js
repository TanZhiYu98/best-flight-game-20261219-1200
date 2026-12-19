// scene.js — the enamel travel-poster approach view. drawApproach projects sky, ridges, clouds, the
// faceted cliff channel, landmarks, runway, delivery sites and rings far-to-near in 25 m strips, then
// hands over to aircraft.js. Everything here reads state; nothing is mutated and nothing is random
// (scenery comes from a seeded xorshift32 built once per seed).

import { drawPlane, PLANE_X, PLANE_Y } from './aircraft.js';
import { channelX, cliffScale, shoreHeight } from './terrain.js';

export const view = { reduced: false };
export const SCREEN_W = 1280;
export const SCREEN_H = 800;
export const HORIZON = 265;
export const FOCAL = 860;

export function drawApproach(ctx, S, C) {
  const art = sceneryFor(C);
  const pal = paletteFor(C.weather);
  paintSky(ctx, S, C, pal, art);
  paintSea(ctx, pal);
  paintWorld(ctx, S, C, pal, art);
  paintEffects(ctx, S, C, pal);
  paintStreaks(ctx, S, art);
  drawPlane(ctx, S, C);
  paintPlaneEffects(ctx, S, C);
  paintWeatherFront(ctx, S, C, pal, art);
}

// screen position of a world point, plus the depth it was projected from
export function project(S, wx, wh, wz) {
  const d = wz - S.z + 32;
  const k = FOCAL / d;
  return { x: 640 + (wx - S.x) * k, y: HORIZON + (S.h + 12 - wh) * k, k, d };
}

// ---- constants and colour helpers -------------------------------------------------------------------

const VIEW = 2600;
const STEP = 25;
const INK = [16, 44, 66];
const CHALK = [245, 251, 243];
const MINT = '#64FFDC';
const PLATEAU_U = 700;
const PROFILE = [[105, 0], [125, 31.667], [145, 63.333], [165, 95]];

function rgbOf(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function css(c, alpha) {
  const r = Math.round(c[0]);
  const g = Math.round(c[1]);
  const b = Math.round(c[2]);
  return alpha === undefined || alpha >= 1 ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + alpha.toFixed(3) + ')';
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hash(a, b) {
  let x = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + 1274126177;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

const palettes = new Map();
function paletteFor(w) {
  let p = palettes.get(w.id);
  if (p) return p;
  p = { id: w.id };
  for (const key of ['skyTop', 'skyLow', 'haze', 'sea', 'seaDeep', 'shallow', 'litFace', 'shadeFace', 'plateau', 'pine', 'cloud', 'cloudBelly', 'sun']) p[key] = rgbOf(w[key]);
  p.ridge = w.ridge.map(rgbOf);
  palettes.set(w.id, p);
  return p;
}

function hazeAt(d) {
  return Math.pow(clamp01(d / VIEW), 1.1) * 0.88;
}

// ---- seeded scenery ---------------------------------------------------------------------------------

const sceneries = new Map();
function sceneryFor(C) {
  const key = C.seed + ':' + C.pick.route;
  let s = sceneries.get(key);
  if (s) return s;
  let state = (Math.imul(C.seed || 1, 2654435761) ^ Math.imul(C.pick.route + 7, 40503)) >>> 0 || 1;
  const rnd = () => {
    state ^= state << 13; state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
  s = { clouds: [], ridges: [], flakes: [], rain: [], boats: [], streaks: [], items: new Map() };
  for (let i = 0; i < 11; i++) {
    const low = i < 5;
    s.clouds.push({ x: rnd() * 1500, y: low ? 196 + rnd() * 44 : 40 + rnd() * 120, w: low ? 240 + rnd() * 160 : 110 + rnd() * 130, h: low ? 34 + rnd() * 16 : 26 + rnd() * 20, speed: low ? 0.05 : 0.11 + rnd() * 0.06, layer: low ? 1 : 2, seed: Math.floor(rnd() * 1000) });
  }
  for (let layer = 0; layer < 3; layer++) {
    const pts = [];
    const amp = [34, 52, 74][layer];
    let phase = rnd() * 6;
    for (let x = -60; x <= 1400; x += 16) {
      phase += 0.16 + rnd() * 0.12;
      const lump = Math.sin(phase * (1.2 + layer * 0.3)) * 0.5 + 0.5;
      const saw = (Math.round(x / 16) % 2 === 0 ? 1 : 0.62) * (0.55 + rnd() * 0.45);
      pts.push([x, 8 + amp * (0.25 + lump * 0.5 + saw * 0.35)]);
    }
    s.ridges.push(pts);
  }
  for (let i = 0; i < 110; i++) s.flakes.push({ x: rnd() * 1280, y: rnd() * 800, fall: 0.8 + rnd() * 1.6, sway: rnd() * 6.28, r: 1.6 + rnd() * 2.4 });
  for (let i = 0; i < 40; i++) s.rain.push({ x: rnd() * 1500, y: rnd() * 800, len: 24 + rnd() * 30, speed: 14 + rnd() * 8 });
  for (let i = 0; i < 6; i++) s.boats.push({ z: 450 + i * 520 + rnd() * 160, u: (rnd() - 0.5) * 120, dir: rnd() < 0.5 ? -1 : 1 });
  for (let i = 0; i < 26; i++) s.streaks.push({ a: rnd() * 6.2832, r: 0.36 + rnd() * 0.64, phase: rnd() });
  indexItems(s, C);
  sceneries.set(key, s);
  return s;
}

function addItem(s, z, item) {
  const m = Math.floor(z / STEP);
  if (!s.items.has(m)) s.items.set(m, []);
  s.items.get(m).push(item);
}

function indexItems(s, C) {
  C.gates.forEach((g, i) => addItem(s, g.z, { kind: 'ring', z: g.z, gate: g, index: i }));
  C.sites.forEach((site) => addItem(s, site.z, { kind: 'site', z: site.z, site }));
  C.marks.forEach((m) => addItem(s, m.z, { kind: 'mark', z: m.z, mark: m }));
  s.boats.forEach((b) => addItem(s, b.z, { kind: 'boat', z: b.z, boat: b }));
  const st = C.strip;
  for (let z = st.start + 60; z < st.end - 30; z += 60) addItem(s, z, { kind: 'dash', z });
  addItem(s, st.start + 8, { kind: 'keys', z: st.start + 8 });
  for (const [dz, len] of [[0, 34], [150, 20], [300, 20]]) addItem(s, st.aim + dz, { kind: 'aim', z: st.aim + dz, len });
  addItem(s, st.start + 80, { kind: 'sock', z: st.start + 80 });
  addItem(s, st.start + 150, { kind: 'shed', z: st.start + 150, side: 1 });
  addItem(s, st.end - 140, { kind: 'shed', z: st.end - 140, side: -1 });
}

// ---- sky --------------------------------------------------------------------------------------------

function paintSky(ctx, S, C, pal, art) {
  const g = ctx.createLinearGradient(0, 0, 0, HORIZON);
  g.addColorStop(0, css(pal.skyTop));
  g.addColorStop(0.62, css(mix(pal.skyTop, pal.skyLow, 0.62)));
  g.addColorStop(1, css(pal.skyLow));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SCREEN_W, HORIZON + 2);
  const shift = -(S.x * 0.05 + S.yaw * 9);
  paintSun(ctx, S, C, pal, shift);
  if (pal.id === 'trade') paintStreamers(ctx, S, shift);
  for (const c of art.clouds) if (c.layer === 2) paintCloud(ctx, S, c, pal, shift);
  for (let layer = 0; layer < 3; layer++) paintRidge(ctx, art.ridges[layer], layer, pal, shift);
  for (const c of art.clouds) if (c.layer === 1) paintCloud(ctx, S, c, pal, shift);
}

function paintSun(ctx, S, C, pal, shift) {
  const dusk = pal.id === 'dusk';
  const x = (dusk ? 410 : 960) + shift * 0.4;
  const y = dusk ? 232 : 126;
  const r = dusk ? 54 : 34;
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 4);
  glow.addColorStop(0, css(pal.sun, dusk ? 0.55 : 0.4));
  glow.addColorStop(1, css(pal.sun, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
  ctx.fillStyle = css(pal.sun);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  if (dusk) {
    ctx.fillStyle = css(mix(pal.sun, pal.skyLow, 0.5), 0.7);
    for (let i = 0; i < 4; i++) ctx.fillRect(x - r, y + 6 + i * 11, r * 2, 3 + i);
  }
}

function paintStreamers(ctx, S, shift) {
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const y = 60 + i * 24 + hash(i, 3) * 14;
    const x = ((hash(i, 9) * 1700 + S.tick * (0.5 + i * 0.07) + shift) % 1500) - 150;
    ctx.lineWidth = 3 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 90, y - 10, x + 220 + hash(i, 4) * 80, y + 2);
    ctx.stroke();
  }
}

function paintCloud(ctx, S, c, pal, shift) {
  const travel = view.reduced ? 0 : S.tick * c.speed;
  const x = (((c.x + travel + shift * c.layer) % 1700) + 1700) % 1700 - 210;
  const top = c.y - c.h;
  const g = ctx.createLinearGradient(0, top, 0, c.y + c.h * 0.25);
  g.addColorStop(0, css(pal.cloud));
  g.addColorStop(0.55, css(mix(pal.cloud, pal.cloudBelly, 0.18)));
  g.addColorStop(1, css(pal.cloudBelly));
  ctx.fillStyle = g;
  ctx.beginPath();
  const puffs = 6;
  for (let i = 0; i < puffs; i++) {
    const t = i / (puffs - 1);
    const r = c.h * (0.5 + hash(c.seed, i) * 0.4) * (1 - Math.abs(t - 0.5) * 0.7);
    const px = x + (t - 0.5) * c.w * 0.92;
    ctx.moveTo(px + r, c.y - r * 0.55);
    ctx.arc(px, c.y - r * 0.55, r, 0, Math.PI * 2);
  }
  ctx.moveTo(x + c.w * 0.5, c.y);
  ctx.ellipse(x, c.y - 2, c.w * 0.5, c.h * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = css(pal.cloudBelly, 0.5);
  ctx.beginPath();
  ctx.ellipse(x, c.y + 3, c.w * 0.44, c.h * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
}

function paintRidge(ctx, pts, layer, pal, shift) {
  const dx = shift * (0.35 + layer * 0.3);
  const base = HORIZON + 4;
  const top = ctx.createLinearGradient(0, base - [34, 52, 74][layer] - 20, 0, base);
  const color = pal.ridge[layer];
  top.addColorStop(0, css(mix(color, pal.skyLow, 0.1)));
  top.addColorStop(1, css(mix(color, pal.haze, 0.55)));
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.moveTo(pts[0][0] + dx, base);
  for (const p of pts) ctx.lineTo(p[0] + dx, base - p[1]);
  ctx.lineTo(pts[pts.length - 1][0] + dx, base);
  ctx.closePath();
  ctx.fill();
  if (pal.id === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    for (let i = 1; i < pts.length - 1; i++) {
      if (pts[i][1] > pts[i - 1][1] && pts[i][1] > pts[i + 1][1] && pts[i][1] > 30 + layer * 6) {
        const px = pts[i][0] + dx;
        const py = base - pts[i][1];
        ctx.moveTo(px, py);
        ctx.lineTo(px - 8, py + 11);
        ctx.lineTo(px + 8, py + 11);
      }
    }
    ctx.fill();
  }
}

function paintSea(ctx, pal) {
  const g = ctx.createLinearGradient(0, HORIZON, 0, SCREEN_H);
  g.addColorStop(0, css(mix(pal.haze, pal.sea, 0.4)));
  g.addColorStop(0.12, css(pal.sea));
  g.addColorStop(1, css(pal.seaDeep));
  ctx.fillStyle = g;
  ctx.fillRect(0, HORIZON, SCREEN_W, SCREEN_H - HORIZON);
}

// ---- terrain strips, far to near ----------------------------------------------------------------------

function paintWorld(ctx, S, C, pal, art) {
  const first = Math.floor((S.z + VIEW - 32) / STEP);
  const last = Math.floor((S.z - 26) / STEP);
  for (let m = first; m >= last; m--) {
    const z0 = Math.max(m * STEP, S.z - 26);
    const z1 = m * STEP + STEP;
    paintStrip(ctx, S, C, pal, m, z0, z1);
    paintIsland(ctx, S, C, pal, z0, z1);
    const items = art.items.get(m);
    if (items) for (const it of items) paintItem(ctx, S, C, pal, art, it);
    paintScatter(ctx, S, C, pal, m, z0, z1);
  }
}

// one quad between two lateral offsets across the strip, projected near and far edge
function band(ctx, S, C, side, ua, ha, ub, hb, z0, z1, fill, f0, f1) {
  // nothing behind the camera: clamp to the nearest drawable depth (d = 6 m)
  z0 = Math.max(z0, S.z - 26);
  if (z1 <= z0 + 0.01) return;
  // overlap the far edge by 0.4 m so anti-aliasing never leaves a hairline between neighbouring strips
  z1 += 0.4;
  const c0 = channelX(C, z0);
  const c1 = channelX(C, z1);
  const d0 = z0 - S.z + 32;
  const d1 = z1 - S.z + 32;
  const k0 = FOCAL / d0;
  const k1 = FOCAL / d1;
  const camH = S.h + 12;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(640 + (c0 + side * ua - S.x) * k0, HORIZON + (camH - ha * f0) * k0);
  ctx.lineTo(640 + (c0 + side * ub - S.x) * k0, HORIZON + (camH - hb * f0) * k0);
  ctx.lineTo(640 + (c1 + side * ub - S.x) * k1, HORIZON + (camH - hb * f1) * k1);
  ctx.lineTo(640 + (c1 + side * ua - S.x) * k1, HORIZON + (camH - ha * f1) * k1);
  ctx.closePath();
  ctx.fill();
}

function rimLine(ctx, S, C, side, u, h, z0, z1, f0, f1, color, width) {
  const camH = S.h + 12;
  const k0 = FOCAL / (z0 - S.z + 32);
  const k1 = FOCAL / (z1 - S.z + 32);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(640 + (channelX(C, z0) + side * u - S.x) * k0, HORIZON + (camH - h * f0) * k0);
  ctx.lineTo(640 + (channelX(C, z1) + side * u - S.x) * k1, HORIZON + (camH - h * f1) * k1);
  ctx.stroke();
}

function tint(c, j) {
  return j >= 0 ? mix(c, CHALK, j) : mix(c, INK, -j);
}

function paintStrip(ctx, S, C, pal, m, z0, z1) {
  const f0 = cliffScale(z0);
  const f1 = cliffScale(z1);
  const d = (z0 + z1) / 2 - S.z + 32;
  const th = hazeAt(d);
  const near = 1 - th;
  const group = Math.floor(m / 3);
  // jade channel: shallows and shimmering streaks
  for (const side of [-1, 1]) {
    band(ctx, S, C, side, 70, 0, 105, 0, z0, z1, css(mix(mix(pal.sea, pal.shallow, 0.78), pal.haze, th), 0.9), 1, 1);
    if (f0 + f1 > 0) {
      if (hash(m, 5 + side) < 0.9) band(ctx, S, C, side, 100, 0, 108, 0, z0, z1, css(mix(CHALK, pal.haze, th), 0.6), 1, 1);
      for (let b = 0; b < 3; b++) {
        const lit = side < 0;
        const base = lit ? [mix(pal.litFace, pal.shadeFace, 0.5), pal.litFace, mix(pal.litFace, pal.plateau, 0.4)] : [mix(pal.shadeFace, INK, 0.35), pal.shadeFace, mix(pal.shadeFace, pal.plateau, 0.3)];
        const j = (hash(group * 7 + b, side + 3) - 0.5) * 0.3;
        const col = mix(tint(base[b], j), pal.haze, th);
        band(ctx, S, C, side, PROFILE[b][0], PROFILE[b][1], PROFILE[b + 1][0], PROFILE[b + 1][1], z0, z1, css(col), f0, f1);
      }
      const jp = (hash(group, 41 + side) - 0.5) * 0.18;
      band(ctx, S, C, side, 165, 95, PLATEAU_U, 95, z0, z1, css(mix(tint(pal.plateau, jp), pal.haze, th)), f0, f1);
      if (near > 0.2) {
        rimLine(ctx, S, C, side, 165, 95, z0, z1, f0, f1, css(INK, 0.55 * near), 1.6);
        rimLine(ctx, S, C, side, 105, 0, z0, z1, f0, f1, css(INK, 0.3 * near), 1.2);
      }
    }
  }
  const streak = hash(m, 77);
  if (streak < 0.5) {
    const u = (hash(m, 78) - 0.5) * 120;
    const len = 8 + hash(m, 79) * 16;
    const alpha = (0.2 + 0.18 * Math.sin(S.tick * 0.05 + m)) * (1 - th);
    const c0 = channelX(C, z0);
    const k0 = FOCAL / (z0 - S.z + 32);
    const y = HORIZON + (S.h + 12) * k0;
    ctx.fillStyle = css(CHALK, Math.max(0.05, alpha));
    ctx.fillRect(640 + (c0 + u - S.x) * k0, y, len * k0, Math.max(1.2, 0.5 * k0));
  }
}

// island, apron, runway body at the end of the channel
function paintIsland(ctx, S, C, pal, z0, z1) {
  const st = C.strip;
  const a0 = Math.max(z0, st.start - 130);
  const a1 = Math.min(z1, st.end + 110);
  if (a1 <= a0) return;
  const th = hazeAt((a0 + a1) / 2 - S.z + 32);
  const sand = mix([226, 208, 160], pal.haze, th);
  const lagoon = mix(pal.shallow, pal.haze, th);
  const apron = mix([48, 82, 84], pal.haze, th * 0.8);
  band(ctx, S, C, 1, -150, 0, 150, 0, a0, a1, css(lagoon, 0.9), 1, 1);
  band(ctx, S, C, 1, -118, 0, 118, 0, a0, a1, css(sand), 1, 1);
  band(ctx, S, C, 1, -98, 0, 98, 0, a0, a1, css(apron), 1, 1);
  const r0 = Math.max(z0, st.start);
  const r1 = Math.min(z1, st.end);
  if (r1 <= r0) return;
  const asphalt = mix([30, 52, 70], pal.haze, th * 0.8);
  band(ctx, S, C, 1, -st.halfWidth, 0, st.halfWidth, 0, r0, r1, css(asphalt), 1, 1);
  // edge lines fade out under the nose: a 2.5 m line 6 m from the lens would sweep the corners white
  const e0 = Math.max(r0, S.z + 14);
  const edge = css(mix(CHALK, pal.haze, th));
  band(ctx, S, C, 1, -38, 0, -35.5, 0, e0, r1, edge, 1, 1);
  band(ctx, S, C, 1, 35.5, 0, 38, 0, e0, r1, edge, 1, 1);
}

function paintScatter(ctx, S, C, pal, m, z0, z1) {
  const f = cliffScale(z0);
  if (f <= 0) return;
  const d = z0 - S.z + 32;
  if (d < 30) return;
  const th = hazeAt(d);
  const k = FOCAL / d;
  const camH = S.h + 12;
  if (hash(m, 11) > 0.42) {
    const side = hash(m, 12) < 0.5 ? -1 : 1;
    const u = 172 + hash(m, 13) * 70;
    const n = 3 + Math.floor(hash(m, 14) * 3);
    for (let i = 0; i < n; i++) {
      const wz = z0 + hash(m, 20 + i) * STEP;
      const ww = u + hash(m, 30 + i) * 22;
      const kk = FOCAL / (wz - S.z + 32);
      const px = 640 + (channelX(C, wz) + side * ww - S.x) * kk;
      const py = HORIZON + (camH - 95 * f) * kk;
      paintPine(ctx, px, py, kk * (10 + hash(m, 40 + i) * 8), pal, th, side < 0);
    }
  }
  if (hash(m, 23) > 0.9) {
    const side = hash(m, 24) < 0.5 ? -1 : 1;
    const px = 640 + (channelX(C, z0) + side * 185 - S.x) * k;
    const py = HORIZON + (camH - 95 * f) * k;
    paintRoof(ctx, px, py, k * 7, pal, th);
  }
}

function paintPine(ctx, x, y, h, pal, th, lit) {
  if (h < 2) return;
  const body = mix(lit ? mix(pal.pine, pal.plateau, 0.25) : pal.pine, pal.haze, th);
  const dark = mix(body, INK, 0.3);
  ctx.fillStyle = css(dark);
  ctx.fillRect(x - h * 0.04, y - h * 0.18, h * 0.08, h * 0.18);
  for (let i = 0; i < 3; i++) {
    const w = h * (0.34 - i * 0.07);
    const top = y - h * (0.35 + i * 0.28);
    ctx.fillStyle = css(i === 0 ? dark : body);
    ctx.beginPath();
    ctx.moveTo(x, top - h * 0.34);
    ctx.lineTo(x + w, top + h * 0.12);
    ctx.lineTo(x - w, top + h * 0.12);
    ctx.closePath();
    ctx.fill();
  }
}

function paintRoof(ctx, x, y, s, pal, th) {
  if (s < 2) return;
  ctx.fillStyle = css(mix(CHALK, pal.haze, th));
  ctx.fillRect(x - s, y - s * 0.8, s * 2, s * 0.8);
  ctx.fillStyle = css(mix([232, 96, 74], pal.haze, th));
  ctx.beginPath();
  ctx.moveTo(x - s * 1.2, y - s * 0.8);
  ctx.lineTo(x, y - s * 1.6);
  ctx.lineTo(x + s * 1.2, y - s * 0.8);
  ctx.closePath();
  ctx.fill();
}

// ---- items placed at a z: rings, depots, landmarks, boats, runway paint --------------------------------

function paintItem(ctx, S, C, pal, art, it) {
  const d = it.z - S.z + 32;
  if (d <= 4) return;
  const th = hazeAt(d);
  switch (it.kind) {
    case 'ring': paintRing(ctx, S, C, pal, it, th); break;
    case 'site': paintSite(ctx, S, C, pal, it.site, th); break;
    case 'mark': paintMark(ctx, S, C, pal, it.mark, th); break;
    case 'boat': paintBoat(ctx, S, C, pal, it.boat, it.z, th); break;
    case 'dash': paintRunwayBar(ctx, S, C, it.z, 14, 1, 1.6, th, pal); break;
    case 'keys': paintKeys(ctx, S, C, it.z, th, pal); break;
    case 'aim': paintAim(ctx, S, C, it, th, pal); break;
    case 'sock': paintSock(ctx, S, C, it.z, th, pal); break;
    case 'shed': paintShed(ctx, S, C, it, th, pal); break;
    default: break;
  }
}

// runway paint starts 8 m in front of the lens: closer than that it would sweep the corners white
const NEAR_CLIP = 8;

function paintRunwayBar(ctx, S, C, z, len, side, halfWidth, th, pal) {
  band(ctx, S, C, 1, -halfWidth, 0, halfWidth, 0, Math.max(z, S.z + NEAR_CLIP), z + len, css(mix(CHALK, pal.haze, th)), 1, 1);
}

function paintKeys(ctx, S, C, z, th, pal) {
  for (let i = 0; i < 8; i++) {
    const u = -33 + i * 8.6;
    band(ctx, S, C, 1, u, 0, u + 4.4, 0, Math.max(z, S.z + NEAR_CLIP), z + 24, css(mix(CHALK, pal.haze, th)), 1, 1);
  }
}

function paintAim(ctx, S, C, it, th, pal) {
  const col = css(mix(CHALK, pal.haze, th));
  const from = Math.max(it.z - it.len / 2, S.z + NEAR_CLIP);
  for (const side of [-1, 1]) band(ctx, S, C, side, 12, 0, 24, 0, from, it.z + it.len / 2, col, 1, 1);
}

function paintShed(ctx, S, C, it, th, pal) {
  const p = project(S, it.side * 74, 0, it.z);
  const s = p.k;
  const w = 24 * s;
  ctx.fillStyle = css(mix([236, 238, 230], pal.haze, th));
  ctx.fillRect(p.x - w, p.y - 9 * s, w * 2, 9 * s);
  ctx.fillStyle = css(mix([31, 85, 174], pal.haze, th));
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 9 * s, w, 8 * s, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = css(mix(INK, pal.haze, th), 0.8);
  ctx.fillRect(p.x - w * 0.4, p.y - 6 * s, w * 0.8, 6 * s);
}

function paintSock(ctx, S, C, z, th, pal) {
  const p = project(S, 58, 0, z);
  const s = p.k;
  if (s < 0.2) return;
  const lean = Math.max(-1, Math.min(1, C.wind / 6));
  const flutter = view.reduced ? 0 : Math.sin(S.tick * 0.2) * 0.06;
  ctx.strokeStyle = css(mix(INK, pal.haze, th));
  ctx.lineWidth = Math.max(1.5, s * 0.7);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x, p.y - 11 * s);
  ctx.stroke();
  const tipX = p.x + 11 * s * (0.2 + Math.abs(lean) * 0.8) * Math.sign(lean || 1);
  const tipY = p.y - 11 * s + (1 - Math.abs(lean)) * 7 * s + flutter * 10 * s;
  const stripes = ['#F5FBF3', '#1F55AE', '#F5FBF3', '#1F55AE'];
  for (let i = 0; i < 4; i++) {
    const t0 = i / 4;
    const t1 = (i + 1) / 4;
    const x0 = p.x + (tipX - p.x) * t0;
    const x1 = p.x + (tipX - p.x) * t1;
    const y0 = p.y - 11 * s + (tipY - (p.y - 11 * s)) * t0;
    const y1 = p.y - 11 * s + (tipY - (p.y - 11 * s)) * t1;
    ctx.fillStyle = css(mix(rgbOf(stripes[i]), pal.haze, th));
    ctx.beginPath();
    ctx.moveTo(x0, y0 - 1.8 * s * (1 - t0 * 0.5));
    ctx.lineTo(x1, y1 - 1.8 * s * (1 - t1 * 0.5));
    ctx.lineTo(x1, y1 + 1.8 * s * (1 - t1 * 0.5));
    ctx.lineTo(x0, y0 + 1.8 * s * (1 - t0 * 0.5));
    ctx.closePath();
    ctx.fill();
  }
}

function paintBoat(ctx, S, C, pal, boat, z, th) {
  const wx = channelX(C, z) + boat.u;
  const p = project(S, wx, 0, z);
  const s = p.k;
  if (s < 0.25) return;
  ctx.strokeStyle = css(CHALK, 0.7 * (1 - th));
  ctx.lineWidth = Math.max(1, s * 0.8);
  ctx.beginPath();
  ctx.moveTo(p.x - 18 * s, p.y + 5 * s);
  ctx.lineTo(p.x, p.y + 0.5 * s);
  ctx.lineTo(p.x + 18 * s, p.y + 5 * s);
  ctx.stroke();
  ctx.fillStyle = css(mix([31, 85, 174], pal.haze, th));
  ctx.beginPath();
  ctx.moveTo(p.x - 7 * s, p.y - 3 * s);
  ctx.lineTo(p.x + 7 * s, p.y - 3 * s);
  ctx.lineTo(p.x + 5 * s, p.y + 1 * s);
  ctx.lineTo(p.x - 5 * s, p.y + 1 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = css(mix(CHALK, pal.haze, th));
  ctx.fillRect(p.x - 3 * s, p.y - 7 * s, 6 * s, 4 * s);
}

// ---- landmarks --------------------------------------------------------------------------------------

function markGround(C, mark) {
  const u = 172 * Math.sign(mark.x);
  const wx = channelX(C, mark.z) + u;
  return { wx, wh: 95 * cliffScale(mark.z), sea: mark.z > 3300 };
}

function shape(ctx, p, s, pts, fill, stroke) {
  ctx.beginPath();
  pts.forEach((q, i) => (i === 0 ? ctx.moveTo(p.x + q[0] * s, p.y - q[1] * s) : ctx.lineTo(p.x + q[0] * s, p.y - q[1] * s)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(1, s * 0.5);
    ctx.stroke();
  }
}

function paintMark(ctx, S, C, pal, mark, th) {
  const g = markGround(C, mark);
  const p = project(S, g.wx, g.wh, mark.z);
  const s = p.k;
  if (s < 0.12) return;
  const fade = (c) => css(mix(rgbOf(c), pal.haze, th));
  const ink = css(mix(INK, pal.haze, th));
  switch (mark.kind) {
    case 'L':
      shape(ctx, p, s, [[-7, 0], [7, 0], [4.5, 62], [-4.5, 62]], fade('#F5FBF3'), ink);
      for (const [a, b] of [[10, 22], [34, 46]]) shape(ctx, p, s, [[-6.3 + a * 0.03, a], [6.3 - a * 0.03, a], [5.5 - b * 0.03, b], [-5.5 + b * 0.03, b]], fade('#1F55AE'), null);
      shape(ctx, p, s, [[-7.5, 62], [7.5, 62], [7.5, 65], [-7.5, 65]], fade('#102C42'), null);
      shape(ctx, p, s, [[-4.5, 65], [4.5, 65], [4.5, 73], [-4.5, 73]], fade('#FFF1B8'), ink);
      shape(ctx, p, s, [[-6, 73], [0, 80], [6, 73]], fade('#E8604A'), ink);
      break;
    case 'B':
      shape(ctx, p, s, [[-48, 0], [-40, 0], [-40, 32], [40, 32], [40, 0], [48, 0], [48, 40], [-48, 40]], fade('#CDBA94'), ink);
      shape(ctx, p, s, [[-30, 0], [30, 0], [30, 32], [-30, 32]], fade('#CDBA94'), null);
      ctx.fillStyle = css(mix(pal.sea, pal.haze, th));
      ctx.beginPath();
      ctx.moveTo(p.x - 24 * s, p.y);
      ctx.ellipse(p.x, p.y, 24 * s, 28 * s, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1, s * 0.5);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 24 * s, 28 * s, 0, Math.PI, 0);
      ctx.stroke();
      shape(ctx, p, s, [[-48, 40], [48, 40], [48, 44], [-48, 44]], fade('#1F55AE'), ink);
      break;
    case 'W':
      for (const dx of [-36, 0, 36]) {
        const q = { x: p.x + dx * s, y: p.y };
        shape(ctx, q, s, [[-2, 0], [2, 0], [1, 50], [-1, 50]], fade('#F5FBF3'), ink);
        const a = view.reduced ? 0.4 : S.tick * 0.03 + dx;
        for (let i = 0; i < 3; i++) {
          const ang = a + (i * Math.PI * 2) / 3;
          ctx.strokeStyle = fade('#F5FBF3');
          ctx.lineWidth = Math.max(1.2, s * 1.4);
          ctx.beginPath();
          ctx.moveTo(q.x, q.y - 50 * s);
          ctx.lineTo(q.x + Math.cos(ang) * 22 * s, q.y - 50 * s + Math.sin(ang) * 22 * s);
          ctx.stroke();
        }
      }
      break;
    case 'H':
      for (const [dx, w] of [[-44, 24], [0, 30], [48, 22]]) {
        shape(ctx, { x: p.x + dx * s, y: p.y }, s, [[-w, 0], [w, 0], [w, 14], [-w, 14]], fade('#F5FBF3'), ink);
        ctx.fillStyle = fade('#1F55AE');
        ctx.beginPath();
        ctx.ellipse(p.x + dx * s, p.y - 14 * s, w * s, 10 * s, 0, Math.PI, 0);
        ctx.fill();
        shape(ctx, { x: p.x + dx * s, y: p.y }, s, [[-w * 0.5, 0], [w * 0.5, 0], [w * 0.5, 9], [-w * 0.5, 9]], fade('#102C42'), null);
      }
      break;
    case 'D':
      for (const dx of [-30, 26]) {
        const q = { x: p.x + dx * s, y: p.y };
        shape(ctx, q, s, [[-12, 0], [-9, 0], [-4, 48], [-7, 48]], fade('#1F55AE'), ink);
        shape(ctx, q, s, [[9, 0], [12, 0], [7, 48], [4, 48]], fade('#1F55AE'), ink);
        shape(ctx, q, s, [[-12, 48], [36, 52], [36, 55], [-12, 52]], fade('#64FFDC'), ink);
        ctx.strokeStyle = ink;
        ctx.lineWidth = Math.max(1, s * 0.5);
        ctx.beginPath();
        ctx.moveTo(q.x + 32 * s, q.y - 52 * s);
        ctx.lineTo(q.x + 32 * s, q.y - 26 * s);
        ctx.stroke();
        shape(ctx, { x: q.x + 32 * s, y: q.y }, s, [[-5, 22], [5, 22], [5, 26], [-5, 26]], fade('#E8604A'), ink);
      }
      break;
    case 'F':
      for (const [dx, h, w] of [[-26, 54, 14], [6, 76, 18], [34, 40, 12]]) {
        shape(ctx, { x: p.x + dx * s, y: p.y }, s, [[-w, 0], [-w * 0.7, h * 0.7], [-w * 0.2, h], [w * 0.5, h * 0.8], [w, 0]], fade('#8B5B4A'), ink);
        shape(ctx, { x: p.x + dx * s, y: p.y }, s, [[-w * 0.2, h], [w * 0.5, h * 0.8], [w, 0], [0, 0]], fade('#D9A15B'), null);
      }
      break;
    default: break;
  }
}

// ---- delivery sites ---------------------------------------------------------------------------------

function paintSite(ctx, S, C, pal, site, th) {
  const p = project(S, site.x, 0, site.z);
  const s = p.k;
  if (s < 0.15) return;
  const served = S.served.includes(site.id);
  const missed = S.missed.includes(site.id);
  if (C.contract.kind === 'cargo') {
    const w = 22 * s;
    const h = 7 * s;
    ctx.fillStyle = css(mix(INK, pal.haze, th));
    ctx.fillRect(p.x - w - 2, p.y - h * 0.4 - 2, w * 2 + 4, h + 4);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? css(mix(CHALK, pal.haze, th)) : css(mix([31, 85, 174], pal.haze, th));
      ctx.fillRect(p.x - w + (i * w * 2) / 8, p.y - h * 0.4, (w * 2) / 8, h);
    }
    ctx.fillStyle = css(mix(INK, pal.haze, th));
    ctx.fillRect(p.x + w * 0.7, p.y - 22 * s, Math.max(1.5, s * 0.8), 22 * s);
    ctx.fillStyle = css(served ? [100, 255, 220] : missed ? [232, 96, 74] : [245, 251, 243]);
    ctx.fillRect(p.x + w * 0.7, p.y - 22 * s, 11 * s, 6 * s);
    if (served) {
      ctx.fillStyle = '#C98B45';
      ctx.fillRect(p.x - 3 * s, p.y - 6 * s, 6 * s, 5 * s);
    }
    label(ctx, p.x, p.y - 28 * s, 'D' + site.id, s, th);
  } else {
    const w = 16 * s;
    ctx.fillStyle = css(mix([255, 122, 89], pal.haze, th));
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, w, w * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = css(mix(pal.sea, pal.haze, th));
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, w * 0.62, w * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = css(mix([245, 251, 243], pal.haze, th));
    const wave = view.reduced ? 0 : Math.sin(S.tick * 0.2 + site.id) * 3 * s;
    for (const dx of [-5, 4]) {
      ctx.fillRect(p.x + dx * s - s, p.y - 8 * s, 2 * s, 7 * s);
      ctx.beginPath();
      ctx.arc(p.x + dx * s, p.y - 10 * s, 1.8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(p.x + dx * s + wave * 0.5, p.y - 8.5 * s, 4 * s, s);
    }
    // flare smoke: a short coral column that thins as it rises, so it never fills the opening
    for (let i = 0; i < 5; i++) {
      const rise = view.reduced ? i * 3 : (S.tick * 0.22 + i * 3.2) % 16;
      ctx.fillStyle = css(mix([255, 122, 89], pal.haze, th), 0.85 * (1 - rise / 20));
      ctx.beginPath();
      ctx.arc(p.x + 5 * s + Math.sin(rise * 0.5) * 1.6 * s, p.y - (12 + rise * 1.4) * s, (1.4 + rise * 0.16) * s, 0, Math.PI * 2);
      ctx.fill();
    }
    label(ctx, p.x, p.y - 58 * s, 'R' + site.id, s, th);
  }
}

function label(ctx, x, y, text, s, th) {
  if (s < 0.7) return;
  const size = Math.max(14, Math.min(34, 13 * s));
  ctx.font = '700 ' + size + 'px "DejaVu Sans", Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 14;
  ctx.fillStyle = css(INK, 0.9 * (1 - th));
  ctx.fillRect(x - w / 2, y - size * 0.7, w, size * 1.4);
  ctx.fillStyle = css(CHALK, 1 - th);
  ctx.fillText(text, x, y + 1);
}

// ---- rings ------------------------------------------------------------------------------------------

function paintRing(ctx, S, C, pal, it, th) {
  const gate = it.gate;
  if (it.index < S.next) return;
  const p = project(S, gate.x, gate.h, gate.z);
  const R = p.k * gate.r;
  if (R < 1.2) return;
  const ahead = it.index - S.next;
  const active = ahead === 0;
  const alpha = active ? 1 : Math.max(0.22, 0.62 - ahead * 0.1) * (1 - th * 0.5);
  ctx.save();
  ctx.globalAlpha = alpha;
  const outline = Math.max(2, R * 0.1);
  const rim = Math.max(1.5, R * 0.065);
  ctx.strokeStyle = css(INK);
  ctx.lineWidth = outline + rim;
  ctx.beginPath();
  ctx.arc(p.x, p.y, R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = MINT;
  ctx.lineWidth = rim * (active ? 1.5 : 1.1);
  ctx.lineCap = 'butt';
  const spin = view.reduced || !active ? 0 : S.tick * 0.012;
  for (let i = 0; i < 12; i++) {
    const a = spin + (i * Math.PI * 2) / 12;
    ctx.beginPath();
    ctx.arc(p.x, p.y, R, a, a + 0.38);
    ctx.stroke();
  }
  ctx.strokeStyle = css(INK, 0.85);
  ctx.lineWidth = Math.max(1, R * 0.018);
  ctx.beginPath();
  ctx.arc(p.x, p.y, R - rim * 1.1 - outline * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  if (active) {
    ctx.fillStyle = MINT;
    ctx.strokeStyle = css(INK);
    ctx.lineWidth = Math.max(1, R * 0.015);
    const pulse = view.reduced ? 0 : Math.sin(S.tick * 0.12) * R * 0.025;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const r0 = R - outline * 0.9 - pulse;
      const r1 = R * 0.8 - pulse;
      const w = R * 0.07;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(p.x + ca * r0 - sa * w, p.y + sa * r0 + ca * w);
      ctx.lineTo(p.x + ca * r1, p.y + sa * r1);
      ctx.lineTo(p.x + ca * r0 + sa * w, p.y + sa * r0 - ca * w);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
  if (active && R > 14) {
    const size = Math.max(16, Math.min(30, R * 0.2));
    ctx.font = '800 ' + size + 'px "DejaVu Sans", Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = 'RING ' + gate.id;
    const w = ctx.measureText(text).width + 16;
    ctx.fillStyle = css(INK);
    ctx.fillRect(p.x - w / 2, p.y - R - outline - size * 1.55, w, size * 1.35);
    ctx.fillStyle = MINT;
    ctx.fillText(text, p.x, p.y - R - outline - size * 0.85);
  }
}

// ---- effects ----------------------------------------------------------------------------------------

function paintEffects(ctx, S, C, pal) {
  const e = S.effect;
  if (!e) return;
  const age = S.tick - e.tick;
  const site = C.sites.find((q) => q.id === e.site);
  if (e.kind === 'chute' && site && age >= 0 && age < 600) {
    const h = Math.max(0, 64 - age * 0.2);
    const p = project(S, site.x, h, site.z);
    if (p.d > 4) paintChute(ctx, p, h > 0.5);
  }
  if (e.kind === 'spark' && age >= 0 && age < 30) {
    const gate = C.gates[e.site - 1];
    const p = gate ? project(S, gate.x, gate.h, gate.z) : { x: PLANE_X, y: PLANE_Y - 120, k: 1, d: 0 };
    const ax = p.d > 4 ? p.x : PLANE_X;
    const ay = p.d > 4 ? p.y - p.k * gate.r : PLANE_Y - 70;
    for (let i = 0; i < 14; i++) {
      const a = hash(e.tick, i) * Math.PI * 2;
      const r = age * (2 + hash(e.tick, i + 40) * 3.4);
      ctx.strokeStyle = i % 2 ? '#FFF6C9' : '#FFC04C';
      ctx.globalAlpha = 1 - age / 30;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ax + Math.cos(a) * r, ay + Math.sin(a) * r + age * 0.4);
      ctx.lineTo(ax + Math.cos(a) * (r + 9), ay + Math.sin(a) * (r + 9) + age * 0.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function paintChute(ctx, p, flying) {
  const s = p.k;
  const r = 10 * s;
  const lift = flying ? 16 * s : 0;
  ctx.fillStyle = css(INK);
  ctx.beginPath();
  ctx.arc(p.x, p.y - lift - 1, r + 2.5, Math.PI, 0);
  ctx.fill();
  const panels = ['#F5FBF3', '#64FFDC', '#1F55AE', '#64FFDC', '#F5FBF3'];
  panels.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - lift);
    ctx.arc(p.x, p.y - lift, r, Math.PI + (i * Math.PI) / 5, Math.PI + ((i + 1) * Math.PI) / 5);
    ctx.closePath();
    ctx.fill();
  });
  ctx.strokeStyle = css(INK);
  ctx.lineWidth = Math.max(1, s * 0.35);
  ctx.beginPath();
  ctx.moveTo(p.x - r, p.y - lift);
  ctx.lineTo(p.x, p.y + 4 * s);
  ctx.moveTo(p.x + r, p.y - lift);
  ctx.lineTo(p.x, p.y + 4 * s);
  ctx.stroke();
  ctx.fillStyle = '#C98B45';
  ctx.fillRect(p.x - 2.5 * s, p.y + 3 * s, 5 * s, 4 * s);
}

// the lifeline leaves the plane, so it is painted after the aircraft and stays on top of it
function paintLifeline(ctx, S, C, e, age) {
  const site = C.sites.find((q) => q.id === e.site);
  if (!site || age < 0) return;
  const target = project(S, site.x, 4, site.z);
  const t = Math.min(1, age / 36);
  const fromX = PLANE_X - 6;
  const fromY = PLANE_Y + 48;
  const tx = target.d > 4 ? target.x : fromX;
  const ty = target.d > 4 ? target.y - 6 * target.k : fromY + 90;
  const ex = fromX + (tx - fromX) * t;
  const ey = fromY + (ty - fromY) * t;
  const sag = (fromY + ey) / 2 + 26 * t;
  ctx.lineCap = 'round';
  ctx.strokeStyle = css(INK);
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.quadraticCurveTo((fromX + ex) / 2, sag, ex, ey);
  ctx.stroke();
  ctx.strokeStyle = MINT;
  ctx.lineWidth = 5;
  ctx.setLineDash([16, 8]);
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.quadraticCurveTo((fromX + ex) / 2, sag, ex, ey);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = css(CHALK);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(ex, ey, 11 + (t >= 1 ? Math.sin(age * 0.2) * 3 : 0), 0, Math.PI * 2);
  ctx.stroke();
}

function paintPlaneEffects(ctx, S, C) {
  const e = S.effect;
  if (!e) return;
  const age = S.tick - e.tick;
  if (e.kind === 'line' && age < 300) paintLifeline(ctx, S, C, e, age);
  if (e.kind === 'puff' && age >= 0) {
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? 1 : -1;
      const t = Math.min(1, (age + i * 4) / 80);
      ctx.fillStyle = 'rgba(245,251,243,' + (0.55 * (1 - t)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(PLANE_X + side * (52 + i * 9 * t), PLANE_Y + 64 - t * 22 - (i % 3) * 5, 8 + t * 26, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (e.kind === 'splash') {
    const t = Math.min(1, age / 50 + 0.2);
    ctx.strokeStyle = 'rgba(245,251,243,0.85)';
    ctx.lineWidth = 5 * (1 - t) + 1;
    ctx.beginPath();
    ctx.ellipse(PLANE_X, PLANE_Y + 70, 60 + t * 180, 14 + t * 36, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function paintStreaks(ctx, S, art) {
  if (view.reduced || S.phase !== 'air') return;
  const speed = Math.min(1, S.v / 90);
  ctx.strokeStyle = 'rgba(245,251,243,0.28)';
  ctx.lineWidth = 2;
  for (const st of art.streaks) {
    const t = (st.phase + S.tick * 0.012 * (0.6 + speed)) % 1;
    const r0 = 330 + t * t * 700;
    const dx = Math.cos(st.a);
    const dy = Math.sin(st.a);
    const x0 = 640 + dx * r0 * (0.7 + st.r * 0.6);
    const y0 = 400 + dy * r0 * 0.55 * (0.7 + st.r * 0.6);
    const len = 14 + t * 60 * speed;
    if (Math.abs(x0 - 640) < 360) continue;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + dx * len, y0 + dy * len * 0.55);
    ctx.stroke();
  }
}

function paintWeatherFront(ctx, S, C, pal, art) {
  const id = pal.id;
  if (id === 'mist') {
    const g = ctx.createLinearGradient(0, 120, 0, 470);
    g.addColorStop(0, css(pal.haze, 0));
    g.addColorStop(0.5, css(pal.haze, 0.38));
    g.addColorStop(1, css(pal.haze, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 120, SCREEN_W, 350);
  } else if (id === 'rain') {
    ctx.fillStyle = 'rgba(70,92,110,0.22)';
    ctx.fillRect(0, 0, SCREEN_W, 300);
    ctx.strokeStyle = 'rgba(214,230,236,0.38)';
    ctx.lineWidth = 1.6;
    for (const r of art.rain) {
      const y = (r.y + S.tick * r.speed * (view.reduced ? 0 : 1)) % 860 - 30;
      const x = ((r.x - y * 0.18) % 1500 + 1500) % 1500 - 100;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - r.len * 0.18, y + r.len);
      ctx.stroke();
    }
  } else if (id === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    for (const f of art.flakes) {
      const t = view.reduced ? 0 : S.tick;
      const y = (f.y + t * f.fall) % 830 - 15;
      const x = f.x + Math.sin(t * 0.03 + f.sway) * 14;
      ctx.beginPath();
      ctx.arc(x, y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'dusk') {
    const g = ctx.createLinearGradient(0, 0, 0, SCREEN_H);
    g.addColorStop(0, 'rgba(255,170,110,0.0)');
    g.addColorStop(0.4, 'rgba(255,170,110,0.10)');
    g.addColorStop(1, 'rgba(90,60,110,0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  }
}

export function groundHeightAt(C, x, z) {
  return shoreHeight(C, x, z);
}
