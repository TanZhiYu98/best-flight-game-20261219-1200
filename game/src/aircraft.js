// aircraft.js — the bush plane the pilot follows: six built silhouettes drawn back to front with bank
// rotation, yaw foreshortening, a ground shadow that closes in on the flare, and damage/crash marks.
// Reads state only. The chase camera keeps the aircraft centred at PLANE_X, PLANE_Y.

export const PLANE_X = 640;
export const PLANE_Y = 588;

export function drawPlane(ctx, S, C) {
  const shape = SHAPES[C.plane.shape] || SHAPES.tern;
  drawShadow(ctx, S, shape);
  renderPlane(ctx, S, shape, PLANE_X, PLANE_Y, 1);
  drawDamage(ctx, S, shape);
}

// a small level aircraft for the dispatch board's manifest; same painter, neutral attitude
export function drawPlaneIcon(ctx, shapeName, x, y, scale) {
  const shape = SHAPES[shapeName] || SHAPES.tern;
  renderPlane(ctx, { bank: 0, yaw: 0, tick: 0, phase: 'air', stalled: false }, shape, x, y, scale);
}

function renderPlane(ctx, S, shape, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate((S.bank * 0.85 * Math.PI) / 180);
  const squash = Math.cos((S.yaw * 0.7 * Math.PI) / 180);
  ctx.transform(squash, 0, -(S.yaw * 1.6) / 70, 1, 0, 0);
  if (S.stalled && S.phase === 'air') ctx.translate(Math.sin(S.tick * 1.7) * 2.4, Math.cos(S.tick * 2.3) * 1.6);
  drawProps(ctx, S, shape);
  if (S.h !== undefined && S.h < 1.5) drawGear(ctx, shape);
  drawWings(ctx, shape);
  drawBodies(ctx, shape);
  drawTail(ctx, shape);
  ctx.restore();
}

// wheels and struts, only while the aircraft is on the strip
function drawGear(ctx, shape) {
  const xs = shape.engines.length === 1 ? [-34, 34] : shape.engines;
  for (const x of xs) {
    ctx.fillStyle = INK;
    ctx.fillRect(x - 3, 26, 6, 34);
    ctx.beginPath();
    ctx.ellipse(x, 64, 14, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = IVORY_DEEP;
    ctx.beginPath();
    ctx.ellipse(x, 64, 6, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function planeBounds() {
  return { x: PLANE_X - 225, y: PLANE_Y - 70, w: 450, h: 150 };
}

// ---- livery -----------------------------------------------------------------------------------------

const INK = '#102C42';
const IVORY = '#F7F0DA';
const IVORY_SHADE = '#D8CFB2';
const IVORY_DEEP = '#A9AE9F';
const COBALT = '#1F55AE';
const COBALT_DEEP = '#143874';
const POSTAL = '#E8604A';
const GLASS = '#173B57';

// span is the half-span in px; chord widths are root/kink/tip; sweep slides the tip leading edge forward (negative y)
const SHAPES = {
  tern: { half: 225, root: 76, kink: 64, tip: 50, sweep: -6, lift: 9, engines: [88, -88], nacelle: 1, tail: 'high', fins: 1, body: 40, booms: false, floats: false, tanks: false, belly: 0 },
  skiff: { half: 205, root: 72, kink: 62, tip: 46, sweep: -2, lift: 7, engines: [0], nacelle: 1.25, tail: 'low', fins: 1, body: 48, booms: false, floats: true, tanks: false, belly: 0 },
  petrel: { half: 228, root: 74, kink: 58, tip: 36, sweep: -26, lift: 12, engines: [80, -80], nacelle: 1, tail: 'low', fins: 1, body: 36, booms: false, floats: false, tanks: true, belly: 0 },
  parcel: { half: 218, root: 82, kink: 72, tip: 58, sweep: -4, lift: 6, engines: [94, -94], nacelle: 1.1, tail: 'twin', fins: 2, body: 62, booms: false, floats: false, tanks: false, belly: 1 },
  swift: { half: 222, root: 80, kink: 56, tip: 28, sweep: -18, lift: 8, engines: [0], nacelle: 1.1, tail: 'vee', fins: 2, body: 40, booms: false, floats: false, tanks: false, belly: 0 },
  heron: { half: 240, root: 66, kink: 56, tip: 44, sweep: -8, lift: 11, engines: [72, -72], nacelle: 0.95, tail: 'booms', fins: 2, body: 34, booms: true, floats: false, tanks: false, belly: 0 },
};

function drawShadow(ctx, S, shape) {
  const height = Math.max(0, Math.min(S.h, 140));
  const gap = 34 + height * 0.72;
  const widen = 1 - height / 420;
  const alpha = 0.34 * (1 - height / 220) + 0.08;
  ctx.save();
  ctx.fillStyle = 'rgba(8,38,52,' + alpha.toFixed(3) + ')';
  ctx.beginPath();
  ctx.ellipse(PLANE_X + S.bank * 0.9, PLANE_Y + gap + 18, shape.half * 0.86 * widen, 12 + height * 0.04, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---- parts, far to near -----------------------------------------------------------------------------

function drawProps(ctx, S, shape) {
  const spin = (S.tick * 0.9) % (Math.PI * 2);
  const broken = S.phase === 'lost';
  for (const ex of shape.engines) {
    const x = ex;
    const y = shape.engines.length === 1 ? -66 : -44;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,44,66,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 21, 16, spin, spin + 1.4, spin + 2.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 21, 16, spin, spin + 3.6, spin + 4.8);
    ctx.stroke();
    ctx.strokeStyle = broken ? INK : 'rgba(16,44,66,0.8)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(broken ? -16 : -24 * Math.cos(spin), broken ? 10 : -19 * Math.sin(spin));
    ctx.lineTo(0, 0);
    ctx.lineTo(broken ? 6 : 24 * Math.cos(spin), broken ? 16 : 19 * Math.sin(spin));
    ctx.stroke();
    ctx.fillStyle = COBALT_DEEP;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function wingPath(ctx, side, shape) {
  const s = side;
  const { half, root, kink, tip, sweep, lift } = shape;
  const kx = half * 0.42;
  ctx.beginPath();
  ctx.moveTo(s * 18, -root * 0.35);
  ctx.lineTo(s * kx, -kink * 0.35 - lift);
  ctx.lineTo(s * half, sweep - tip * 0.3 - lift * 0.5);
  ctx.lineTo(s * (half - 6), sweep + tip * 0.7 - lift * 0.5);
  ctx.lineTo(s * kx, kink * 0.65 - lift);
  ctx.lineTo(s * 18, root * 0.65);
  ctx.closePath();
}

function drawWings(ctx, shape) {
  for (const side of [-1, 1]) {
    const lit = side < 0;
    wingPath(ctx, side, shape);
    const g = ctx.createLinearGradient(side * 18, 0, side * shape.half, 0);
    g.addColorStop(0, lit ? IVORY : IVORY_SHADE);
    g.addColorStop(0.7, lit ? '#EFE6C8' : '#C9C3A8');
    g.addColorStop(1, lit ? '#D5CDB0' : IVORY_DEEP);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // cobalt underside peeking along the trailing edge
    ctx.save();
    wingPath(ctx, side, shape);
    ctx.clip();
    ctx.fillStyle = COBALT;
    ctx.beginPath();
    ctx.moveTo(side * 18, shape.root * 0.65 - 13);
    ctx.lineTo(side * shape.half * 0.42, shape.kink * 0.65 - shape.lift - 11);
    ctx.lineTo(side * shape.half, shape.sweep + shape.tip * 0.7 - shape.lift * 0.5 - 9);
    ctx.lineTo(side * shape.half, shape.sweep + shape.tip + 4);
    ctx.lineTo(side * 18, shape.root + 4);
    ctx.closePath();
    ctx.fill();
    // leading-edge sheen and panel lines
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(side * 22, -shape.root * 0.3);
    ctx.lineTo(side * shape.half * 0.42, -shape.kink * 0.3 - shape.lift);
    ctx.lineTo(side * shape.half * 0.96, shape.sweep - shape.tip * 0.24 - shape.lift * 0.5);
    ctx.stroke();
    // chordwise shading: sunlit leading edge to a shaded trailing edge
    const shade = ctx.createLinearGradient(0, -shape.root * 0.4, 0, shape.root * 0.7);
    shade.addColorStop(0, 'rgba(255,255,255,0.4)');
    shade.addColorStop(0.5, 'rgba(255,255,255,0)');
    shade.addColorStop(1, 'rgba(16,44,66,0.22)');
    ctx.fillStyle = shade;
    ctx.fillRect(Math.min(side * 18, side * shape.half), -shape.root, shape.half, shape.root * 2);
    ctx.strokeStyle = 'rgba(16,44,66,0.35)';
    ctx.lineWidth = 1.4;
    for (const f of [0.3, 0.55, 0.8]) {
      ctx.beginPath();
      ctx.moveTo(side * shape.half * f, -shape.kink * 0.3 - shape.lift * (f < 0.42 ? f * 2.3 : 1));
      ctx.lineTo(side * shape.half * f, shape.kink * 0.58 - shape.lift * (f < 0.42 ? f * 2.3 : 1));
      ctx.stroke();
    }
    // aileron hinge
    ctx.strokeStyle = 'rgba(16,44,66,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(side * shape.half * 0.58, shape.kink * 0.3 - shape.lift);
    ctx.lineTo(side * shape.half * 0.96, shape.sweep + shape.tip * 0.3 - shape.lift * 0.5);
    ctx.stroke();
    ctx.restore();
    if (shape.tanks) drawTank(ctx, side, shape);
    if (shape.floats) drawFloat(ctx, side, shape);
  }
}

function drawTank(ctx, side, shape) {
  const x = side * (shape.half - 4);
  const y = shape.sweep + 6 - shape.lift * 0.5;
  ctx.fillStyle = IVORY_SHADE;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y, 11, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COBALT;
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 9, 12, 0, 0, Math.PI);
  ctx.fill();
}

function drawFloat(ctx, side, shape) {
  const x = side * 84;
  ctx.fillStyle = COBALT_DEEP;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, 36 - shape.lift, 15, 62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(x - 5, 22 - shape.lift, 3.5, 34, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBodies(ctx, shape) {
  for (const ex of shape.engines) {
    if (ex !== 0 || shape.engines.length > 1) drawNacelle(ctx, ex, shape);
  }
  if (shape.booms) drawBooms(ctx, shape);
  drawFuselage(ctx, shape);
}

function drawNacelle(ctx, x, shape) {
  const w = 17 * shape.nacelle;
  const top = shape.engines.length === 1 ? -58 : -34;
  const bottom = shape.booms ? 52 : 44;
  const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
  g.addColorStop(0, '#FBF5E2');
  g.addColorStop(0.55, IVORY);
  g.addColorStop(1, IVORY_DEEP);
  ctx.fillStyle = g;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.8, top + 10);
  ctx.quadraticCurveTo(x, top - 8, x + w * 0.8, top + 10);
  ctx.lineTo(x + w, bottom - 10);
  ctx.quadraticCurveTo(x + w * 0.9, bottom + 4, x, bottom + 4);
  ctx.quadraticCurveTo(x - w * 0.9, bottom + 4, x - w, bottom - 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // cowl ring, cobalt spinner collar and exhaust panel
  ctx.strokeStyle = 'rgba(16,44,66,0.6)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.9, top + 22);
  ctx.lineTo(x + w * 0.9, top + 22);
  ctx.moveTo(x - w * 0.95, bottom - 22);
  ctx.lineTo(x + w * 0.95, bottom - 22);
  ctx.stroke();
  ctx.fillStyle = COBALT;
  ctx.fillRect(x - w * 0.75, top + 12, w * 1.5, 7);
  ctx.fillStyle = 'rgba(16,44,66,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.45, 8, w * 0.38, 26, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBooms(ctx, shape) {
  for (const side of [-1, 1]) {
    const x = side * shape.engines[0];
    ctx.fillStyle = IVORY_SHADE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 7, 40);
    ctx.lineTo(x + 7, 40);
    ctx.lineTo(side > 0 ? x + 12 : x + 4, 100);
    ctx.lineTo(side > 0 ? x - 4 : x - 12, 100);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawFuselage(ctx, shape) {
  const w = shape.body;
  const tail = 100;
  const nose = shape.engines.length === 1 ? -60 : -52;
  const g = ctx.createLinearGradient(-w, 0, w, 0);
  g.addColorStop(0, '#FBF5E2');
  g.addColorStop(0.5, IVORY);
  g.addColorStop(1, IVORY_DEEP);
  ctx.fillStyle = g;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-w * 0.34, nose + 6);
  ctx.quadraticCurveTo(0, nose - 10, w * 0.34, nose + 6);
  ctx.lineTo(w * 0.52, 8);
  ctx.lineTo(w * 0.36, tail);
  ctx.lineTo(-w * 0.36, tail);
  ctx.lineTo(-w * 0.52, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (shape.belly) {
    ctx.fillStyle = COBALT;
    ctx.beginPath();
    ctx.moveTo(-w * 0.52, 14);
    ctx.lineTo(w * 0.52, 14);
    ctx.lineTo(w * 0.36, tail - 6);
    ctx.lineTo(-w * 0.36, tail - 6);
    ctx.closePath();
    ctx.fill();
  }
  // cobalt dorsal band and the forked postal stripe
  ctx.fillStyle = COBALT;
  ctx.fillRect(-w * 0.1, 24, w * 0.2, tail - 28);
  ctx.strokeStyle = POSTAL;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(0, 64);
  ctx.lineTo(-w * 0.26, tail - 6);
  ctx.moveTo(0, 64);
  ctx.lineTo(w * 0.26, tail - 6);
  ctx.stroke();
  // canopy with its reflection
  ctx.fillStyle = GLASS;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -6);
  ctx.quadraticCurveTo(0, -32, w * 0.3, -6);
  ctx.lineTo(w * 0.38, 24);
  ctx.lineTo(-w * 0.38, 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190,240,255,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-w * 0.2, -2);
  ctx.lineTo(-w * 0.12, 17);
  ctx.moveTo(-w * 0.04, -6);
  ctx.lineTo(w * 0.02, 12);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(16,44,66,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(0, 24);
  ctx.moveTo(-w * 0.34, 8);
  ctx.lineTo(w * 0.34, 8);
  ctx.stroke();
}

function drawTail(ctx, shape) {
  const highY = shape.tail === 'booms' ? 78 : 66;
  const stabW = shape.tail === 'vee' ? 0 : 98;
  // horizontal stabiliser
  if (stabW) {
    ctx.fillStyle = IVORY_SHADE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-stabW, highY + 18);
    ctx.lineTo(-18, highY - 4);
    ctx.lineTo(18, highY - 4);
    ctx.lineTo(stabW, highY + 18);
    ctx.lineTo(stabW - 6, highY + 30);
    ctx.lineTo(-stabW + 6, highY + 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COBALT;
    ctx.beginPath();
    ctx.moveTo(-stabW + 6, highY + 30);
    ctx.lineTo(stabW - 6, highY + 30);
    ctx.lineTo(stabW - 2, highY + 21);
    ctx.lineTo(-stabW + 2, highY + 21);
    ctx.closePath();
    ctx.fill();
  }
  const fins = shape.fins;
  const xs = shape.tail === 'twin' ? [-stabW * 0.72, stabW * 0.72] : shape.tail === 'booms' ? [-shape.engines[0] - 4, shape.engines[0] + 4] : shape.tail === 'vee' ? [-30, 30] : [0];
  for (let i = 0; i < xs.length && i < Math.max(fins, 1); i++) drawFin(ctx, xs[i], highY, shape, i === 0 ? -1 : 1);
}

function drawFin(ctx, x, baseY, shape, side) {
  const vee = shape.tail === 'vee';
  const h = vee ? 40 : shape.tail === 'high' ? 54 : 42;
  const lean = vee ? side * 0.5 : 0;
  ctx.save();
  ctx.translate(x, baseY + 30);
  ctx.transform(1, 0, lean, 1, 0, 0);
  const g = ctx.createLinearGradient(-12, 0, 12, 0);
  g.addColorStop(0, IVORY);
  g.addColorStop(1, IVORY_DEEP);
  ctx.fillStyle = g;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(-7, -h);
  ctx.lineTo(7, -h);
  ctx.lineTo(12, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(16,44,66,0.3)';
  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.lineTo(4, -h + 2);
  ctx.lineTo(7, -h);
  ctx.lineTo(12, 0);
  ctx.closePath();
  ctx.fill();
  // forked postal stripe on the fin
  ctx.strokeStyle = POSTAL;
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.28);
  ctx.lineTo(0, -h * 0.55);
  ctx.lineTo(-4, -h * 0.82);
  ctx.moveTo(0, -h * 0.55);
  ctx.lineTo(4, -h * 0.82);
  ctx.stroke();
  ctx.fillStyle = COBALT_DEEP;
  ctx.fillRect(-7, -h, 14, 7);
  ctx.restore();
}

// ---- damage, smoke and crash marks (screen space, after the aircraft transform) -----------------------

function drawDamage(ctx, S, shape) {
  const bad = S.damage >= 50 || S.phase === 'lost';
  if (!bad) return;
  const count = S.phase === 'lost' ? 7 : 4;
  for (const ex of shape.engines) {
    for (let i = 0; i < count; i++) {
      const age = S.phase === 'lost' ? i * 9 : (S.tick * 0.9 + i * 11) % 44;
      const r = 8 + age * 0.45;
      ctx.fillStyle = 'rgba(40,52,62,' + (0.55 - age * 0.009).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(PLANE_X + ex * 0.95 + Math.sin(age * 0.2 + ex) * 6, PLANE_Y - 40 - age * 1.9, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
