// dispatch.js — every screen that is not the flight view: the dispatch board (a folded hydrographic chart
// plus flight manifest) and the pause, help and result overlays. Each draw call returns the hit
// rectangles [{x,y,w,h,action}] it painted, in logical 1280x800 pixels, so input and paint agree.

import { CONTRACTS, MARK_KINDS, MODES, PLANES, ROUTES, WEATHERS, landmarkCount, missionCount, missionKey, ringCount } from './missions.js';
import { MONO, PALETTE, SANS } from './instruments.js';
import { drawPlaneIcon } from './aircraft.js';
import { SPRINT_TICKS } from './missions.js';

export const BOARD_ROWS = ['route', 'contract', 'plane', 'mode', 'fly'];

export function drawBoard(ctx, ui, C, records) {
  const hits = [];
  drawPaper(ctx);
  drawHeader(ctx, ui, hits);
  drawChart(ctx, ui, C, hits);
  drawManifest(ctx, ui, C, records, hits);
  return hits;
}

export function drawOverlay(ctx, ui, S, C, records) {
  const hits = [];
  if (ui.layer === 'play') drawPlayTab(ctx, ui, hits);
  else if (ui.layer === 'pause') drawPause(ctx, ui, hits);
  else if (ui.layer === 'help') drawHelp(ctx, ui, hits);
  else if (ui.layer === 'result') drawResult(ctx, ui, S, C, records, hits);
  return hits;
}

export function hitAt(hits, x, y) {
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
  }
  return null;
}

// ---- shared pieces ------------------------------------------------------------------------------------

const NAVY = '#102C42';
const PAPER = '#EDF2E1';
const FOLD = 'rgba(16,44,66,0.14)';

function words(ctx, str, x, y, size, color, align, weight, mono) {
  ctx.font = (weight || '700') + ' ' + size + 'px ' + (mono ? MONO : SANS);
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, maxWidth) {
  const out = [];
  let line = '';
  for (const word of str.split(' ')) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      out.push(line);
      line = word;
    } else line = trial;
  }
  if (line) out.push(line);
  return out;
}

function over(ui, x, y, w, h) {
  const p = ui.hover;
  return !!p && p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
}

function button(ctx, ui, hits, x, y, w, h, label, action, opts) {
  const o = opts || {};
  const hot = over(ui, x, y, w, h);
  ctx.fillStyle = o.fill || (hot ? '#FFFFFF' : '#F9FCF4');
  if (o.primary) ctx.fillStyle = hot ? '#8CFFE6' : PALETTE.mint;
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = o.primary ? 4 : 3;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  words(ctx, label, x + w / 2, y + h / 2 + (o.size || 24) * 0.35, o.size || 24, NAVY, 'center');
  if (o.focus) brackets(ctx, x - 6, y - 6, w + 12, h + 12);
  hits.push({ x, y, w, h, action });
}

function brackets(ctx, x, y, w, h) {
  const n = 16;
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 5;
  ctx.lineCap = 'square';
  ctx.beginPath();
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    ctx.moveTo(cx + sx * n, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * n);
  }
  ctx.stroke();
}

function drawPaper(ctx) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, 1280, 800);
  const g = ctx.createLinearGradient(0, 0, 1280, 800);
  g.addColorStop(0, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(160,190,170,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 800);
  ctx.strokeStyle = FOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(640, 0);
  ctx.lineTo(640, 800);
  ctx.moveTo(0, 204);
  ctx.lineTo(1280, 204);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(643, 0);
  ctx.lineTo(643, 800);
  ctx.moveTo(0, 207);
  ctx.lineTo(1280, 207);
  ctx.stroke();
}

function drawHeader(ctx, ui, hits) {
  words(ctx, 'TIDEWING EXPRESS', 40, 58, 46, NAVY, 'left');
  words(ctx, 'Coastal mail dispatch · pick a route, a plane and a contract', 42, 88, 22, 'rgba(16,44,66,0.8)', 'left', '600');
  const counts = [ROUTES.length + ' routes   ' + missionCount() + ' missions   ' + PLANES.length + ' planes', ringCount() + ' rings   ' + ROUTES.length + ' runways'];
  words(ctx, counts[0], 40, 142, 44, NAVY, 'left', '800', true);
  words(ctx, counts[1], 40, 190, 44, NAVY, 'left', '800', true);
  button(ctx, ui, hits, 1000, 22, 120, 48, 'Help · H', 'help', { size: 20 });
  button(ctx, ui, hits, 1132, 22, 124, 48, ui.muted ? 'Sound off' : 'Sound on', 'mute', { size: 20 });
  // icon raised so the tail clears the caption; both centred at 1100 so the longest caption stays inside the 1256 margin
  drawPlaneIcon(ctx, PLANES[ui.pick.plane].shape, 1100, 126, 0.46);
  words(ctx, PLANES[ui.pick.plane].name + ' · ' + PLANES[ui.pick.plane].silhouette, 1100, 194, 17, NAVY, 'center', '700');
}

// ---- the chart ----------------------------------------------------------------------------------------

const CHART = { x: 40, y: 222, w: 580, h: 340 };

function drawChart(ctx, ui, C, hits) {
  ctx.fillStyle = '#CFE7E2';
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(CHART.x, CHART.y, CHART.w, CHART.h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(CHART.x, CHART.y, CHART.w, CHART.h);
  ctx.clip();
  ctx.strokeStyle = 'rgba(16,44,66,0.12)';
  ctx.lineWidth = 1;
  for (let x = CHART.x + 58; x < CHART.x + CHART.w; x += 58) line(ctx, x, CHART.y, x, CHART.y + CHART.h);
  for (let y = CHART.y + 58; y < CHART.y + CHART.h; y += 58) line(ctx, CHART.x, y, CHART.x + CHART.w, y);
  ROUTES.forEach((r, i) => paintIsland(ctx, r, i, i === ui.pick.route));
  ROUTES.forEach((r, i) => {
    const [px, py] = chartPoint(r);
    const sel = i === ui.pick.route;
    const rad = sel ? 30 : 22;
    const wx = WEATHERS[r.weather];
    if (sel) {
      ctx.strokeStyle = PALETTE.mint;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(px, py, rad + 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = sel ? NAVY : over(ui, px - 24, py - 24, 48, 48) ? '#2A5A7A' : '#1D4766';
    ctx.strokeStyle = '#F5FBF3';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    words(ctx, String(i + 1), px, py + (sel ? 9 : 7), sel ? 26 : 20, '#F5FBF3', 'center', '800', true);
    words(ctx, r.name, px, py + rad + 20, sel ? 20 : 17, NAVY, 'center', sel ? '800' : '600');
    ctx.fillStyle = wx.sea;
    ctx.fillRect(px + rad - 6, py - rad, 10, 10);
  });
  ctx.restore();
  ROUTES.forEach((r, i) => {
    const [px, py] = chartPoint(r);
    hits.push({ x: px - 28, y: py - 28, w: 56, h: 56, action: 'route:' + i });
  });
  words(ctx, 'N', CHART.x + 24, CHART.y + 34, 22, NAVY, 'center', '800');
  line(ctx, CHART.x + 24, CHART.y + 44, CHART.x + 24, CHART.y + 76, 4);
  drawTrace(ctx, C);
}

function line(ctx, x0, y0, x1, y1, width) {
  if (width) {
    ctx.lineWidth = width;
    ctx.strokeStyle = NAVY;
  }
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function chartPoint(route) {
  return [CHART.x + 40 + route.chart[0] * (CHART.w - 80), CHART.y + 46 + route.chart[1] * (CHART.h - 100)];
}

function paintIsland(ctx, route, index, selected) {
  const [px, py] = chartPoint(route);
  const base = selected ? 50 : 36;
  ctx.fillStyle = selected ? '#E9E2B8' : '#DDE6C2';
  ctx.strokeStyle = 'rgba(16,44,66,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    const r = base * (0.72 + 0.28 * Math.sin(index * 3.1 + a * 1.9) * 0.5 + 0.14 * (a % 2));
    const x = px + Math.cos(ang) * r * 1.25;
    const y = py + Math.sin(ang) * r * 0.9;
    if (a === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const b = ((route.bearing - 90) * Math.PI) / 180;
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = selected ? 4 : 2;
  ctx.setLineDash([6, 5]);
  line(ctx, px + Math.cos(b) * 30, py + Math.sin(b) * 30, px + Math.cos(b) * (selected ? 74 : 56), py + Math.sin(b) * (selected ? 74 : 56));
  ctx.setLineDash([]);
}

function drawTrace(ctx, C) {
  const x = 40;
  const y = 574;
  const w = 580;
  const h = 190;
  ctx.fillStyle = '#F8FBF2';
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  words(ctx, C.route.name + ' · gate trace', x + 16, y + 30, 22, NAVY, 'left');
  words(ctx, C.runway + ' · ' + String(C.bearing).padStart(3, '0') + '°', x + w - 16, y + 30, 22, NAVY, 'right', '700');
  const mx = (z) => x + 24 + (z / 4700) * (w - 48);
  const my = (lat) => y + 118 + lat * 0.7;
  ctx.fillStyle = '#CFE7E2';
  ctx.fillRect(x + 12, y + 50, w - 24, 104);
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 3;
  ctx.beginPath();
  C.gates.forEach((g, i) => (i === 0 ? ctx.moveTo(mx(g.z), my(g.x)) : ctx.lineTo(mx(g.z), my(g.x))));
  ctx.lineTo(mx(C.strip.start), my(0));
  ctx.stroke();
  ctx.fillStyle = NAVY;
  ctx.fillRect(mx(C.strip.start), my(0) - 6, mx(C.strip.end) - mx(C.strip.start), 12);
  C.gates.forEach((g) => {
    const site = C.sites.find((s) => s.id === g.id);
    ctx.fillStyle = site ? '#FFFFFF' : PALETTE.mint;
    ctx.strokeStyle = NAVY;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(mx(g.z), my(g.x), site ? 9 : 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
  C.marks.forEach((m) => {
    const px = mx(m.z);
    const py = y + (m.x > 0 ? 66 : 144);
    ctx.fillStyle = NAVY;
    ctx.beginPath();
    ctx.arc(px, py, 12, 0, Math.PI * 2);
    ctx.fill();
    words(ctx, m.kind, px, py + 7, 18, '#F5FBF3', 'center', '800', true);
  });
  words(ctx, C.gates.length + ' rings · ' + C.marks.length + ' landmarks', x + 16, y + h - 12, 20, 'rgba(16,44,66,0.8)', 'left', '600');
}

// ---- the manifest ---------------------------------------------------------------------------------------

function drawManifest(ctx, ui, C, records, hits) {
  const x = 660;
  const w = 580;
  ctx.fillStyle = '#F8FBF2';
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(x, 222, w, 542, 8);
  ctx.fill();
  ctx.stroke();
  words(ctx, 'FLIGHT MANIFEST', x + 20, 258, 24, NAVY, 'left', '800');
  const p = C.plane;
  const wx = C.weather;
  const rows = [
    { field: 'route', label: 'Route', value: C.route.name, sub: (ui.pick.route + 1) + ' / ' + ROUTES.length + ' · ' + C.runway },
    { field: 'contract', label: 'Contract', value: C.contract.name, sub: (ui.pick.contract + 1) + ' / ' + CONTRACTS.length + ' · ' + C.contract.decision },
    { field: 'plane', label: 'Plane', value: p.name, sub: (ui.pick.plane + 1) + ' / ' + PLANES.length + ' · ' + p.silhouette },
    { field: 'mode', label: 'Mode', value: C.mode.name, sub: (ui.pick.mode + 1) + ' / ' + MODES.length + ' · ' + C.mode.blurb },
  ];
  rows.forEach((r, i) => {
    const ry = 266 + i * 74;
    const focused = ui.focus === i;
    ctx.fillStyle = focused ? '#E3F6EF' : 'rgba(16,44,66,0.05)';
    ctx.fillRect(x + 14, ry, w - 28, 70);
    // steppers sit at the edges; label, value and detail stack in the middle so nothing collides
    stepper(ctx, ui, hits, x + 24, ry + 13, 48, 44, '‹', 'step:' + r.field + ':-1');
    stepper(ctx, ui, hits, x + w - 72, ry + 13, 48, 44, '›', 'step:' + r.field + ':1');
    const mid = x + w / 2;
    words(ctx, r.label.toUpperCase(), mid, ry + 16, 14, 'rgba(16,44,66,0.7)', 'center', '800');
    words(ctx, r.value, mid, ry + 45, 30, NAVY, 'center', '800');
    ctx.font = '600 16px ' + SANS;
    words(ctx, fit(ctx, r.sub, w - 170), mid, ry + 64, 16, 'rgba(16,44,66,0.85)', 'center', '600');
    hits.push({ x: x + 76, y: ry, w: w - 152, h: 70, action: 'focus:' + i });
    if (focused) brackets(ctx, x + 10, ry - 4, w - 20, 78);
  });
  const best = records.bests[missionKey(ui.pick)];
  words(ctx, best ? 'Best ' + best + ' · flown ' + records.flown : 'No best yet · flown ' + records.flown, x + w - 22, 258, 18, 'rgba(16,44,66,0.85)', 'right', '700');
  ctx.fillStyle = NAVY;
  ctx.fillRect(x + 20, 566, w - 40, 3);
  ctx.font = '700 22px ' + SANS;
  const goalLines = wrap(ctx, 'Goal · ' + C.goal, w - 44).slice(0, 2);
  goalLines.forEach((l, i) => words(ctx, l, x + 22, 594 + i * 26, 22, NAVY, 'left', '800'));
  // the three detail lines shrink (to 17 px at most) rather than run past the manifest edge
  fitWords(ctx, 'Weather ' + (C.route.weather + 1) + ' / ' + WEATHERS.length + ' · ' + wx.name + ' · ' + signed(wx.wind) + ' m/s crosswind', x + 22, 648, w - 44);
  const marks = C.marks.map((m) => MARK_KINDS[m.kind].short).join(', ');
  fitWords(ctx, 'Landmarks ' + C.marks.length + ' of ' + landmarkCount() + ' · ' + marks, x + 22, 672, w - 44);
  fitWords(ctx, 'Top ' + Math.round(p.top * 3.6) + ' · stall ' + Math.round(p.stall * 3.6) + ' km/h · agile ' + p.agility.toFixed(2) + ' · burn ' + p.burn.toFixed(2), x + 22, 696, w - 44);
  button(ctx, ui, hits, x + 24, 708, w - 48, 44, 'FLY · ' + C.route.name, 'fly', { primary: true, size: 28, focus: ui.focus === 4 });
}

// a 20 px NAVY detail line that steps down one pixel at a time (to 17 px) until it fits maxWidth
function fitWords(ctx, str, x, y, maxWidth) {
  let size = 20;
  ctx.font = '600 ' + size + 'px ' + SANS;
  while (size > 17 && ctx.measureText(str).width > maxWidth) {
    size -= 1;
    ctx.font = '600 ' + size + 'px ' + SANS;
  }
  words(ctx, str, x, y, size, NAVY, 'left', '600');
}

function stepper(ctx, ui, hits, x, y, w, h, glyph, action) {
  button(ctx, ui, hits, x, y, w, h, glyph, action, { size: 34 });
}

function fit(ctx, str, maxWidth) {
  if (ctx.measureText(str).width <= maxWidth) return str;
  let s = str;
  while (s.length > 4 && ctx.measureText(s + '…').width > maxWidth) s = s.slice(0, -1);
  return s + '…';
}

function signed(n) {
  return n > 0 ? '+' + n : String(n);
}

// ---- overlays -----------------------------------------------------------------------------------------

function dim(ctx, alpha) {
  ctx.fillStyle = 'rgba(16,44,66,' + alpha + ')';
  ctx.fillRect(0, 0, 1280, 800);
}

function card(ctx, x, y, w, h) {
  ctx.fillStyle = '#F8FBF2';
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
}

function drawPlayTab(ctx, ui, hits) {
  button(ctx, ui, hits, 1096, 190, 160, 48, 'Pause · P', 'pause', { size: 22 });
}

function drawPause(ctx, ui, hits) {
  dim(ctx, 0.55);
  card(ctx, 380, 150, 520, 500);
  words(ctx, 'Paused', 640, 224, 56, NAVY, 'center', '800');
  words(ctx, 'Engine silent · the sky holds still', 640, 258, 22, 'rgba(16,44,66,0.8)', 'center', '600');
  button(ctx, ui, hits, 440, 290, 400, 54, 'Resume · P / Esc', 'resume', { primary: true, size: 26 });
  button(ctx, ui, hits, 440, 358, 400, 54, 'Retry sortie · R', 'retry', { size: 26 });
  button(ctx, ui, hits, 440, 426, 400, 54, 'Board · B', 'board', { size: 26 });
  button(ctx, ui, hits, 440, 494, 400, 54, 'Help · H', 'help', { size: 26 });
  button(ctx, ui, hits, 440, 562, 400, 54, ui.muted ? 'Sound on · M' : 'Mute · M', 'mute', { size: 26 });
}

function drawHelp(ctx, ui, hits) {
  dim(ctx, 0.6);
  card(ctx, 140, 60, 1000, 690);
  words(ctx, 'How to fly the mail', 640, 128, 48, NAVY, 'center', '800');
  const left = [
    ['Left / Right · A / D', 'bank and turn'],
    ['Up / Down', 'climb and dive'],
    ['W / S', 'throttle up / down'],
    ['Space · right click', 'release or throw line'],
    ['Mouse drag', 'steer and pitch (±120 px)'],
    ['Wheel', '±5 throttle points per notch'],
    ['P pause · H help · M mute', ''],
    ['R retry · B board · Esc back', ''],
  ];
  left.forEach((r, i) => {
    words(ctx, r[0], 176, 190 + i * 40, 24, NAVY, 'left', '800');
    if (r[1]) words(ctx, r[1], 520, 190 + i * 40, 24, 'rgba(16,44,66,0.85)', 'left', '600');
  });
  words(ctx, 'Safe landing', 176, 540, 28, NAVY, 'left', '800');
  const rules = [
    'On the strip, centre line within 36 m, speed stall + 2 m/s up to 187 km/h,',
    'sink 4 m/s or less, wings within 12°, heading within 8°, not stalled.',
    'Fuel left and a clean line earn the bonus. Rim clips cost 25% hull: four end it.',
    'Rings: inside 32 m scores 100, inside 12 m adds 50. Stall below the warning speed.',
  ];
  rules.forEach((r, i) => words(ctx, r, 176, 578 + i * 32, 22, NAVY, 'left', '600'));
  button(ctx, ui, hits, 520, 688, 240, 52, 'Close · Esc', 'close', { primary: true, size: 24 });
}

function drawResult(ctx, ui, S, C, records, hits) {
  const won = S.phase === 'won';
  card(ctx, 28, 120, 384, 560);
  words(ctx, won ? 'Landed' : 'Sortie lost', 220, 190, 56, won ? '#0B6B5A' : '#C2362B', 'center', '800');
  words(ctx, C.route.name + ' · ' + C.contract.name, 220, 224, 22, NAVY, 'center', '700');
  ctx.font = '600 22px ' + SANS;
  const reason = won ? (C.goal) : S.reason;
  wrap(ctx, reason, 340).slice(0, 3).forEach((l, i) => words(ctx, l, 220, 258 + i * 27, 22, NAVY, 'center', '600'));
  words(ctx, 'Score', 48, 360, 24, 'rgba(16,44,66,0.8)', 'left', '700');
  words(ctx, String(S.score), 392, 364, 46, NAVY, 'right', '800', true);
  const td = S.touchdown;
  const stats = [
    'Rings ' + S.hits + ' / ' + C.gates.length + ' · centres ' + S.centres,
    td ? 'Sink ' + Math.abs(td.vs).toFixed(1) + ' m/s · speed ' + Math.round(td.v * 3.6) + ' km/h' : 'No touchdown',
    td ? 'Aim error ' + Math.round(Math.abs(td.z - C.strip.aim)) + ' m · lateral ' + Math.round(Math.abs(td.x)) + ' m' : 'Hull ' + Math.round(S.damage) + '%',
    'Fuel left ' + Math.floor(S.fuel) + '% · damage ' + Math.round(S.damage) + '%',
    'Time ' + Math.floor(S.tick / 60) + ' s' + (S.pick.mode === 1 ? ' of ' + SPRINT_TICKS / 60 : ''),
  ];
  stats.forEach((l, i) => words(ctx, l, 48, 406 + i * 30, 21, NAVY, 'left', '600'));
  let y = 570;
  if (won) {
    button(ctx, ui, hits, 48, y, 344, 52, 'Next contract · Enter', 'next', { primary: true, size: 24 });
    y += 60;
  } else {
    button(ctx, ui, hits, 48, y, 344, 52, 'Retry · Enter', 'retry', { primary: true, size: 24 });
    y += 60;
  }
  button(ctx, ui, hits, 48, y, 164, 46, 'Retry · R', 'retry', { size: 22 });
  button(ctx, ui, hits, 228, y, 164, 46, 'Board · B', 'board', { size: 22 });
  if (records.bests[missionKey(ui.pick)] === S.score && won) words(ctx, 'New best for this mission', 220, 548, 22, '#0B6B5A', 'center', '800');
}
